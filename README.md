# Fitvora

An offline workout, nutrition and body tracker for **Android** phones and tablets. Log your
training set by set, plan a week of workouts that repeats, track meals, weight and measurements,
and see your progress. Your data stays on your phone: no account, no sync, no network calls.

Built with **Tauri 2, Rust, Vue 3, TypeScript, Tailwind CSS 4 and shadcn-vue**, with **Bun** as
the only JavaScript runtime. It started from
[tauri-vue-starter](https://github.com/vanam-san/tauri-vue-starter) and brings the features of the
desktop app [fittrack](https://github.com/vanam-san/fittrack) to Android.

> **Status:** in development, toward version 1.0.0. Phases 1 to 9 (the app shell, Android
> build, database, settings, exercises, routines, the weekly plan, workout logging, the rest
> timer, the workout history, the calculators, the food journal, body tracking, progress, records,
> statistics and goals) are done; export, import, backup and the release checks follow in Phase 10. See [PROJECT_SHEET.md](PROJECT_SHEET.md) for the full scope and plan.

## Features (planned for 1.0.0)

- **Workout logging:** weight and reps, reps only, distance and time, or time; mark sets done,
  notes, supersets, and a rest timer that keeps time in the background.
- **Exercises and routines:** a library with categories and favourites, saved routines, and a
  **weekly plan** that assigns a routine to each weekday and repeats every week.
- **History:** a calendar and list of past and planned workouts; copy, move and share a workout.
- **Progress:** graphs, personal records for every rep count, statistics by period and goals.
- **Body:** weight, body fat and your own measurements, with a **weight check-in** reminder every
  few days.
- **Nutrition:** a daily journal of meals, snacks and drinks, with food presets.
- **Tools:** 1RM, set and plate calculators.
- **Your data:** CSV and JSON export and import, and a full backup and restore.

## Development

No host toolchain is needed: everything runs in Docker (Docker Desktop with the Linux engine, or
Docker Engine in WSL).

```powershell
./scripts/docker.ps1 -Build                  # build the toolchain image
./scripts/docker.ps1 bun install
./scripts/docker.ps1 -Ports bun run dev      # browser preview at http://localhost:1420
```

Checks:

```powershell
./scripts/docker.ps1 bun run lint
./scripts/docker.ps1 bun run typecheck
./scripts/docker.ps1 bun run test
./scripts/docker.ps1 bun run build
./scripts/docker.ps1 cargo fmt --manifest-path src-tauri/Cargo.toml --check
./scripts/docker.ps1 cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
./scripts/docker.ps1 cargo test --manifest-path src-tauri/Cargo.toml
```

Android packages:

```powershell
./scripts/docker.ps1 -Android -Build                       # build the Android toolchain image
./scripts/docker.ps1 -Android bun run build:android:debug  # debug APK (x86_64, emulator)
./scripts/docker.ps1 -Android bun run build:android        # release APK + AAB in dist-artifacts/
```

See the [development guide](doc/development.md) for Android builds, the emulator, signing,
versioning and releases.

## Documentation

- [PROJECT_SHEET.md](PROJECT_SHEET.md): scope, decisions and delivery phases
- [Architecture](doc/architecture.md), [technology stack](doc/tech-stack.md),
  [technical log](doc/technical-log.md) and [releases](doc/releases.md)
- [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md)

## License

[MIT](LICENSE).
