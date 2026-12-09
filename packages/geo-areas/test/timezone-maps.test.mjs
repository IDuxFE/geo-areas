import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { countries } from '@idux/geo-areas/countries'
import { getTimeZones, loadTimeZoneGeoJSON } from '@idux/geo-areas/timezones'
import { runTimeZoneMapUpdate, updateTimeZoneMap } from '../scripts/update-timezone-maps.mjs'
import { installEntries } from '../scripts/snapshot.mjs'
import source from '@idux/geo-areas/timezones/manifest' with { type: 'json' }

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

test('the global time zone map matches its provenance and selector IDs', async () => {
  const directory = new URL('../dist/data/timezone-maps/', import.meta.url)
  const bytes = await readFile(new URL('world-timezones.json', directory))
  assert.equal(sha256(bytes), source.geojsonSha256)
  const data = await loadTimeZoneGeoJSON()
  assert.deepEqual(data, JSON.parse(bytes))
  const { features } = data
  assert.ok(features.every(({ geometry }) => geometry?.coordinates.length))
  const ids = features.map(({ properties }) => properties.tzid)
  assert.equal(new Set(ids).size, ids.length)
  const regionalIds = [...new Set(countries.flatMap(({ code }) => getTimeZones(code)))].sort()
  assert.equal(sha256(JSON.stringify(regionalIds)), source.timezoneIdsSha256)
  assert.deepEqual(ids.filter((id) => !id.startsWith('Etc/')).sort(), regionalIds)
  for (const id of ['Etc/GMT+12', 'Etc/GMT-12', 'Pacific/Kiritimati'])
    assert.ok(ids.includes(id), id)
})

function containsPoint(ring, [longitude, latitude]) {
  let inside = false
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1]
    const [bx, by] = ring[i]
    if (
      ay > latitude !== by > latitude &&
      longitude < ax + ((bx - ax) * (latitude - ay)) / (by - ay)
    )
      inside = !inside
  }
  return inside
}

test('simplified boundaries retain representative points and intentional overlaps', async () => {
  const { features } = await loadTimeZoneGeoJSON()
  for (const [point, expected] of [
    [[114.1694, 22.3193], ['Asia/Hong_Kong']],
    [[114.1577, 22.2855], ['Asia/Hong_Kong']],
    [[12.4534, 41.9029], ['Europe/Rome']],
    [
      [87.6, 43.8],
      ['Asia/Shanghai', 'Asia/Urumqi'],
    ],
  ]) {
    const ids = features
      .filter(({ geometry, properties }) => {
        if (properties.tzid.startsWith('Etc/')) return false
        const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
        return polygons.some(
          ([outer, ...holes]) =>
            containsPoint(outer, point) && !holes.some((hole) => containsPoint(hole, point)),
        )
      })
      .map(({ properties }) => properties.tzid)
      .sort()
    assert.deepEqual(ids, expected, `Unexpected time zones at ${point}`)
  }
})

test('time zone boundary loads return independent data', async () => {
  const map = await loadTimeZoneGeoJSON()
  const id = map.features[0].properties.tzid
  map.features[0].properties.tzid = 'changed'
  assert.equal((await loadTimeZoneGeoJSON()).features[0].properties.tzid, id)
})

