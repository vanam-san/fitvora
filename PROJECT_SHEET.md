# Fitvora — project sheet

Fitvora is an offline workout, nutrition and body tracker for Android phones and tablets, and for
Windows and Linux computers. It brings the features of [fittrack](https://github.com/vanam-san/fittrack) (a desktop app built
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
| Platforms | Android 7.0 (API 24) and later, phones and tablets; Windows 10 and 11 (x64); Linux (x64) with WebKitGTK 4.1, such as Ubuntu 24.04 or Debian 13 |
| App icon | A white dumbbell on a near-black (`#18181B`) rounded square; adaptive, round and themed |
| Design | Neutral shadcn-vue style; mockups of every screen are kept in a Claude design canvas |

## Decisions

| ID | Decision |
|---|---|
| D1 | **Android first, with a desktop app.** Since 1.4.0 the same app is also built for Windows and Linux (x64), mainly to look at, edit and keep the data of a phone: a backup moves between all of them. Step counting, scheduled reminders, the rest notification and the share menu are only on Android. There is no macOS build, no tray icon and no updater. The Windows installer is not signed with a certificate. The browser preview stays for development. Versions before 1.4.0 were Android only. |
| D2 | **Local only.** No account, sync, telemetry or network calls at runtime. Release builds have no `INTERNET` permission, and the CSP allows no remote origin. |
| D3 | **No Android backup.** `allowBackup=false` and data extraction rules that exclude everything. Data leaves the device only as a backup or export file the user saves, or as the text of a workout the user shares or copies. |
| D4 | **Units.** Weights are stored in kilograms, distances in metres and times in seconds. Kilograms or pounds and kilometres or miles are display settings. Bar and plate sizes are the exception: they are equipment made in one unit, so they are kept for kilograms and for pounds, each in its own unit. |
| D5 | **1RM formula.** Epley by default; Brzycki, Lombardi, O'Conner and Wathan can be chosen in Settings. |
| D6 | **Weight check-in.** Every N days, counted from the last weigh-in by default; "Fixed day" counts from a chosen start date instead. Shown as a notification and as a pop-up when the app opens. |
| D7 | **Alarms.** The rest timer needs exact alarms to end on time in the background, so the app has the exact-alarm permission; training and check-in reminders use the same alarms. Reminders are set again after the phone restarts, a rest alert is not. |
| D8 | **Navigation.** The bottom bar has Today, History, Progress and Body, plus More, which opens the drawer with every other section (Dashboard, Nutrition, Steps, Exercises, Routines, Weekly plan, Goals, Tools, Statistics, Records, Settings). A swipe to the right opens the drawer too; it starts just inside the screen's edge, because the edge itself is Android's Back gesture. From 768 px wide, on tablets, most pages have two columns. |
| D9 | **fittrack is a feature source only.** Fitvora has its own database schema; fittrack data and exports are not supported. |
| D10 | **Backup and exchange files.** A backup is one SQLite file with everything, settings included, and is not encrypted; restoring it replaces all data. The same file works on Android, Windows and Linux. JSON and CSV exports are for other programs and for adding records: an import adds what is missing and never changes what is there. One undo step is kept for both. |
| D11 | **Step counter.** Off until the user turns it on. It uses the phone's own step sensor, needs the "Physical activity" permission and shows a permanent notification while it runs, because Android requires one. It starts again after the phone restarts. Steps, distance and walking calories stay on the phone; the calories are an estimate and are not added to the food journal or the daily calories. It works like [Stepsy](https://github.com/nvllz/stepsy), but none of its code is used: Stepsy is GPL-3.0 and Fitvora is MIT. |
| D12 | **BMI and daily calories.** Calories at rest follow Mifflin-St Jeor, times an activity factor. They are estimates for adults and are hidden for people under 18. The suggestion never goes below the calories at rest, and a goal changes only when the user taps the button for it. |
| D13 | **Website.** The user guide is a static website in `website/` (Astro Starlight), published on GitHub Pages. It is separate from the app and may count visits with Umami; D2 still holds for the app, which has no analytics. |

## Sections

The sections and their delivery phase come from `src/config/navigation.ts`, which drives the
router, the drawer, the bottom bar, breadcrumbs and search. A section whose phase has not been
delivered shows an "In development — Phase N" page.

| Section | What it does | Phase |
|---|---|---|
| Today | Today's planned workout, live logging, rest timer, workout summary; an overview of the week, food and weight (Phase 9) | 4, 9 |
| Dashboard | One or more dashboards the user puts together from cards: charts, totals, goals and records from every section, each with its own period, width and place | 11 |
| History | Month and list views of past and planned workouts, with daily steps in the month view (Phase 11); copy, move, reorder and share | 5, 11 |
| Progress | Graphs (estimated 1RM, heaviest weight, volume, reps, distance, time, pace), records for each rep count, exercise goals | 9 |
| Body | Weight, body fat and custom measurements with goals and charts; weight check-in reminder; BMI and daily calories (Phase 11) | 8, 11 |
| Steps | Background step counter with pause, daily goal, streaks, distance, walking calories, milestones and charts by hour, day, week, month and year; days can be corrected by hand | 11 |
| Exercises | Library with coloured categories, favourites, exercise types and custom exercises | 3 |
| Routines | Saved workouts with planned sets, reps and rest; supersets | 3 |
| Weekly plan | A routine or rest day for each weekday, repeating every week; swap or skip one day; training-day reminder | 3 |
| Nutrition | Daily journal of meals, snacks and drinks with totals, fibre included; food presets, and meal presets that log several foods at once | 7 |
| Goals | Exercise, body, workouts-per-week and daily nutrition goals | 9 |
| Tools | 1RM, set (percentage) and plate calculators; running pace, BMI, calories, body fat and macros (Phase 11), which read what is logged and never change it | 6, 11 |
| Statistics | Totals by workout, week, month, year or custom dates; steps (Phase 11) | 9, 11 |
| Personal records | Best result for each exercise and the newest records | 9 |
| Settings | General, Profile, Units, Rest timer, Appearance, About, and Your data (backup, restore, export and import) | 1–2, 10, 11 |

### Exercise types

Weight and reps; reps only; distance and time; time only. Each type decides which fields a set
has and which graphs and records apply.

### Data

SQLite in the app's data folder, changed only through numbered migrations and parameterized
queries. The schema is Fitvora's own (D9): exercises with categories, types and favourites; routines
with supersets and the weekly plan; workouts; nutrition with food and meal presets; body measurements; goals; the profile; steps by hour; and dashboards. The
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
| 11 | Step counter, BMI and daily calories, dashboards, two columns on tablets, charts over the full width, swipe for the menu, lists and times chosen inside the app, more calculators | Step counter, energy and calculator tests; emulator check at phone and tablet size; the owner's walking test on a phone |
