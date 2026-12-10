import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const main = execFileSync('git', ['ls-remote', '--exit-code', 'origin', 'refs/heads/main'], {
  encoding: 'utf8',
  timeout: 30_000,
}).split(/\s+/)[0]
const current = sha === main
appendFileSync(process.env.GITHUB_OUTPUT, `current=${current}\n`)
if (!current) console.log(`::notice::Skipping superseded release ${sha}; main is now ${main}.`)
