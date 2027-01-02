# Coding agent instructions — Fitvora

These instructions apply to AI coding agents (and are a useful summary for human contributors)
working in this repository.

## Sources of truth

1. **General engineering baseline:** retrieve and follow
   <https://github.com/vanam-san/agents.md/blob/main/AGENTS.md>. If it cannot be accessed, report
   that instead of assuming its contents. This file overrides it where they differ.
2. **Product scope:** [PROJECT_SHEET.md](PROJECT_SHEET.md) defines what Fitvora is, its sections, the
   decisions (D1–D10) and the delivery phases with their gates.
3. **Contributor workflow:** [CONTRIBUTING.md](CONTRIBUTING.md) and [README.md](README.md).
4. **Optional local documents:** maintainers may keep `MASTER_PROMPT.md`, `IMPLEMENTATION_PLAN.md`,
   `ACCEPTANCE_CHECKLIST.md`, `RELEASE_SPEC.md` and `PROJECT_STATUS.md` in their working copy.
   They are git-ignored. If present, read them as well and keep `PROJECT_STATUS.md` updated after
   each phase with commands, outcomes and blockers. If absent, this file is sufficient.

When documents conflict, the mandatory Bun rules below win; report any unresolved conflict.

## Working rules

- Inspect the repository before editing. Preserve existing user changes.
- Implement real, working files and features — not proposals, placeholder pages or TODO stubs.
- Keep the workspace buildable after every change; fix errors before moving on.
- Never invent build results, test results, artifacts or checksums. Only claim what was run.
- Do not commit, push, tag or publish without the owner's explicit authorization. A release tag
  goes out with its release PR: approving and merging the release PR is the authorization for its
  tag (see "Versioning and releases"). Never push a release tag by hand in a separate step.
- Keep secrets and signing material out of source control.
- Refresh the generated `doc/` folder (architecture, technical log, tech stack, releases) as part
  of any change that affects it. `doc/` is the only documentation folder; do not add `docs/`.
- **Keep the website current.** A change that adds, changes or removes something people see or do in
  the app updates the matching page in `website/src/content/docs/` in the same pull request. A new
  feature without a fitting page gets a new one, listed in `sidebar` in `website/astro.config.ts`.
  The website holds the only copy of the user guide.

## Bun toolchain (mandatory)

- Bun is the **only** JavaScript runtime, package manager and script runner. Never use Node.js,
  npm, npx, pnpm or yarn, and never add their setup steps to CI.