test('the map updater validates its inputs and output before replacing the snapshot', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'geo-areas-map-update-'))
  try {
    const dataDir = join(directory, 'data')
    const cacheDir = join(directory, 'cache')
    const archive = 'timezones-with-oceans.geojson.zip'
    const aliases = 'timezone-names-with-oceans-1970.json'
    const body = {
      [archive]: 'fixture archive',
      [aliases]: JSON.stringify({ 'Asia/Shanghai': ['Asia/Chongqing'] }),
    }
    const tag = '2026f'
    const geometry = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [0, 1],
          [1, 1],
          [0, 0],
        ],
      ],
    }
    const ids = ['Asia/Chongqing', 'Etc/GMT+12', 'Etc/GMT-12']
    const collection = {
      type: 'FeatureCollection',
      features: ids.map((tzid) => ({ type: 'Feature', geometry, properties: { tzid } })),
    }
    const requests = []
    const commands = []
    let invalidOutput = false
    const options = {
      cacheDir,
      dataDir,
      ids: new Set(['Asia/Shanghai']),
      fetcher: async (url, { headers }) => {
        const name = new URL(url).pathname.split('/').at(-1)
        requests.push(name)
        if (name === 'latest') {
          assert.equal(headers.accept, 'application/vnd.github+json')
          return Response.json({
            tag_name: tag,
            assets: Object.entries(body).map(([name, bytes]) => ({
              name,
              url: `https://example.com/${name}`,
              browser_download_url: `https://example.com/${name}`,
              digest: `sha256:${sha256(bytes)}`,
            })),
          })
        }
        assert.equal(headers.accept, 'application/octet-stream')
        return new Response(body[name])
      },
      run: (command, args) => {
        commands.push(command)
        if (command === 'unzip') {
          assert.equal(args.at(-1), 'combined-with-oceans.json')
          assert.equal(readFileSync(args[1], 'utf8'), body[archive])
          return JSON.stringify(collection)
        }
        assert.equal(command, 'npx')
        const input = JSON.parse(readFileSync(args[4], 'utf8'))
        assert.deepEqual(
          input.features.map(({ properties }) => properties.tzid),
          ['Asia/Shanghai', 'Etc/GMT+12', 'Etc/GMT-12'],
        )
        if (invalidOutput) input.features[1].geometry = null
        writeFileSync(args.at(-1), JSON.stringify(input))
      },
    }
    assert.deepEqual(await updateTimeZoneMap(options), { release: tag, changed: true })
    assert.equal(requests.length, 3)
    assert.deepEqual(commands, ['unzip', 'npx'])
    assert.deepEqual(await updateTimeZoneMap(options), { release: tag, changed: false })
    assert.equal(requests.length, 4)
    assert.equal(commands.length, 2)

    const output = join(dataDir, 'world-timezones.json')
    const metadata = join(dataDir, 'world-timezones.source.json')
    const map = await readFile(output, 'utf8')
    const source = await readFile(metadata, 'utf8')
    assert.equal(JSON.parse(source).geojsonSha256, sha256(map))

    // A mismatched hash forces validation of freshly generated data before installation.
    await writeFile(metadata, JSON.stringify({ ...JSON.parse(source), geojsonSha256: 'stale' }))
    invalidOutput = true
    await assert.rejects(updateTimeZoneMap(options), /Missing polygon for Etc\/GMT\+12/)
    assert.equal(await readFile(output, 'utf8'), map)
    assert.equal(JSON.parse(await readFile(metadata, 'utf8')).geojsonSha256, 'stale')
    assert.equal(requests.length, 5)

    invalidOutput = false
    const oldSource = await readFile(metadata, 'utf8')
    let renames = 0
    await assert.rejects(
      updateTimeZoneMap({
        ...options,
        cached: true,
        install: (stage, root, entries) =>
          installEntries(stage, root, entries, {
            mkdir,
            rm,
            rename: (...args) => {
              if (++renames === 4) throw new Error('Failed to install source metadata')
              return rename(...args)
            },
          }),
      }),
      /Failed to install source metadata/,
    )
    assert.equal(await readFile(output, 'utf8'), map)
    assert.equal(await readFile(metadata, 'utf8'), oldSource)
    assert.deepEqual(await updateTimeZoneMap({ ...options, cached: true }), {
      release: tag,
      changed: true,
    })
    assert.equal(await readFile(metadata, 'utf8'), source)
    assert.equal(requests.length, 5, 'Offline replay must not fetch release metadata or assets')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('the CLI reports a verified snapshot and refuses cache misses or concurrent updates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'geo-timezone-cli-'))
  try {
    const reportPath = join(root, '.cache/timezone-map-update-report.json')
    const run = (...args) => runTimeZoneMapUpdate(root, args)
    const snapshot = 'src/data/timezone-maps'
    const mapPath = join(root, snapshot, 'world-timezones.json')
    await mkdir(join(root, snapshot), { recursive: true })
    for (const file of [
      'src/data/timezone-regions.json',
      `${snapshot}/world-timezones.json`,
      `${snapshot}/world-timezones.source.json`,
    ])
      await copyFile(new URL(`../${file}`, import.meta.url), join(root, file))

    await assert.rejects(run('--unknown'), /Usage: update:timezones/)
    await run('--cached')
    const success = await readFile(reportPath, 'utf8')
    assert.equal(JSON.parse(success).status, 'success')
    assert.equal(JSON.parse(success).changed, false)

    const lock = join(root, '.update-lock')
    await mkdir(lock)
    await assert.rejects(run('--cached'), /Another update/)
    assert.equal(await readFile(reportPath, 'utf8'), success)
    await rm(lock, { recursive: true })

    await writeFile(mapPath, '{}')
    await assert.rejects(run('--cached'), /Missing cached asset or invalid checksum/)
    const failure = JSON.parse(await readFile(reportPath, 'utf8'))
    assert.equal(failure.status, 'failed')
    assert.equal(failure.phase, 'download')
    assert.equal(failure.release, source.release)
    assert.equal(await readFile(mapPath, 'utf8'), '{}')
    await assert.rejects(readFile(lock), { code: 'ENOENT' })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
