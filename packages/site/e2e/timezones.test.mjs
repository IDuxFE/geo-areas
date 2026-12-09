import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { preview } from 'vite'

async function exercisePicker() {
  const errors = []
  window.addEventListener('error', (event) => errors.push(event.message))
  window.addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)))
  const waitFor = async (select) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const element = select()
      if (element) return element
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    throw new Error(`Timed out waiting for ${select}`)
  }

  try {
    const picker = await waitFor(() => document.querySelector('.time-zone-picker .ix-select'))
    picker.click()
    const input = picker.querySelector('input')
    const list = await waitFor(() => document.getElementById(picker.getAttribute('aria-controls')))
    for (const query of ['America', 'New', 'Europe', 'Tokyo']) {
      input.value = query
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    const option = await waitFor(() =>
      [...list.querySelectorAll('.ix-select-option-label')].find((label) =>
        label.textContent.includes('东京'),
      ),
    )
    option.click()
    await waitFor(() => document.querySelector('.selected-zone code')?.textContent === 'Asia/Tokyo')
    await waitFor(() => document.querySelector('.offset-legend'))
    if (errors.length) throw new Error(errors.join('\n'))
    document.documentElement.dataset.browserTest = 'passed'
  } catch (error) {
    document.documentElement.dataset.browserTest = error.message
  }
}

test(
  'the time zone picker can quickly replace virtual rows and still select a result',
  { timeout: 25_000 },
  async (t) => {
    const page = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8')
    const script = `<script>(${exercisePicker.toString()})()</script>`
    const server = await preview({
      preview: { host: '127.0.0.1', port: 0 },
      plugins: [
        {
          name: 'timezone-browser-test',
          configurePreviewServer(previewServer) {
            previewServer.middlewares.use((request, response, next) => {
              if (request.url !== previewServer.config.base + 'examples/timezones') return next()
              response.setHeader('Content-Type', 'text/html; charset=utf-8')
              response.end(page.replace('<head>', '<head>' + script))
            })
          },
        },
      ],
    })
    t.after(() => server.close())
    const profile = await mkdtemp(join(tmpdir(), 'geo-browser-'))
    t.after(() => rm(profile, { force: true, recursive: true }))
    const chrome =
      process.env.CHROME_PATH ??
      (process.platform === 'darwin'
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : 'google-chrome')
    const { port } = server.httpServer.address()
    const { stdout } = await promisify(execFile)(
      chrome,
      [
        '--headless',
        '--disable-gpu',
        '--disable-background-networking',
        '--no-first-run',
        `--user-data-dir=${profile}`,
        '--dump-dom',
        '--virtual-time-budget=15000',
        `http://127.0.0.1:${port}${server.config.base}examples/timezones`,
      ],
      { timeout: 20_000, maxBuffer: 4 * 1024 * 1024 },
    )
    const result = stdout.match(/data-browser-test="([^"]+)"/)?.[1]
    assert.equal(result, 'passed', result ?? 'Chrome did not finish the picker scenario')
  },
)
