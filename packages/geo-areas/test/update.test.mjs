import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { timeZoneSource } from '../scripts/timezones.mjs'

for (const mode of ['network', 'http', 'json'])
  test(`${mode} failure reports every source and preserves snapshots`, async () => {
    const expectedError =
      mode === 'http'
        ? /HTTP 404/
        : mode === 'json'
          ? /Unexpected token/
          : /Simulated upstream network failure/
    const files = [
      'data-manifest.json',
      'CHINA_MAP_COVERAGE.md',
      'src/generated/china.ts',
      'src/data/timezone-regions.json',
      'src/generated/timezone-names.ts',
      'src/data/maps/100000.json',
    ]
    const hashes = async () =>
      Promise.all(
        files.map(async (file) =>
          createHash('sha256')
            .update(await readFile(file))
            .digest('hex'),
        ),
      )
    const before = await hashes()
    let previousReport
    try {
      previousReport = await readFile('.cache/update-report.json')
    } catch {}
    try {
      assert.throws(
        () =>
          execFileSync(
            process.execPath,
            ['--import', './test/fail-fetch.mjs', 'scripts/update.mjs'],
            { stdio: 'pipe', env: { ...process.env, GEO_AREAS_TEST_FETCH_MODE: mode } },
          ),
        (error) => {
          assert.equal(error.status, 1)
          assert.match(error.stderr.toString(), expectedError)
          return true
        },
      )
      const report = JSON.parse(await readFile('.cache/update-report.json', 'utf8'))
      assert.equal(report.status, 'failed')
      assert.equal(report.requestFailures.length, 30)
      assert.equal(new Set(report.requestFailures.map((failure) => failure.url)).size, 10)
      const timezoneFailures = report.requestFailures.filter(({ url }) => url === timeZoneSource)
      assert.equal(timezoneFailures.length, 3)
      const timezoneError = mode === 'json' ? /Invalid tzdb entry/ : expectedError
      for (const { url, error } of report.requestFailures)
        assert.match(error, url === timeZoneSource ? timezoneError : expectedError)
      if (mode === 'http')
        assert.ok(report.requestFailures.every((failure) => failure.status === 404))
      assert.equal(report.details.errors.length, 9)
      assert.equal(report.sourceFallbacks.length, 1)
      assert.equal(report.sourceFallbacks[0].status, 'failed')
      assert.match(report.sourceFallbacks[0].to, /100000\.json$/)
      assert.match(report.error, /geo\.datav\.aliyun\.com/)
      assert.ok(
        report.requestFailures.some(
          (failure) =>
            failure.url ===
            'https://raw.githubusercontent.com/apache/echarts/master/test/data/map/json/world.json',
        ),
      )
      assert.ok(Number.isFinite(Date.parse(report.checkedAt)))
    } finally {
      if (previousReport) await writeFile('.cache/update-report.json', previousReport)
      else await rm('.cache/update-report.json', { force: true })
    }
    assert.deepEqual(await hashes(), before)
  })
