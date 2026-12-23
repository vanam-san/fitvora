# Fitvora — project sheet

Fitvora is an offline workout, nutrition and body tracker for Android phones and tablets. It
brings the features of [fittrack](https://github.com/vanam-san/fittrack) (a desktop app built
with Wails, Go and Vue) to Android, adds the training-log features people expect from a phone
gym log, and adds a repeating weekly workout plan and a weight check-in reminder.

It is built from [tauri-vue-starter](https://github.com/vanam-san/tauri-vue-starter) (Tauri 2,
Vue 3, shadcn-vue) the same way as [cuneva](https://github.com/vanam-san/cuneva), which is the
reference for the Android setup, the Docker toolchain, CI and releases.

| | |
|---|---|
| Name | Fitvora |
| Android application ID | `dev.vanam.fitvora` (debug builds: `dev.vanam.fitvora.debug`) |
| First version | 1.0.0 |
| Platforms | Android 7.0 (API 24) and later, phones and tablets |
| App icon | A white dumbbell on a near-black (`#18181B`) rounded square; adaptive, round and themed |
| Design | Neutral shadcn-vue style; mockups of every screen are kept in a Claude design canvas |

## Decisions

| ID | Decision |
|---|---|
| D1 | **Android only.** No desktop build; the starter's tray, desktop capability and Windows, macOS and Linux packaging are removed. The browser preview stays for development. |
| D2 | **Local only.** No account, sync, telemetry or network calls at runtime. Release builds have no `INTERNET` permission, and the CSP allows no remote origin. |
| D3 | **No Android backup.** `allowBackup=false` and data extraction rules that exclude everything. Data leaves the phone only as a backup or export file the user saves, or as the text of a workout the user shares. |
| D4 | **Units.** Weights are stored in kilograms, distances in metres and times in seconds. Kilograms or pounds and kilometres or miles are display settings. Bar and plate sizes are the exception: they are equipment made in one unit, so they are kept for kilograms and for pounds, each in its own unit. |
| D5 | **1RM formula.** Epley by default; Brzycki, Lombardi, O'Conner and Wathan can be chosen in Settings. |
| D6 | **Weight check-in.** Every N days, counted from the last weigh-in by default; "Fixed day" counts from a chosen start date instead. Shown as a notification and as a pop-up when the app opens. |
| D7 | **Alarms.** The rest timer needs exact alarms to end on time in the background, so the app has the exact-alarm permission; training and check-in reminders use the same alarms. Reminders are set again after the phone restarts, a rest alert is not. |
| D8 | **Navigation.** The bottom bar has Today, History, Progress and Body, plus More, which opens the drawer with every other section (Nutrition, Exercises, Routines, Weekly plan, Goals, Tools, Statistics, Records, Settings). |
| D9 | **fittrack is a feature source only.** Fitvora has its own database schema; fittrack data and exports are not supported. |
| D10 | **Backup and exchange files.** A backup is one SQLite file with everything, settings included, and is not encrypted; restoring it replaces all data. JSON and CSV exports are for other programs and for adding records: an import adds what is missing and never changes what is there. One undo step is kept for both. |

## Sections

The sections and their delivery phase come from `src/config/navigation.ts`, which drives the
router, the drawer, the bottom bar, breadcrumbs and search. A section whose phase has not been
delivered shows an "In development — Phase N" page.

| Section | What it does | Phase |
|---|---|---|
| Today | Today's planned workout, live logging, rest timer, workout summary; an overview of the week, food and weight (Phase 9) | 4, 9 |
| History | Month and list views of past and planned workouts; copy, move, reorder and share | 5 |
| Progress | Graphs (estimated 1RM, heaviest weight, volume, reps, distance, time, pace), records for each rep count, exercise goals | 9 |
| Body | Weight, body fat and custom measurements with goals and charts; weight check-in reminder | 8 |
| Exercises | Library with coloured categories, favourites, exercise types and custom exercises | 3 |
| Routines | Saved workouts with planned sets, reps and rest; supersets | 3 |
| Weekly plan | A routine or rest day for each weekday, repeating every week; swap or skip one day; training-day reminder | 3 |
| Nutrition | Daily journal of meals, snacks and drinks with totals and food presets | 7 |
| Goals | Exercise, body, workouts-per-week and daily nutrition goals | 9 |
| Tools | 1RM, set (percentage) and plate calculators | 6 |
| Statistics | Totals by workout, week, month, year or custom dates | 9 |
| Personal records | Best result for each exercise and the newest records | 9 |
| Settings | General, Units, Rest timer, Appearance, About, and Your data (backup, restore, export and import) | 1–2, 10 |

### Exercise types

Weight and reps; reps only; distance and time; time only. Each type decides which fields a set
has and which graphs and records apply.

### Data

SQLite in the app's data folder, changed only through numbered migrations and parameterized
queries. The schema is Fitvora's own (D9): exercises with categories, types and favourites; routines
with supersets and the weekly plan; workouts; nutrition; body measurements; and goals. The
built-in exercise list comes from fittrack. Unit, theme, rest timer and
calculator choices are settings, not tables.

## Delivery phases

Each phase ends with `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`,
`cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test`, all in Docker,
and stops for the owner's review.

| Phase | Work | Gate |
|---|---|---|
| 1 | Scaffold from the starter; rename to Fitvora; Android only; Android project, manifests without network access in release, backup off; Docker toolchain; dumbbell icon | Checks pass; a debug APK builds |
| 2 | Data layer (Fitvora's own schema and migrations), settings for units, theme and rest timer, first-run setup | Migrations tested; settings persist |
| 3 | Exercises, routines, supersets, weekly plan with swap, skip and training-day reminder | CRUD and plan tests |
| 4 | Workout logging for every exercise type, sets done, notes, supersets, copy, move, reorder and share, timing, rest timer with vibration, sound and notification, workout summary | Logging tests; timer survives the app going to the background |
| 5 | Calendar and history | History tests |
| 6 | Tools: 1RM, set and plate calculators | Calculator tests |
| 7 | Nutrition | Nutrition tests |
| 8 | Body tracking and the weight check-in reminder (notification and pop-up) | Body and reminder tests |
| 9 | Progress graphs, rep records, statistics by period, goals, fittrack's analytics and dashboard | Analytics tests |
| 10 | CSV and JSON export and import, SQLite backup and restore with the Android file picker, emulator check script, CI, README, user guide, CHANGELOG and `doc/` | Import and export round trips; emulator check on Android |
