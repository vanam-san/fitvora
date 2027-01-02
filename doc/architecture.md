# Architecture

Fitvora is one Tauri 2 app for Android, Windows and Linux: a Vue 3 + TypeScript frontend running in
the system's WebView, and a Rust core that owns the SQLite database and native features. The diagram is
generated from the repository structure (`src/`, `src-tauri/`, `scripts/`, `.github/`, `website/`).

```mermaid
flowchart TB
  subgraph Phone["Android phone or tablet, Windows or Linux computer"]
    subgraph WebView["WebView (Android WebView, WebView2, WebKitGTK): Vue 3 frontend (src/)"]
      Router["router/ — routes built from config/navigation.ts"]
      Layouts["layouts/ — MobileLayout, DesktopLayout (wide windows on a computer)"]
      Pages["pages/ — today, dashboard, steps, history (calendar, list, one workout), exercises, routines, plan, nutrition, tools, body, progress, goals, statistics, records, settings, setup"]
      Components["components/ — ui (shadcn-vue), layout, dashboard, steps, profile, shared, training, workout, nutrition, body, goals, today, tools, charts, forms"]
      Stores["stores/ — Pinia: workout, exercises, routines, plan, foods, meals, body, goals, profile, steps, dashboards, appearance, settings, setup, ui"]
      Services["services/ — storage, db, userData, reminders, restAlert, closing, native, errors"]
      Router --> Layouts --> Pages --> Components
      Pages --> Stores --> Services
    end
    subgraph Core["Rust core (src-tauri/src)"]
      Commands["commands/ — app, db (settings), exercises, routines, plan, workouts, nutrition, body, insights, profile (and dashboards), steps, data (backup, export, import)"]
      Database["database/ — connection, migrations, repo, exercises, routines, plan, workouts, nutrition, body, progress, statistics, goals, profile, steps, dashboards, backup, transfer (JSON, CSV)"]
      Share["share.rs + SharePlugin.kt — share sheet, Android only"]
      Bars["system_bars.rs + SystemBarsPlugin.kt — icon colour of the status and navigation bars, Android only"]
      Plugins["Tauri plugins — log, os, dialog, fs, persisted-scope, notification; single-instance on a computer"]
      Steps["steps.rs + StepPlugin.kt — step counter, Android only"]
      Commands --> Database
      Commands --> Steps
      Commands --> Share
      Commands --> Bars
    end
    StepService["StepService.kt — foreground service, step sensor"]
    StepDb[("step store (StepStore.kt)")]
    Steps --> StepDb
    StepService --> StepDb
    SQLite[("fitvora.db (app data folder)")]
    Caps["capabilities/ — default.json, mobile.json, desktop.json"]
    Services -- "invoke (IPC)" --> Commands
    Services -- "plugin APIs" --> Plugins
    Caps -. "grants" .-> Commands
    Caps -. "grants" .-> Plugins
    Database --> SQLite
  end
  subgraph Build["Build and release"]
    Docker["docker/ + compose.yaml — dev, android, android-emulator"]
    Scripts["scripts/ — check, build-android, emulator-check, collect-bundles, version, release-*"]
    CI[".github/workflows — ci, rust-checks, android-build, desktop-build, release-tag, release, website"]
    Gradle["src-tauri/gen/android — Gradle project, manifests, icons"]
    Docker --> Scripts --> Gradle
    CI --> Scripts
  end
  subgraph Site["Documentation website, separate from the app"]
    Website["website/ — Astro Starlight pages, user guide"]
    GitHubPages["GitHub Pages"]
    Umami["Umami — visit counts, optional"]
    CI -- "build and deploy" --> Website --> GitHubPages
    GitHubPages -. "script in the reader's browser" .-> Umami
  end
  Gradle -- "APK / AAB" --> Phone
  CI -- "exe / deb / rpm / AppImage" --> Phone
```

This page has what the code does not explain by itself: the rules and the reasons.

## Frontend

- **Navigation is data.** `src/config/navigation.ts` lists every section; the routes, drawer, bottom bar,
  breadcrumbs and search all come from it. `router/pages.ts` maps a section to its page.
