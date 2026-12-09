import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

test(
  'the time zone picker can quickly replace virtual rows and still select a result',
  { timeout: 30_000 },
  async (t) => {
    const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
    t.after(() => server.close())
    const { port } = server.httpServer.address()
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${port}${server.config.base}examples/timezones`)
    const picker = page.locator('.time-zone-picker .ix-select')
    await picker.click()
    const input = picker.locator('input')
    const list = page.locator('#' + (await picker.getAttribute('aria-controls')))
    for (const query of ['America', 'New', 'Europe', 'Tokyo']) await input.fill(query)
    await list.locator('.ix-select-option-label').filter({ hasText: '东京' }).click()
    await page.locator('.selected-zone code').getByText('Asia/Tokyo', { exact: true }).waitFor()
    await page.locator('.offset-legend').waitFor()
    assert.deepEqual(errors, [])
  },
)
