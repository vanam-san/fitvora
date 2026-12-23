/**
 * Every check that has to pass before a change is done, the independent ones at the same time
 * (`bun run check`):
 *
 *   ./scripts/docker.ps1 bun run check
 *   ./scripts/docker.ps1 bun run check --only frontend    # or rust
 *
 * Four groups run side by side, the steps of one group in order: types; lint and the frontend
 * build; tests; Rust format, clippy and tests. A failed step stops only its own group, and its
 * output is shown. CARGO_BUILD_JOBS defaults to 4 and the tests use four workers, because the
 * groups share the processor.
 */
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CARGO = ['--manifest-path', 'src-tauri/Cargo.toml']

type Side = 'frontend' | 'rust'
const GROUPS: { side: Side; steps: string[][] }[] = [
  // `bun run build` is `typecheck` and then `vite build`.
  { side: 'frontend', steps: [['bun', 'run', 'typecheck']] },
  { side: 'frontend', steps: [['bun', 'run', 'lint'], ['bun', 'run', 'vite', 'build']] },
  // The time limit of a test is for one that hangs, not for one that waits for the other groups.
  { side: 'frontend', steps: [['bun', 'run', 'test', '--maxWorkers=4', '--testTimeout=20000']] },
  {
    side: 'rust',
    steps: [
      ['cargo', 'fmt', ...CARGO, '--check'],
      ['cargo', 'clippy', ...CARGO, '--all-targets', '--', '-D', 'warnings'],
      ['cargo', 'test', ...CARGO],
    ],
  },
]

const { values } = parseArgs({ options: { only: { type: 'string' } } })
if (values.only !== undefined && values.only !== 'frontend' && values.only !== 'rust') {
  console.error(`--only must be frontend or rust, not ${values.only}`)
  process.exit(2)
}
process.env.CARGO_BUILD_JOBS ??= '4'
const started = performance.now()
const seconds = (since: number) => `${((performance.now() - since) / 1000).toFixed(0)} s`

async function runGroup(steps: string[][]): Promise<boolean> {
  for (const [i, step] of steps.entries()) {
    const name = step.join(' ').replace(` ${CARGO.join(' ')}`, '')
    const since = performance.now()
    const child = Bun.spawn(step, { cwd: ROOT, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
    if (code !== 0) {
      const skipped = steps.length - i - 1
      console.error(`\nFAIL  ${name} (${seconds(since)})\n${out}${err}${skipped ? `\n${skipped} later step(s) of this group did not run.\n` : ''}`)
      return false
    }
    console.log(`PASS  ${name} (${seconds(since)})`)
  }
  return true
}

const results = await Promise.all(GROUPS.filter((g) => !values.only || g.side === values.only).map((g) => runGroup(g.steps)))
const passed = results.every(Boolean)
console.log(`\n${passed ? 'Every check passed' : 'Some checks failed'} in ${seconds(started)}.`)
process.exit(passed ? 0 : 1)