- **Settings** are kept in SQLite, or in `localStorage` in a plain browser. **Appearance** always uses
  `localStorage`, because `index.html` reads it before the first paint, so it is not in a backup. First-run
  setup has its own key, so resetting the settings does not show it again.
- **Page state** (day, view, filter, typed calculator values) is in the route's query, so going back restores it
  and one calculator can open another.
- **Logging** saves the whole workout half a second after a change, and at once when a set is done or the app is
  hidden. Saves run one at a time; a failed one keeps the changes on screen.
- **Rest timer:** the end time is stored with the workout and its notification is scheduled at once, so it arrives
  even when Android closed the app. While the app is open it cancels that notification 1.5 seconds before the
  end and alerts by itself. Each choice of sound and vibration is its own notification channel; only the one in
  use is kept.
- **Reminders** are set again when the app opens or returns and when what they depend on changes: 28 days of training
  reminders (ids from 1,000,000) and 8 weight check-ins (ids from 2,000,000). The ranges keep them apart from
  other notifications, which are left alone. The plugin restores them after a restart.
- **Weight check-in:** the question in the app needs no notification permission. It is not asked during a workout,
  over another dialog, or on a day it was put off.
- **Planned days** in History are shown from today on only, because the plan keeps no earlier versions.
- **Steps in the History calendar** come from the steps store and are compared with the current step goal, also on past
  days. They load apart from the workouts, which are shown without them when they fail; a workout filter hides them.
- **Worked out, not stored:** estimated 1RMs (from sets of 1 to 15 reps; the formula is a setting), the weeks of
  statistics (the first weekday is a setting), BMI and daily calories. Volume is added up within one workout, and food is
  averaged over the days that have any.
- **Plates:** `lib/plates.ts` looks at every weight that can be made, because taking the largest plate first does
  not always give the closest load or the fewest plates.
- **Units** are converted only for display and input. Of the measurements, only values in `kg` are converted. Bar and
  plate sizes never are: each unit has its own.
- **Dashboards** are lists of cards stored as JSON and checked field by field. Each card loads by itself, so one that
  fails does not stop the others.
- **Lists and times** open inside the page, because Android shows its own pickers over the whole screen.
- **Swipe for the menu** starts in the left half, but not in the 32 px at the edge, which belong to Android's Back
  gesture, nor on fields, charts or rows that scroll sideways. The page has `touch-pan-y`, because the WebView
  otherwise takes the swipe for scrolling.
- **Body estimates** are hidden when the profile says under 18. What is typed in a calculator is never saved.
- **Status and navigation bar:** the app draws behind them, and Android colours their icons for the theme of the phone. The
  appearance store tells it the theme of the app, at the start and after each change, and asks for light icons while an overlay darkens the screen.
- **After a restore, import or undo** `discardStorage()` stops any later write of old settings and the app loads
  again, so everything starts from the new data. Waiting settings are written before a backup.
- **Without the app** a plain browser has no database: pages with data show a notice, the calculators work.
- **Errors** not handled where they happen reach `services/errors.ts`: a log entry and a toast. A page that fails to
  render is replaced by an error card.

## Rust core

- **Commands:** each is listed in `build.rs` and granted in `capabilities/default.json`. Requests the user can correct
  return `AppError::Rejected`, whose message is shown as it is.
- **Migrations** run in a transaction. A database from a newer app version is refused.
- **Routines** are saved whole, which also tidies supersets: only neighbours, at least two exercises, one shared rest.
- **Weekly plan:** one query decides what falls on a date, for the page and the reminders: nothing before the start
  date, then the weekday's routine, then a skip or swap.
- **Workouts** copy the name and type of an exercise, and food entries and meal presets copy the food, so changing or
  deleting the original does not change history. A meal is logged with one statement: all of its foods or none.
  Finishing a workout removes the sets that are not done.
- **History filter:** it uses an exercise's current category, so a workout whose exercise was deleted is found only
  without a filter.
- **Records** are read from the done sets each time, so editing, moving or deleting a workout corrects them. Sets of a
  deleted exercise are left out; statistics still count them.
- **Measurements:** built-in types can be renamed and hidden but not deleted. A unit is fixed once a value or goal uses
  it, so stored numbers keep their meaning.
