# Architecture

Fitvora is one Tauri 2 app for Android: a Vue 3 + TypeScript frontend running in the Android
WebView, and a Rust core that owns the SQLite database and native features. The diagram is
generated from the repository structure (`src/`, `src-tauri/`, `scripts/`, `.github/`).

```mermaid
flowchart TB
  subgraph Phone["Android phone or tablet"]
    subgraph WebView["Android WebView: Vue 3 frontend (src/)"]
      Router["router/ — routes built from config/navigation.ts"]
      Layouts["layouts/ — MobileLayout, DesktopLayout (browser preview)"]
      Pages["pages/ — today, dashboard, steps, history (calendar, list, one workout), exercises, routines, plan, nutrition, tools, body, progress, goals, statistics, records, settings, setup"]
      Components["components/ — ui (shadcn-vue), layout, dashboard, steps, profile, shared, training, workout, nutrition, body, goals, today, tools, charts, forms"]
      Stores["stores/ — Pinia: workout, exercises, routines, plan, foods, body, goals, profile, steps, dashboards, appearance, settings, setup, ui"]
      Services["services/ — storage, db, userData, reminders, restAlert, native, errors"]
      Router --> Layouts --> Pages --> Components
      Pages --> Stores --> Services
    end
    subgraph Core["Rust core (src-tauri/src)"]
      Commands["commands/ — app, db (settings), exercises, routines, plan, workouts, nutrition, body, insights, profile (and dashboards), steps, data (backup, export, import)"]
      Database["database/ — connection, migrations, repo, exercises, routines, plan, workouts, nutrition, body, progress, statistics, goals, profile, steps, dashboards, backup, transfer (JSON, CSV)"]
      Share["share.rs + SharePlugin.kt — Android share sheet"]
      Plugins["Tauri plugins — log, os, dialog, fs, persisted-scope, notification"]
      Steps["steps.rs + StepPlugin.kt — step counter"]
      Commands --> Database
      Commands --> Steps
      Commands --> Share
    end
    StepService["StepService.kt — foreground service, step sensor"]
    StepDb[("step store (StepStore.kt)")]
    Steps --> StepDb
    StepService --> StepDb
    SQLite[("fitvora.db (app data folder)")]
    Caps["capabilities/ — default.json, mobile.json"]
    Services -- "invoke (IPC)" --> Commands
    Services -- "plugin APIs" --> Plugins
    Caps -. "grants" .-> Commands
    Caps -. "grants" .-> Plugins
    Database --> SQLite
  end
  subgraph Build["Build and release"]
    Docker["docker/ + compose.yaml — dev, android, android-emulator"]
    Scripts["scripts/ — check, build-android, emulator-check, collect-bundles, version, release-*"]
    CI[".github/workflows — ci, android-build, release-tag, release"]
    Gradle["src-tauri/gen/android — Gradle project, manifests, icons"]
    Docker --> Scripts --> Gradle
    CI --> Scripts
  end
  Gradle -- "APK / AAB" --> Phone
```

## Frontend

- **Navigation is data.** `src/config/navigation.ts` lists every section with its path, icon,
  delivery phase and whether it is in the bottom bar. `router/routes.ts` builds the routes from
  it, and the sidebar, mobile drawer, bottom bar, breadcrumbs and command palette read the same
  list. `router/pages.ts` maps a section to its page; a section without one renders
  `SectionPage.vue`, which shows the phase its screens land in. A section with a `detail` page also
  gets `/<section>/<id>` and `/<section>/new`.
- **Layouts.** `MobileLayout` is the Android app (top bar, bottom bar with More, drawer).
  `DesktopLayout` (sidebar and top bar) is used only by a wide browser preview.
- **Settings** are a Pinia store persisted through `services/storage.ts`, which keeps them in
  SQLite through the `kv_*` commands and falls back to `localStorage` in a plain browser.
  **Appearance** always uses `localStorage`, because `index.html` reads it before the first paint.
