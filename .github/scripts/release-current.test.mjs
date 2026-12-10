import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const script = fileURLToPath(new URL('./release-current.mjs', import.meta.url))

test('the write guard accepts current main and skips a pinned checkout after main advances', () => {
  const directory = mkdtempSync(join(tmpdir(), 'geo-areas-release-guard-'))
  const remote = join(directory, 'remote.git')
  const checkout = join(directory, 'checkout')
  const output = join(directory, 'output')
  const git = (args) =>
    execFileSync('git', args, { cwd: checkout, encoding: 'utf8', stdio: 'pipe' }).trim()
  const guard = () =>
    execFileSync(process.execPath, [script], {
      cwd: checkout,
      env: { ...process.env, GITHUB_OUTPUT: output },
      encoding: 'utf8',
      stdio: 'pipe',
    })
  try {
    execFileSync('git', ['init', '--bare', remote], { stdio: 'pipe' })
    execFileSync('git', ['init', '-b', 'main', checkout], { stdio: 'pipe' })
    git(['config', 'user.name', 'Release test'])
    git(['config', 'user.email', 'release-test@example.invalid'])
    git(['commit', '--allow-empty', '-m', 'initial'])
    git(['remote', 'add', 'origin', remote])
    git(['push', 'origin', 'main'])
    const pinned = git(['rev-parse', 'HEAD'])
    guard()
    git(['commit', '--allow-empty', '-m', 'new main'])
    git(['push', 'origin', 'main'])
    git(['checkout', '--detach', pinned])
    assert.match(guard(), /Skipping superseded release/)
    assert.equal(readFileSync(output, 'utf8'), 'current=true\ncurrent=false\n')
    git(['remote', 'set-url', 'origin', join(directory, 'missing.git')])
    assert.throws(guard)
    assert.equal(readFileSync(output, 'utf8'), 'current=true\ncurrent=false\n')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