- Commit only `bun.lock` for JavaScript (the app's and `website/bun.lock`), plus
  `src-tauri/Cargo.lock` for Rust.
- Bun is pinned in `.bun-version`, `package.json` `packageManager`, the Docker image and CI. Use
  `bun install --frozen-lockfile` in CI.
- `bunfig.toml` sets `run.bun = true` so package binaries run under Bun. If a tool does not work
  under Bun, replace it or report a blocker — do not fall back to Node.
- Rust/Cargo and the platform SDKs (Android SDK/NDK, Gradle, Xcode, MSVC) remain responsible for
  native builds.
- The host may have no toolchain installed. Use the Docker toolchain (`compose.yaml`,
  `scripts/docker.ps1`) rather than installing tools on the host.

## Architecture

- **Fitvora targets Android first, and Windows and Linux** (PROJECT_SHEET D1). One Vue 3 +
  TypeScript (strict) frontend; `MobileLayout` on Android and in narrow windows, `DesktopLayout` in
  wide windows on a computer. A backup must restore on every platform. Do not
  create separate frontend projects; the documentation website in `website/` (Astro Starlight, its own
  `package.json` and `bun.lock`) is the one exception and shares no code with the app. There is no macOS build, tray icon or
  updater; do not add them. Anything only Android can do must be hidden or explained on a computer.
- Reusable UI lives in `src/components` (shadcn-vue primitives in `src/components/ui`, added with
  the shadcn-vue CLI). Pages in `src/pages`, state in Pinia stores, routes in `src/router`.
- Native work belongs in Rust (`src-tauri/src/commands`, `database`, `services`, `models`).
  Keep frontend and backend responsibilities separate.
- Tauri capabilities follow least privilege. Native features must still degrade gracefully in a
  plain browser preview.
- SQLite access uses migrations and parameterized queries only. Core features work offline.
- Fitvora has no demo-only features; anything demo-only added later must be clearly labelled.

## Quality bar

No broken navigation, dead buttons, TypeScript or Rust errors, unnecessary console errors,
mobile horizontal overflow, missing icons or hard-coded secrets. Provide loading, error and empty
states, accessible labels and keyboard navigation.

Before declaring work complete, run (natively or through `scripts/docker.ps1`):

```bash
bun run lint
bun run typecheck
bun run test
bun run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

`bun run check` runs all of these at the same time. If `website/` changed, also run
`./scripts/docker.ps1 -Website bun run build`, which fails on broken internal links.

## Delivery phases

Phases 1–10 and their gates are in [PROJECT_SHEET.md](PROJECT_SHEET.md#delivery-phases). Stop at every
gate with a completion report (commands run, real results, what is untested) and wait for the
owner before starting the next phase.

**Fitvora-specific rules:**

- Local only: no runtime network calls, no remote content, no telemetry. This is about the app; the
  website may load Umami (PROJECT_SHEET D13).
- Docker only: run every check and build through `scripts/docker.ps1`; install nothing on the host.
- Weights are stored in kilograms and distances in metres; convert to the chosen units only for display and input.
- No cloud sync or account. Data leaves the device only as a file the user exports or a workout the user shares (PROJECT_SHEET D3).

## Versioning and releases

- `VERSION` is the single source of truth. It is synchronized to `package.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (and `Cargo.lock`) and Android
  `versionName`/`versionCode`. Android `versionCode` must always increase.
- Follow [Semantic Versioning](https://semver.org/). The bump comes from the Conventional Commits
  since the last `vX.Y.Z` tag; the largest one wins:

  | Commits since the last release | Bump | From 1.2.3 |
  |---|---|---|
  | breaking change: `type!:` or a `BREAKING CHANGE:` footer | major | 2.0.0 |
  | `feat` | minor | 1.3.0 |
  | `fix` or `perf` | patch | 1.2.4 |
  | only `docs`, `chore`, `ci`, `test`, `refactor`, `build`, `style` | none needed | — |

- Release flow: on a branch, run `bun run version:auto` (it picks the bump above, updates every
  version file and rolls the changelog; `--dry-run` previews), and open a release PR titled
  `chore(release): vX.Y.Z`. CI's `release:check` fails a bump smaller than the commits need.
  When the PR merges, `.github/workflows/release-tag.yml` re-runs the release gate, tags the merge
  commit `vX.Y.Z` and calls `release.yml`, which builds and **publishes** the release.
  Merging is therefore the approval to publish, and the tag goes out with the PR; do not tag separately.
- Release notes are built by `bun run release:notes`: the version's CHANGELOG groups, a Downloads
  table from the release manifest and a link to the diff since the previous tag. Write
  `CHANGELOG.md` entries for app users, one line each; tests, CI, docs and agent files stay out
  of it (see CONTRIBUTING.md).
- `bun run version:patch|minor|major` remain for a deliberately larger bump; `bun run
  release:check` still refuses one that is too small. Never silently overwrite, move or delete an
  existing release or tag.
- Every distributed artifact includes the version and real architecture in its filename, for
  example `Fitvora_1.4.0_arm64-v8a.apk`, `Fitvora_1.4.0_x64-setup.exe` or `Fitvora_1.4.0_amd64.deb`
  (underscores, no spaces; `bun run bundles:collect` produces them). Never publish generic names such as
  `app.apk`.
- Release gates: the tag matches `VERSION`; the bump covers the commits since the last tag; all
  version files agree; only real build outputs are
  collected; SHA256 checksums and the JSON release manifest are computed from those outputs; a
  failed target fails the release instead of publishing a fake or empty artifact; signing
  credentials come only from CI secrets; debug and signed builds are clearly distinguished.
- If a platform cannot be built in the current environment, configure its CI job and document
  exactly what remains untested.

## Commits and pull requests

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) for commit messages and
PR titles, and follow [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).