- **First-run setup** (`pages/setup/FirstRunSetup.vue`) replaces the layout in `App.vue` until it
  is finished or skipped. The `setup` store records that under its own key, so resetting the
  settings does not show it again.
- **Training data** (exercises, routines, weekly plan) is read through the typed calls in
  `services/db.ts` into one Pinia store each, which reloads after every change. It exists only in
  SQLite, so a plain browser shows a notice instead (`components/shared/DataState.vue`).
- **Supersets** are edited as links between neighbours (`lib/superset.ts`) and stored as group
  numbers.
- **Logging** (`composables/useWorkoutEditor.ts`) edits one workout and saves it whole, half a
  second after a change and at once when a set is done or the app is hidden. Saves run one at a
  time; a failed one keeps the changes on screen. The `workout` store holds the workout in
  progress, `pages/history/WorkoutPage.vue` its own copy of a saved one.
- **Rest timer** (`stores/workout.ts`, `services/restAlert.ts`): the end time is stored with the
  workout, and a notification is scheduled for it at once, so it arrives even when Android closed
  the app. While the app is open it cancels that notification 1.5 seconds before the end and
  vibrates and plays a tone itself. Each choice of sound and vibration is its own notification
  channel, and only the one in use is kept.
- **Training reminders** (`services/reminders.ts`): one notification for each training day of the
  next 28 days, replaced when the app opens or returns and when the plan, a routine or the reminder
  settings change. The notification plugin restores them after a restart. Their ids start at 1,000,000, so other
  notifications are left alone.
- **History** (`pages/history/HistoryPage.vue`) keeps the view, day and filter in the route's query,
  so going back from a workout restores them (`composables/useParentPage.ts`). The calendar reads the
  six weeks it shows. Weekly plan days come from the plan query, from today on only, because the plan
  keeps no earlier versions; a day whose routine is already logged or planned is left out, and a
  filter hides them all.
- **Nutrition** (`pages/nutrition/`) keeps the day in the route's query like History, and the entry
  page gets its day, kind or preset the same way. Rust returns the entries of a day; `lib/nutrition.ts`
  adds them up, and rounds only the text it shows. Presets are in the `foods` store.
- **Body** (`pages/body/`): the `body` store has every measurement with its two newest values and its
  goal; the page of one measurement reads all its values and reads them again whenever the store
  reloads. `lib/body.ts` turns stored values into text, works out the distance to a goal and builds the
  chart. Only values with the unit `kg` are converted.
- **Weight check-in** (`lib/checkIn.ts`): one place works out which check-in is due and when the next
  ones are, from the last weigh-in or from a fixed day. `services/reminders.ts` sets the next 8
  notifications under ids from 2,000,000, again after every weigh-in. `components/body/CheckInDialog.vue`
  asks when the app opens or returns, but not during a workout, over another dialog, or on a day it was
  put off. It needs no notification permission.
- **Progress and records** (`pages/progress/`, `pages/records/`): Rust returns the sets of an exercise and
  the bests of all of them; `lib/progress.ts` turns sets into one value for each day. Estimated 1RMs are
  worked out there, from sets of 1 to 15 reps, because the formula is a setting. Volume is added up within
  one workout. The graph and its options are kept in the route's query.
- **Statistics** (`pages/statistics/`): Rust returns totals by day; `lib/statistics.ts` groups them into
  days, weeks or months for the charts, because the first weekday is a setting. Food is averaged over the
  days that have any.
- **Goals** (`pages/goals/`): the `goals` store has the exercise goals and the weekly and daily ones; goals
  of measurements stay in the `body` store. `composables/useTargetProgress.ts` compares the weekly and daily
  goals with this week and today, for the Goals page and the overview on Today.
- **Steps** (`stores/steps.ts`, `pages/steps/`): `composables/useStepSession.ts` syncs the counter when the
  app opens or returns, and now and then on pages that show it live. `lib/steps.ts` works out streaks,
  milestones, distance and walking calories.
