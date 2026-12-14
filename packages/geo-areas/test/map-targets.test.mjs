import assert from 'node:assert/strict'
import { test } from 'node:test'
import { availableMaps, loadMap, loadGeoJSON } from '../dist/geojson.js'
import { loadMapNavigation } from '../dist/map-navigation.js'
import { countries } from '../dist/countries.js'
import { setLocale } from '../dist/locale.js'
import { mapTargets } from '../dist/generated/map-targets.js'
import { generateMapTargets } from '../scripts/map-targets.mjs'
import { transform } from 'esbuild'

test('regenerating navigation from the committed geometry reproduces the search index', async () => {
  const maps = new Map()
  for (const id of availableMaps) {
    if (id !== 'china') maps.set(id, await loadGeoJSON(id))
  }
  const { code } = await transform(generateMapTargets(maps, countries), {
    loader: 'ts',
    format: 'esm',
  })
  const regenerated = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  )
  assert.deepEqual(regenerated.mapTargets, mapTargets)
})

test('basic navigation follows current geometry and loads terminal targets directly', async () => {
  let terminalCount = 0
  for (const id of availableMaps) {
    const { data, targets } = await loadMap(id)
    assert.deepEqual(data, await loadGeoJSON(id))
    for (const target of targets) {
      assert.ok(data.features.some(({ properties }) => properties.code === target.code))
      assert.ok(target.names.en && target.names['zh-CN'])
      if (target.kind === 'feature') {
        terminalCount++
        const terminal = await loadMap(target)
        assert.ok(terminal.data.features.length)
        assert.ok(terminal.data.features.every(({ properties }) => properties.code === target.code))
        assert.deepEqual(terminal.targets, [])
      }
    }
  }
  assert.ok(terminalCount > 0)
})

test('full search agrees with basic navigation and includes standalone territories', async () => {
  const [root] = await loadMapNavigation()
  assert.equal(root.target.mapId, 'world')
  const clickable = await loadMap('world')
  for (const target of clickable.targets) {
    assert.deepEqual(root.children.find((node) => node.target.code === target.code)?.target, target)
  }
  async function visit(node) {
    const loaded = await loadMap(node.target)
    if (node.target.code !== 'world')
      assert.deepEqual(
        node.children.map(({ target }) => target),
        loaded.targets,
      )
    for (const child of node.children) await visit(child)
  }
  await visit(root)
  for (const { code } of countries) {
    if (availableMaps.includes(code))
      assert.ok(root.children.some(({ target }) => target.code === code))
  }
  root.target.names.en = 'changed'
  assert.equal((await loadMapNavigation())[0].target.names.en, 'World')
})

test('map loading handles aliases, independent results, locale capture and invalid selections', async () => {
  assert.deepEqual(await loadMap('china'), await loadMap('CN-provinces'))
  const first = await loadMap('world')
  first.data.features.length = 0
  first.targets[0].names.en = 'changed'
  const next = await loadMap('world')
  assert.ok(next.data.features.length)
  assert.notEqual(next.targets[0].names.en, 'changed')
  try {
    setLocale('en')
    const pending = loadMap('world')
    setLocale('zh-CN')
    const english = await pending
    assert.equal(
      english.data.features.find(({ properties }) => properties.code === 'CN').properties.name,
      'China',
    )
  } finally {
    setLocale('zh-CN')
  }
  await assert.rejects(
    loadMap({ kind: 'feature', mapId: 'world', featureCode: 'missing' }),
    /Missing boundary/,
  )
  for (const id of ['toString', '__proto__', 'missing'])
    await assert.rejects(loadMap(id), /Unknown map/)
})

test('navigation treats an unindexed child as a leaf and stops at a cycle', async () => {
  const original = mapTargets.world
  const target = (mapId) => ({
    kind: 'map',
    mapId,
    code: mapId,
    names: { en: mapId, 'zh-CN': mapId },
  })
  try {
    mapTargets.world = [target('unindexed'), target('world')]
    const [root] = await loadMapNavigation()
    assert.deepEqual(
      root.children,
      mapTargets.world.map((target) => ({ target, children: [] })),
    )
  } finally {
    mapTargets.world = original
  }
})