- **Backup** is a copy made with `VACUUM INTO`. A picked file is copied to the cache and checked before anything changes:
  SQLite header, version, exactly the tables of that version (so no triggers or views), `integrity_check` and
  `foreign_key_check`. It is then migrated and copied over the open database in one transaction. A workout that was
  running comes back paused. `before-last-change.db` keeps the data for one undo.
- **Import and export:** JSON is the format `fitvora-export` version 1, whose records refer to each other by name or
  place; CSV files become the same document. An import is one transaction and never changes what the app has: a
  finished workout is known by its start time, other records by their content. A food without fibre in the file
  also matches the same food with fibre in the app, because files from before 1.3.0 have none. The preview is the same
  import, rolled back. `tests/fixtures/export-v1.json` keeps version 1 files readable.
- **Files** are opened through the fs plugin, on Android only from `content://` locations, on a computer never from
  the app's own data folder. Restore, import and undo are
  refused during a workout.
- **Steps** are read from the counter's own store. A sync keeps the larger value of an hour instead of adding, so doing
  it twice changes nothing.

### Schema

Weights are kilograms, distances metres, durations seconds, days local `YYYY-MM-DD` text and instants Unix
milliseconds.

| Migration | Tables |
|---|---|
| `0001_init` | `settings` |
| `0002_exercises` | `exercise_categories`, `exercises` |
| `0003_exercise_catalog` | rows only: 9 categories and 170 built-in exercises |
| `0004_routines` | `routines`, `routine_exercises`, `weekly_plan`, `weekly_plan_days`, `weekly_plan_changes` |
| `0005_workouts` | `workouts`, `workout_exercises`, `workout_sets` |
| `0006_nutrition` | `foods`, `food_entries` |
| `0007_body` | `measurement_types` (body weight included), `measurements` |
| `0008_goals` | `exercise_goals`, `measurement_goals`, `targets` |
| `0009_profile` | `profile` |
| `0010_steps` | `step_hours`, `step_days`; a daily step goal in `targets` |
| `0011_dashboards` | `dashboards`, with one to start from |
| `0012_fibre_and_meals` | `meals`, `meal_foods`; fibre in `foods`, `food_entries` and `targets` |

## Windows and Linux

- The same frontend and Rust core. `tauri-plugin-single-instance` shows the open window instead of starting a second copy, so
  two copies never write to the database.
- **Closing the window** first saves changes that still wait (`services/closing.ts`), for at most three seconds. `capabilities/desktop.json`
  grants the one permission this needs.
- **Rest timer:** there is no notification, so the app plays its sound also when the window is hidden.
- **Saving a backup or export** writes a new file and then swaps it in, so a failed save keeps the old one. Rust opens only files that
  were chosen in the file picker.
- **Data** is in the app data folder of the user: `%APPDATA%\dev.vanam.fitvora` on Windows, `~/.local/share/dev.vanam.fitvora`
  on Linux.
- **The same backup on every platform:** migrations are checked out with LF line ends everywhere, so the table definitions
  that a restore compares are identical. `tests/fixtures/android-backup.db`, saved by the Android app, is restored by the tests on
  Linux and Windows.
- **Only on Android:** the step counter, scheduled reminders, the rest notification, vibration and the share sheet. On a
  computer their switches are hidden, steps from a backup can be seen, and a workout is copied as text instead.

## Android

- `gen/android` is the committed Gradle project. The main manifest turns Android backup off; the release manifest removes
  `INTERNET` and `ACCESS_LOCAL_NETWORK`. `USE_EXACT_ALARM` (`SCHEDULE_EXACT_ALARM` on Android 12) lets the rest timer end
  on time, and `VIBRATE` is for the alert while the app is open.
- **Step counter:** `StepService.kt` is a foreground service of type `health` that listens to the phone's step sensor, which
  counts by itself and delivers in batches. `StepLedger.kt` turns readings into steps for each hour; steps missed while
  nothing listened are counted at the next reading, and the day is marked as estimated. `StepStore.kt` is a store of its
  own, so counting never waits for the app's database. `StepStartReceiver.kt` starts it again after a restart or update.
- **Icons** come from `bun run tauri icon src-tauri/app-icon.json`; the monochrome layer for themed icons is added by hand.
