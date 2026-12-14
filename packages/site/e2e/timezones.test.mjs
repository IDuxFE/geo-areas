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
    const selectZone = async (queries, label, id) => {
      picker.click()
      const input = picker.querySelector('input')
      const list = await waitFor(() =>
        document.getElementById(picker.getAttribute('aria-controls')),
      )
      for (const query of queries) {
        input.value = query
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await new Promise((resolve) => setTimeout(resolve, 5))
      }
      const option = await waitFor(() =>
        [...list.querySelectorAll('.ix-select-option-label')].find((item) =>
          item.textContent.includes(label),
        ),
      )
      option.click()
      await waitFor(() => document.querySelector('.selected-zone code')?.textContent === id)
    }

    await selectZone(['America', 'New', 'Europe', 'Tokyo'], '东京', 'Asia/Tokyo')
    await waitFor(() => document.querySelector('.offset-legend'))
    const canvas = document.querySelector('.zone-map-canvas canvas')
    const context = canvas.getContext('2d')
    const { clientWidth: width, clientHeight: height } = canvas
    const mapWidth = Math.min(width * 0.98, height * 1.5)
    // The world map uses a centered 360° by 180° extent and a screen aspect ratio of 1.5.
    const toCanvas = (longitude, latitude) => [
      width / 2 + (longitude * mapWidth) / 360,
      height / 2 - (latitude * mapWidth) / 270,
    ]
    const isHighlighted = (longitude, latitude) => {
      const [x, y] = toCanvas(longitude, latitude)
      return (
        context
          .getImageData((x * canvas.width) / width, (y * canvas.height) / height, 1, 1)
          .data.join() === highlight
      )
    }
    const badge = [...document.querySelectorAll('.offset-legend [role=listitem]')].find((item) =>
      item.textContent.includes('已选时区'),
    )
    const swatch = document.createElement('canvas').getContext('2d')
    swatch.fillStyle = getComputedStyle(badge)
      .getPropertyValue('--ix-badge-background-color')
      .trim()
    swatch.fillRect(0, 0, 1, 1)
    const highlight = swatch.getImageData(0, 0, 1, 1).data.join()
    const pixelAt = (longitude, latitude) => {
      const [x, y] = toCanvas(longitude, latitude)
      return context
        .getImageData((x * canvas.width) / width, (y * canvas.height) / height, 1, 1)
        .data.join()
    }
    const moveTo = (longitude, latitude) => {
      const [x, y] = toCanvas(longitude, latitude)
      const rect = canvas.getBoundingClientRect()
      canvas.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          clientX: rect.left + x,
          clientY: rect.top + y,
        }),
      )
    }
    const normalChina = pixelAt(116.4, 39.9)
    const outsideChina = pixelAt(74.6, 42.9)
    moveTo(116.4, 39.9)
    await waitFor(() => pixelAt(116.4, 39.9) !== normalChina)
    await waitFor(() => pixelAt(87.6, 43.8) === pixelAt(116.4, 39.9))
    if (pixelAt(74.6, 42.9) !== outsideChina) {
      throw new Error('China hover extends outside the selection outline')
    }
    const hoverIncludesTaiwan = pixelAt(121, 23.5) === pixelAt(116.4, 39.9)
    moveTo(0, 0)
    await waitFor(() => pixelAt(116.4, 39.9) === normalChina)
    await selectZone(['Shanghai'], '上海', 'Asia/Shanghai')
    await waitFor(() => isHighlighted(87.6, 43.8) && isHighlighted(116.4, 39.9))
    if (isHighlighted(121, 23.5) !== hoverIncludesTaiwan) {
      throw new Error('Hover and selection use different outlines')
    }
    if (isHighlighted(74.6, 42.9)) throw new Error('China highlight extends outside the basemap')
    await selectZone(['Urumqi'], '乌鲁木齐', 'Asia/Urumqi')
    await waitFor(() => !isHighlighted(116.4, 39.9))
    await selectZone(['Tokyo'], '东京', 'Asia/Tokyo')
    await waitFor(() => !isHighlighted(87.6, 43.8) && !isHighlighted(116.4, 39.9))
    if (errors.length) throw new Error(errors.join('\n'))
    document.documentElement.dataset.browserTest = 'passed'
  } catch (error) {
    document.documentElement.dataset.browserTest = error.message
  }
}

test(
  'the time zone picker filters virtual rows and highlights China using the world basemap',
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
