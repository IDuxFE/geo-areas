import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

export function releaseMode(plan) {
  const releases = plan.releases.filter(({ type }) => type !== 'none')
  if (releases.length) {
    assert.equal(releases.length, 1, 'Only @idux/geo-areas may be released')
    assert.equal(releases[0].name, '@idux/geo-areas')
    return { mode: 'version', title: `chore(release): v${releases[0].newVersion}` }
  }
  // Empty notes alone must not authorize publishing or produce an empty version PR.
  return { mode: plan.changesets.length ? 'none' : 'publish', title: '' }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const require = createRequire(import.meta.resolve('@changesets/cli/package.json'))
  const { default: getReleasePlan } = require('@changesets/get-release-plan')
  const result = releaseMode(await getReleasePlan(process.cwd()))
  assert.ok(process.env.GITHUB_OUTPUT, 'GITHUB_OUTPUT is required')
  for (const [key, value] of Object.entries(result)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
  }
  console.log(`Release mode: ${result.mode}${result.title ? ` (${result.title})` : ''}`)
}