- **BMI and daily calories** (`lib/energy.ts`, `components/body/EnergyCard.vue`): worked out from the
  profile and the newest weight, never stored.
- **Dashboards** (`pages/dashboard/`): a dashboard is a name and a list of cards, stored as JSON.
  `lib/dashboard.ts` lists the kinds of cards and checks stored ones field by field.
  `composables/useCardContent.ts` loads one card and turns it into a chart, bars or a list, so a card that
  fails does not stop the others.
- **Page widths** are the utilities `page`, `page-columns` (two columns from 768 px) and `chart-bleed` in
  `styles/main.css`.
- **Lists and times**: `components/ui/native-select` and `components/forms/TimeField.vue` open lists inside
  the page with a limited height, because Android shows its own pickers over the whole screen.
- **Swipe for the menu** (`composables/useDrawerSwipe.ts`) starts in the left half, but not in the 32 px at
  the edge that belong to Android's Back gesture, nor on fields, charts or rows that scroll sideways. The page has
  `touch-pan-y`, because the WebView otherwise takes the swipe for scrolling and reports little of it.
- **Charts** (`lib/charts.ts`) have two forms, a line over time and bars, drawn by
  `components/charts/EChart.vue` in the theme's colours. The Progress and Statistics charts can also be
  read as a table.
- **Tools** (`pages/tools/`) are calculators that work without the database, so also in a plain
  browser. `lib/oneRepMax.ts` holds the formulas. `lib/plates.ts` finds the closest loads with the
  fewest plates by looking at every weight that can be made. Typed values are kept in the route's
  query, weights in kilograms (`composables/useQueryNumber.ts`), which is also how one calculator
  opens another. The formula, bar and plates are settings. The pace, BMI, calorie, body fat and macro
  calculators use `lib/{pace,energy,bodyFat,macros}.ts`. `composables/useKnownBody.ts` fills their empty
  fields from the profile, the last measurements and the calorie goal; what is typed only goes to the
  query. The body estimates are hidden when the profile says under 18.
- **Your data** (`services/userData.ts`, `pages/settings/DataSettings.vue`): the frontend asks where a file
  is with the system picker and passes only that location to Rust. Waiting settings are written before
  a backup. After a restore, import or undo, `discardStorage()` stops any later write of old settings and
  the app loads again, so every store and reminder starts from the new data.
- **Units** are converted only for display and input, in `lib/units.ts` and
  `composables/useUnitText.ts`. Bar and plate sizes are never converted; each unit has its own.
- **Errors** not handled where they happen reach `services/errors.ts`, which logs them and shows
  a toast; a page that fails to render is replaced by an error card.

## Rust core

- `lib.rs` registers the plugins and the commands and opens the database in the app data folder
  at startup.
- `database/migrations.rs` applies the numbered SQL files in `src-tauri/migrations/` in a
  transaction and refuses a database from a newer app version. The tables are listed
  below.
- `database/repo.rs` reads and writes settings with parameterized queries and size limits.
- `database/exercises.rs` and `database/routines.rs` hold the library and routines. A routine is
  saved whole in one transaction, which also tidies its supersets: only neighbours, at least two
  exercises, one shared rest.
- `database/plan.rs` works out what falls on each date in one query: nothing before the start date,
  then the weekday's routine, then a skip or swap for that date. The plan page and the reminders
  use the same query.
- `database/workouts.rs` starts, saves, finishes, copies and moves workouts. An exercise already in
  a workout keeps the name and type it was logged with, whatever the frontend sends. Finishing
  removes the sets that are not done. Records compare a workout's best sets with earlier ones. The
  history is read by date range for the calendar and in pages of 30 for the list, where a page
  starts after the last workout shown. Its filter uses an exercise's current category, so a workout
  whose exercise was deleted is found only without a filter.
