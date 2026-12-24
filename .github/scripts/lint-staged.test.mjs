import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('the pre-commit lint check accepts ignored generated files but rejects real warnings', () => {
  const directory = mkdtempSync(join(tmpdir(), 'geo-areas-lint-staged-'))
  const git = (args) => execFileSync('git', args, { cwd: directory, stdio: 'pipe' })
  const lintStaged = () =>
    spawnSync('pnpm', ['exec', 'lint-staged'], { cwd: directory, encoding: 'utf8' })
  const diagnostics = (result) => `${result.stdout}\n${result.stderr}`
  try {
    for (const file of ['package.json', '.oxlintrc.json', '.oxfmtrc.json']) {
      copyFileSync(join(root, file), join(directory, file))
    }
    symlinkSync(join(root, 'node_modules'), join(directory, 'node_modules'), 'junction')
    git(['init', '-b', 'main'])
    git(['config', 'user.name', 'Lint test'])
    git(['config', 'user.email', 'lint-test@example.invalid'])
    git(['add', 'package.json', '.oxlintrc.json', '.oxfmtrc.json'])
    git(['commit', '--no-verify', '-m', 'initial'])

    const generated = 'packages/geo-areas/src/generated/map-targets.ts'
    mkdirSync(join(directory, 'packages/geo-areas/src/generated'), { recursive: true })
    writeFileSync(join(directory, generated), 'debugger\n')
    writeFileSync(join(directory, 'report.json'), '{"changed":true}\n')
    git(['add', generated, 'report.json'])
    const generatedOnly = lintStaged()
    assert.equal(generatedOnly.status, 0, diagnostics(generatedOnly))
    assert.equal(git(['show', `:${generated}`]).toString(), 'debugger\n')
    assert.equal(git(['show', ':report.json']).toString(), '{ "changed": true }\n')

    // Keep the ignored file staged alongside a real lint warning.
    writeFileSync(join(directory, 'warning.ts'), 'debugger\n')
    git(['add', 'warning.ts'])
    const mixed = lintStaged()
    assert.equal(mixed.status, 1, diagnostics(mixed))
    assert.match(diagnostics(mixed), /no-debugger/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
