# Fitvora

An offline workout, nutrition and body tracker for **Android** phones and tablets, **Windows** and **Linux**. Log your
training set by set, plan a week of workouts that repeats, track meals, weight and measurements,
and see your progress. Your data stays on your device: no account, no sync, no network calls.

Built with **Tauri 2, Rust, Vue 3, TypeScript, Tailwind CSS 4 and shadcn-vue**, with **Bun** as
the only JavaScript runtime. It started from
[tauri-vue-starter](https://github.com/vanam-san/tauri-vue-starter) and brings the features of the
[fittrack](https://github.com/vanam-san/fittrack) desktop app to phones.

> **Status:** version 1.3.0. See [PROJECT_SHEET.md](PROJECT_SHEET.md)
> for the scope and decisions.

<p>
  <img src="website/src/assets/screenshots/phone-today.png" width="200" alt="The Today page with an overview of the week">
  <img src="website/src/assets/screenshots/phone-progress.png" width="200" alt="The progress graph of an exercise">
  <img src="website/src/assets/screenshots/phone-history.png" width="200" alt="The history calendar">
  <img src="website/src/assets/screenshots/phone-your-data.png" width="200" alt="Backup, export and import in Settings">
</p>

## Features

- **Workout logging:** weight and reps, reps only, distance and time, or time; mark sets done,
  notes, supersets, and a rest timer that keeps time in the background.
- **Exercises and routines:** a library with categories and favourites, saved routines, and a
  **weekly plan** that assigns a routine to each weekday and repeats every week.
- **History:** a calendar and list of past and planned workouts; copy, move and share a workout.
- **Progress:** graphs, personal records for every rep count, statistics by period and goals.
- **Body:** weight, body fat and your own measurements, with a **weight check-in** reminder every
  few days.
- **Steps:** a step counter that runs in the background, with a daily goal, streaks and charts.
- **BMI and daily calories:** an estimate from your weight, height, age, sex and activity level.
- **Dashboards:** put together your own from every chart, total and goal in the app.
- **Nutrition:** a daily journal of meals, snacks and drinks, with fibre, food presets and meal presets.
- **Tools:** 1RM, set, plate, running pace, BMI, calorie, body fat and macro calculators.
- **Look and units:** light and dark theme, accent colours, kilograms or pounds, kilometres or miles, and search for every page.
- **Your data:** a full backup and restore, and CSV and JSON export and import, as files
  you keep. The same backup works on Android, Windows and Linux.
- **On a computer:** everything above except step counting, reminders and the share menu, which need the Android app.

The [website](https://vanam-san.github.io/fitvora/) has the user guide.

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
./scripts/docker.ps1 bun run check    # all of the checks above, side by side
```

Android packages:

```powershell
./scripts/docker.ps1 -Android -Build                       # build the Android toolchain image
./scripts/docker.ps1 -Android bun run build:android:debug  # debug APK (x86_64, emulator)
./scripts/docker.ps1 -Emulator bun run emulator:check      # check that APK on the emulator (needs /dev/kvm)
./scripts/docker.ps1 -Android bun run build:android        # release APK + AAB in dist-artifacts/
```

Linux packages (GitHub Actions builds the Windows installer and the AppImage):

```powershell
./scripts/docker.ps1 bun run build:desktop --bundles deb,rpm
./scripts/docker.ps1 bun run bundles:collect --platform desktop   # copies them to dist-artifacts/
```

See the [development guide](doc/development.md) for Android and desktop builds, the emulator, signing,
versioning and releases.

## Documentation

- [Website](https://vanam-san.github.io/fitvora/): how to use the app, backups, and the export and import
  files. Its source is in [`website/`](website/).
- [PROJECT_SHEET.md](PROJECT_SHEET.md): scope, decisions and delivery phases
- [Architecture](doc/architecture.md), [technology stack](doc/tech-stack.md),
  [technical log](doc/technical-log.md) and [releases](doc/releases.md)
- [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md)

## License

[MIT](LICENSE).