- `database/nutrition.rs` holds the food presets and the journal. An entry has its own copy of the
  food; the preset it came from is only a link, which is dropped when that preset is deleted, also
  while the entry is being edited.
- `database/body.rs` holds measurement types, values and measurement goals. Body weight is the type with
  the key `weight`. Built-in types can be renamed and hidden but not deleted, and a unit is fixed once a
  value or goal uses it, so stored numbers keep their meaning.
- `database/progress.rs` reads the done sets of finished workouts in order and keeps the bests and the
  workouts that beat all earlier ones. Nothing is stored, so editing, moving or deleting a workout
  corrects the records. Sets of a deleted exercise are left out; statistics still count them.
- `database/statistics.rs` adds up training, food and body weight by day, or one workout with its neighbours.
- `database/goals.rs` holds exercise goals and the weekly and daily targets, and checks that a goal fits
  the exercise type.
- `database/backup.rs`: a backup is a copy made with `VACUUM INTO`. A picked file is copied to the cache
  folder and checked there: SQLite header, version, exactly the tables of that version (so no triggers
  or views), `integrity_check` and `foreign_key_check`. It is then migrated and copied over the open
  database with SQLite's backup API, in one transaction. A workout that was running comes back paused.
  `UndoCopy` keeps the data from before the last restore or import in `before-last-change.db`.
- `database/transfer/`: `Document` (`mod.rs`) is the JSON export, format `fitvora-export` version 1, whose
  records refer to each other by name or place. `csv.rs` turns CSV files into the same document.
  `merge.rs` adds a document in one transaction: a finished workout is known by its start time, other
  records by their content, and what the phone has is never changed. The preview is the same import,
  rolled back. `tests/fixtures/export-v1.json` keeps version 1 files readable.
- `database/steps.rs` keeps steps by hour, and one row for each day that was corrected or estimated.
  `database/profile.rs` and `database/dashboards.rs` hold what their names say.
- `steps.rs` talks to `StepPlugin.kt`. The app reads the hours from the counter's own store into SQLite;
  a sync keeps the larger value of an hour and does not add to it, so doing it twice changes nothing.
- `commands/data.rs` opens picked files through the fs plugin and accepts only `content://` locations on
  Android. Restore, import and undo are refused during a workout.
- `share.rs` passes a text to `SharePlugin.kt`, which opens Android's share sheet.
- Requests the user can correct return `AppError::Rejected` with a message to show as it is.
- Every command is listed in `build.rs` and granted in `capabilities/default.json`.

### Schema

Weights are kilograms, distances metres, durations seconds, days local `YYYY-MM-DD` text and
instants Unix milliseconds.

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

Workouts copy the exercise name and type, and food entries copy the preset, so deleting a routine,
exercise or food does not change history.

## Android

- `gen/android` is the Gradle project from `tauri android init`, committed, with the package
  `dev.vanam.fitvora`. The main manifest turns Android backup off; the release manifest removes
  `INTERNET` and `ACCESS_LOCAL_NETWORK`. `USE_EXACT_ALARM` (`SCHEDULE_EXACT_ALARM` on Android 12)
  lets the rest timer end on time, and `VIBRATE` is for the alert while the app is open.
- **Step counter** (`StepService.kt`): a foreground service of type `health` listens to the phone's step
  sensor, which counts by itself and delivers its readings in batches. `StepLedger.kt` turns readings into
  steps for each hour. Steps missed while nothing listened are counted at the next reading, and the day is marked as estimated; it has unit
  tests in `app/src/test`. `StepStore.kt` is a store of its own, so counting never waits for the app's
  database. `StepStartReceiver.kt` starts it again after a restart or an update.
- Icons are generated by `bun run tauri icon src-tauri/app-icon.json` from `app-icon.svg` and
  `app-icon-foreground.svg`; the adaptive icon adds a monochrome layer for themed icons.
