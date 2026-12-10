import assert from 'node:assert/strict'
import { test } from 'node:test'
import { releaseMode } from './plan-release.mjs'

test('only a real library release creates a version PR', () => {
  assert.deepEqual(
    releaseMode({
      changesets: [{}],
      releases: [{ name: '@idux/geo-areas', type: 'minor', newVersion: '0.2.0' }],
    }),
    { mode: 'version', title: 'chore(release): v0.2.0' },
  )
  for (const releases of [
    [{ name: 'unexpected', type: 'patch', newVersion: '1.0.1' }],
    [
      { name: '@idux/geo-areas', type: 'patch' },
      { name: 'unexpected', type: 'patch' },
    ],
  ])
    assert.throws(() => releaseMode({ changesets: [{}], releases }))
})

test('empty notes cannot trigger publication; consumed notes permit publication', () => {
  assert.equal(releaseMode({ changesets: [{}], releases: [] }).mode, 'none')
  assert.equal(releaseMode({ changesets: [], releases: [] }).mode, 'publish')
})
