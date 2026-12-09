import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { acquireUpdateLock, installEntries } from './snapshot.mjs'
import { errorDetails } from './source-client.mjs'

const releaseUrl =
  'https://api.github.com/repos/evansiroky/timezone-boundary-builder/releases/latest'
const archiveName = 'timezones-with-oceans.geojson.zip'
const aliasesName = 'timezone-names-with-oceans-1970.json'
// Keep finer detail for small regions such as city-states.
const interval = '$.area < 1e9 ? "0m" : "2000m"'
const precision = '0.00001'
const mapshaper = 'mapshaper@0.8.20'
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function readIfPresent(path) {
  try {
    return await readFile(path)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

async function processGeometry(features, run) {
  const directory = await mkdtemp(join(tmpdir(), 'geo-areas-timezones-'))
  try {
    const input = join(directory, 'input.geojson')
    const output = join(directory, 'output.geojson')
    await writeFile(input, JSON.stringify({ type: 'FeatureCollection', features }))
    const args = ['--yes', '--package', mapshaper, 'mapshaper', input]
    args.push('-dissolve', 'tzid', 'allow-overlaps', '-filter-fields', 'tzid')
    args.push('-simplify', 'dp', 'variable', `interval=${interval}`, 'keep-shapes')
    args.push('-o', 'format=geojson', `precision=${precision}`, output)
    run('npx', args, { stdio: 'inherit' })
    return JSON.parse(await readFile(output, 'utf8'))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export async function updateTimeZoneMap({
  cacheDir,
  dataDir,
  ids,
  root = dirname(dataDir),
  cached = false,
  fetcher = fetch,
  run = execFileSync,
  install = installEntries,
  onPhase = () => {},
}) {
  async function request(url, accept) {
    const response = await fetcher(url, {
      headers: { accept },
      signal: AbortSignal.timeout(120000),
    })
    assert.ok(response.ok, `HTTP ${response.status}: ${url}`)
    return response
  }

  const mapPath = join(dataDir, 'world-timezones.json')
  const sourcePath = join(dataDir, 'world-timezones.source.json')
  const [mapBytes, sourceBytes] = await Promise.all([
    readIfPresent(mapPath),
    readIfPresent(sourcePath),
  ])
  const installed = sourceBytes && JSON.parse(sourceBytes)
  const release = cached
    ? {
        tag_name: installed?.release,
        assets: [
          [archiveName, installed?.archive],
          [aliasesName, installed?.aliases],
        ].map(([name, asset]) => ({
          name,
          browser_download_url: asset?.url,
          digest: `sha256:${asset?.sha256}`,
        })),
      }
    : await (await request(releaseUrl, 'application/vnd.github+json')).json()
  assert.match(release.tag_name ?? '', /^\d{4}[a-z]+$/, 'Missing or invalid time zone release')
  function findAsset(name) {
    const asset = release.assets.find((item) => item.name === name)
    assert.match(asset?.digest ?? '', /^sha256:[a-f0-9]{64}$/, name)
    return asset
  }
  async function download(asset) {
    const path = join(cacheDir, `${release.tag_name}-${asset.name}`)
    const sha256 = asset.digest.slice(7)
    const cachedBytes = await readIfPresent(path)
    if (cachedBytes && hash(cachedBytes) === sha256) return path
    assert.ok(!cached, `Missing cached asset or invalid checksum: ${path}`)
    const response = await request(asset.url, 'application/octet-stream')
    const bytes = Buffer.from(await response.arrayBuffer())
    assert.equal(hash(bytes), sha256, asset.name)
    await writeFile(path, bytes)
    return path
  }

  const archive = findAsset(archiveName)
  const aliases = findAsset(aliasesName)
  const describe = (asset) => ({ url: asset.browser_download_url, sha256: asset.digest.slice(7) })
  const landIds = [...ids].sort()
  const source = {
    schemaVersion: 1,
    release: release.tag_name,
    archive: describe(archive),
    aliases: describe(aliases),
    timezoneIdsSha256: hash(JSON.stringify(landIds)),
    simplification: { tool: mapshaper, method: 'douglas-peucker', interval, precision },
  }
  if (installed && mapBytes) {
    const { geojsonSha256, ...previous } = installed
    if (JSON.stringify(previous) === JSON.stringify(source) && hash(mapBytes) === geojsonSha256) {
      return { release: source.release, changed: false }
    }
  }

  onPhase('download', source.release)
  await mkdir(cacheDir, { recursive: true })
  const [archivePath, aliasesPath] = await Promise.all([download(archive), download(aliases)])
  onPhase('transform', source.release)
  const aliasGroups = JSON.parse(await readFile(aliasesPath, 'utf8'))
  const canonical = new Map(
    Object.entries(aliasGroups).flatMap(([id, related]) => related.map((alias) => [alias, id])),
  )
  const { features } = JSON.parse(
    run('unzip', ['-p', archivePath, 'combined-with-oceans.json'], {
      encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024,
    }),
  )
  const remapped = features.map(({ geometry, properties: { tzid } }) => {
    const id = tzid.startsWith('Etc/') || ids.has(tzid) ? tzid : canonical.get(tzid)
    assert.ok(
      id && (id.startsWith('Etc/') || ids.has(id)),
      `Cannot reconcile ${tzid} in the ${source.release} boundary release with the bundled IANA IDs`,
    )
    return { type: 'Feature', geometry, properties: { tzid: id } }
  })
  const map = await processGeometry(remapped, run)
  onPhase('validate', source.release)
  const mapIds = map.features.map(({ properties }) => properties.tzid)
  assert.equal(new Set(mapIds).size, mapIds.length, 'Duplicate time zone boundaries')
  assert.deepEqual(mapIds.filter((id) => !id.startsWith('Etc/')).sort(), landIds)
  for (const id of ['Etc/GMT+12', 'Etc/GMT-12']) assert.ok(mapIds.includes(id), id)
  for (const { geometry, properties } of map.features) {
    assert.ok(
      ['Polygon', 'MultiPolygon'].includes(geometry?.type) && geometry.coordinates.length,
      `Missing polygon for ${properties.tzid}`,
    )
  }

  const geojson = JSON.stringify(map) + '\n'
  onPhase('install', source.release)
  const stage = await mkdtemp(join(root, '.update-timezone-map-'))
  try {
    await writeFile(join(stage, 'world-timezones.json'), geojson)
    await writeFile(
      join(stage, 'world-timezones.source.json'),
      JSON.stringify({ ...source, geojsonSha256: hash(geojson) }, null, 2) + '\n',
    )
    await mkdir(dataDir, { recursive: true })
    await install(
      stage,
      root,
      [mapPath, sourcePath].map((path) => [basename(path), relative(root, path)]),
    )
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
  return { release: source.release, changed: true }
}

export async function runTimeZoneMapUpdate(root, args) {
  assert.ok(
    args.length === 0 || (args.length === 1 && args[0] === '--cached'),
    'Usage: update:timezones [--cached]',
  )
  const cacheDir = join(root, '.cache')
  await mkdir(cacheDir, { recursive: true })
  const reportPath = join(cacheDir, 'timezone-map-update-report.json')
  const startedAt = new Date().toISOString()
  let phase = 'lock'
  let release, releaseLock
  let recoveryRequired = false
  const report = (result) =>
    writeFile(
      reportPath,
      JSON.stringify(
        {
          ...result,
          phase,
          release,
          startedAt,
          checkedAt: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
    )
  try {
    releaseLock = await acquireUpdateLock(root)
    phase = 'inputs'
    const regions = JSON.parse(await readFile(join(root, 'src/data/timezone-regions.json'), 'utf8'))
    const ids = new Set(Object.values(regions).flat())
    phase = 'release'
    const result = await updateTimeZoneMap({
      root,
      cacheDir,
      ids,
      cached: args[0] === '--cached',
      dataDir: join(root, 'src/data/timezone-maps'),
      onPhase: (next, tag) => {
        phase = next
        release = tag
        console.log(`Time zone map ${tag}: ${next}`)
      },
    })
    release = result.release
    phase = 'complete'
    await report({ status: 'success', changed: result.changed })
    console.log(
      result.changed
        ? `Updated world-timezones to ${release}.`
        : `world-timezones already matches ${release}.`,
    )
  } catch (error) {
    recoveryRequired = error.code === 'SNAPSHOT_RECOVERY_REQUIRED'
    if (releaseLock) await report({ status: 'failed', details: errorDetails(error) })
    throw error
  } finally {
    if (!recoveryRequired) await releaseLock?.()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runTimeZoneMapUpdate(fileURLToPath(new URL('..', import.meta.url)), process.argv.slice(2))
}
