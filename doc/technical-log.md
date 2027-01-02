# Technical log

One entry per commit: what changed, with the paths grouped by folder and their status (`A` added, `M` modified, `R` renamed, `D` deleted).
Generated from `git log` and `git show --name-status`; `git show --stat <commit>` lists every file.

**History boundary:** the repository was created with `git init`; its first commit is `efae1a5`. It starts from
[tauri-vue-starter](https://github.com/vanam-san/tauri-vue-starter) at `3fed3e7` (v1.1.0), with the Docker toolchain,
scripts, workflows, storage services and manifests of [cuneva](https://github.com/vanam-san/cuneva), and takes its features
from [fittrack](https://github.com/vanam-san/fittrack) at `b8136b8`, the source of `0003_exercise_catalog.sql`.

Entries keep the paths of their time: user guide and screenshots were in `docs/`.

## Uncommitted — chore(release): v1.4.0

Its commit ID is assigned after this snapshot; reconcile this entry on the next refresh.

- `M` `VERSION` and its mirrors, `CHANGELOG.md`, with `bun run version:auto`; `README.md`, `doc/{releases,technical-log}.md`.

## 04cfb91 — feat: Windows and Linux apps

Reason: open a phone's backup on a computer
and take it back (PROJECT_SHEET D1).

- `A` `.github/workflows/desktop-build.yml`; `M` `.github/workflows/{ci,release,rust-checks}.yml`: a release has the Windows installer,
  `.deb`, `.rpm` and AppImage next to the APK, and publishes nothing when one of them fails.
- `M` `src-tauri/{Cargo.toml,Cargo.lock,tauri.conf.json}`, `A` `src-tauri/icons/icon.ico`: the packages, and
  `tauri-plugin-single-instance`.
- `M` `src-tauri/src/commands/data.rs`: on a computer a backup or export never opens the app's own data folder, also through links,
  opens only what the file picker returned, and replaces a file only once the new one is complete.
  `M` `src-tauri/src/database/backup.rs`: closes the undo file before it is removed, which Windows needs. `A`
  `src-tauri/tests/fixtures/android-backup.db`: a backup from the Android app that the tests restore on Linux and Windows.
- `A` `src/services/closing.ts`, `src-tauri/capabilities/desktop.json`: saves waiting changes before the window closes. `M`
  `src/stores/workout.ts`: the rest sound also plays while the window is minimised.
- `M` `src/pages/history/WorkoutPage.vue` (copy as text), `src/components/{body,steps}`, `src/pages/{settings,setup,steps}`: hides or
  explains what only Android can do. `A` `src/__tests__/{desktop,release-files,rest-desktop}.test.ts`.
- `M` `scripts/{collect-bundles,build-android}.ts`, `scripts/lib/{bundle-names,release-manifest,release-notes}.ts`, `package.json` (`build:desktop`): desktop file names.
- `A` `website/src/content/docs/start/computer.md`; `M` the website's pages, project documents and issue templates.

## 20fb55a — fix: status bar icons, dashboard cards and the restore warning

- `A` `src-tauri/src/system_bars.rs`, `src-tauri/gen/android/app/src/main/java/dev/vanam/fitvora/SystemBarsPlugin.kt`; `M`
  `src-tauri/{build.rs,src/lib.rs,src/commands/app.rs,capabilities/mobile.json}`, `src/stores/appearance.ts`, `src/services/db.ts`:
  the icons of Android's bars follow the theme of the app. `enableEdgeToEdge` colours them once, for the theme of the phone, so
  with the other theme only the coloured battery could be seen. They turn light while an overlay darkens the screen;
  `src/components/layout/MobileDrawer.vue` darkens its own top and bottom edges to match.
- `M` `src/components/dashboard/DashboardCard.vue`, `src/pages/dashboard/DashboardPage.vue`: name, value and buttons line up.
- `M` `src/services/userData.ts`, `src/components/shared/ConfirmDialog.vue`, `src/pages/settings/DataSettings.vue`: a restore warns
  that it replaces everything.
- `M` `scripts/emulator-check.ts` (checks all three), tests, `README.md`; `A` `website/src/content/docs/start/features.md`; `M` the
  website's pages and screenshots.

## a8dfcaf — fix(history): keep the day as the text of a calendar button

- `M` `src/components/workout/WorkoutCalendar.vue`, `src/__tests__/history.test.ts`: the short step count is drawn with CSS, because
  axe read the day and the count as one word that the label does not have (`label-content-name-mismatch`).

## dd85d58 — chore(release): v1.3.0

- `M` `VERSION` and its mirrors, `CHANGELOG.md`, with `bun run version:auto`; `README.md`, `doc/{releases,technical-log}.md`.

## 9ae858a — ci(release): publish the release when its PR merges

- `M` `.github/workflows/{release,release-tag}.yml`: merging the release PR publishes the GitHub release instead of a draft, as
  the owner asked.
- `A` `.github/workflows/rust-checks.yml`, with the Rust checks from `ci.yml` (`M`); `release.yml` needs them too, because
  nothing else stopped a release whose Rust tests fail.
- `M` `AGENTS.md`, `CONTRIBUTING.md`, `doc/{architecture,development,tech-stack,technical-log}.md`,
  `website/src/content/docs/development/releases.md`.

## cdc58ba — feat(nutrition): add fibre and meal presets

- `A` `src-tauri/migrations/0012_fibre_and_meals.sql`; `M` `src-tauri/src/{database,commands}/nutrition.rs`,
  `src-tauri/src/database/{goals,statistics,migrations}.rs`, `src-tauri/src/models/mod.rs`, `src-tauri/{build.rs,src/lib.rs}`,
  `src-tauri/capabilities/default.json`; `A` `src-tauri/permissions/autogenerated/meal_*.toml`.
- `M` `src-tauri/src/database/transfer/*`: fibre and `meals` in the export. The format stays version 1, because older files
  still import and older apps ignore what they do not know. A food without fibre in a file also matches the one that
  got its fibre on the phone later, so importing an older file again does not add it twice.
- `A` `src/stores/meals.ts`, `src/pages/nutrition/{MealPresetsPage,PresetsPage}.vue`,
  `src/components/nutrition/{MealDialog,MealFromDayDialog,MealPicker}.vue`; `M` the other nutrition, goal and dashboard files,
  tests and docs; `scripts/emulator-check.ts` also checks meal presets.

## 5173831 — chore(release): v1.2.0

- `M` `VERSION` and its mirrors, `CHANGELOG.md`, with `bun run version:auto`; `README.md`, `doc/{releases,technical-log}.md`.

## 1035f6c — feat(history): show daily steps in the calendar

- `M` `src/components/workout/WorkoutCalendar.vue`, `src/pages/history/HistoryPage.vue`: steps on each day, bold when they
  reached the goal, and a row with the steps of the chosen day.
- `M` `src/pages/steps/StepsPage.vue`: `?day=` opens one day.
- `M` `src/__tests__/{history,dashboard}.test.ts`, `website/src/content/docs/{training/history,health/steps}.md`,
  `CHANGELOG.md`, `PROJECT_SHEET.md`, `doc/{architecture,technical-log}.md`.

## ce1ae4c — chore(release): v1.1.2

- `M` `VERSION` and its mirrors, `CHANGELOG.md`, with `bun run version:auto`; `README.md`, `doc/{releases,technical-log}.md`.

## 196a9c6 — ci: stop hanging package downloads and check the current APK

- `M` `.github/workflows/ci.yml`: the download of the Linux packages has a time limit and is tried three times.
- `A` `scripts/lib/debug-apk.ts`, `src/__tests__/debug-apk.test.ts`; `M` `scripts/emulator-check.ts`, `doc/development.md`: the
  emulator check installs the debug APK of this `VERSION`, not the first one in `dist-artifacts/`.
- `M` `doc/technical-log.md`.

## 5ae5b31 — fix(ui): keep chart popups and long names in their place

- `M` `src/components/charts/EChart.vue`: the chart is isolated, so its popup stays below the navigation bar and dialogs; a tap
  elsewhere and scrolling, also a swipe on the chart, close it. `A` `src/__tests__/chart-popup.test.ts`.
- `M` `src/lib/charts.ts`: the goal label has a background; `M` `src/__tests__/{body,insights}.test.ts`.
- `M` `src/styles/main.css` (long words break), `src/components/ui/{alert-dialog,dialog,select}/*`,
  `src/components/{body/MeasureField,dashboard/DashboardCard,goals/GoalProgress,shared/StatCard}.vue`,
  `src/pages/{body/BodyPage,body/MeasurementPage,dashboard/DashboardPage}.vue`: long names, units and totals fit.
- `M` `CHANGELOG.md`, `doc/technical-log.md`.

## eed1fee — chore(release): v1.1.1

- `M` `VERSION` and its mirrors, `CHANGELOG.md`, with `bun run version:auto`; `README.md`, `doc/{releases,technical-log}.md`.

## d3e3e0d — fix(settings): name the right settings in the backup note

- `M` `src/pages/settings/DataSettings.vue`, `CHANGELOG.md`: the note named a text size setting, which never existed; it is the
  corner radius that is not in a backup.
- `M` `website/src/assets/screenshots/phone-your-data.png` (taken again), `doc/technical-log.md`.

## 881d45f — docs: add a documentation website and merge docs into doc

- `A` `website/**`: an Astro Starlight site with its own `bun.lock`, the user guide split into pages, new app screenshots and
  optional Umami analytics.
- `A` `.github/workflows/website.yml`: builds pull requests, deploys `master` to GitHub Pages.
- `M` `compose.yaml`, `scripts/docker.ps1` (`-Website`); `eslint.config.js`, `vite.config.ts`, `src/styles/main.css`,
  `.gitignore` (the app's tools skip `website/`).
- `R` `docs/screenshots/*` → `website/src/assets/screenshots/*`; `D` `docs/user-guide.md`; `M` `doc/*` (shortened).
- `M` `AGENTS.md`, `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md` (update the website with every visible change),
  `PROJECT_SHEET.md` (D13), `README.md`, `SUPPORT.md`.

## 093338b — chore(release): v1.1.0

- `M` `VERSION` and its mirrors, `CHANGELOG.md`, with `bun run version:auto`; `README.md`, `doc/{releases,technical-log}.md`.

## 8309e16 — feat: add step counter, dashboards, calorie estimates and calculators

Phase 11. Also two columns on tablets, swipe for the menu, and lists and times inside the app.

- `A` `src-tauri/migrations/{0009_profile,0010_steps,0011_dashboards}.sql`,
  `src-tauri/src/{steps.rs,database/{profile,steps,dashboards}.rs,commands/{profile,steps}.rs}`; `M` `src-tauri/src/**`,
  `build.rs`, `capabilities/default.json` (profile and steps also in the JSON export).
- `A` `Step{Ledger,Store,Service,StartReceiver,Plugin}.kt` and `StepLedgerTest.kt`; `M` `AndroidManifest.xml`, `proguard-rules.pro`.
- `A` `src/{pages,components}/{steps,dashboard}/**`, `src/pages/tools/{Pace,Bmi,Calorie,BodyFat,Macro}Calculator.vue`, their
  `src/{lib,stores,types,composables}` and tests; `M` `src/pages/**`, `src/components/ui/*`, `src/layouts/MobileLayout.vue`.
- `A` `scripts/check.ts` (`bun run check`); `M` `scripts/emulator-check.ts` (`touch`, `--routes`), `scripts/{collect-bundles,build-android}.ts`.
- `M` `PROJECT_SHEET.md` (D8, D11, D12), `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `AGENTS.md`, `docs/user-guide.md`, `doc/*`.

## b3c7271 — chore(release): v1.0.0

- `M` `CHANGELOG.md`, with `bun run version:changelog`; `.github/workflows/{ci,android-build}.yml` (the emulator check now runs
  only locally); `scripts/{emulator-check,lib/android-devtools}.ts` (waits until apps can be installed); docs.

## 7b53fb0 — feat: add backup, restore, export and import

Phase 10. No migration.

- `A` `src-tauri/src/database/{backup.rs,transfer/*}`, `src-tauri/src/commands/data.rs`, `src-tauri/tests/fixtures/export-v1.json`; `M`
  `src-tauri/src/database/*`, `src-tauri/Cargo.toml` (`csv`, the `backup` feature of rusqlite).
- `A` `src/pages/settings/DataSettings.vue`, `src/services/userData.ts`, `src/lib/dataSummary.ts`; `M` `src/services/storage.ts`,
  `src/App.vue`, `src/pages/setup/FirstRunSetup.vue` (restore on a new phone), three pages (button names).
- `A` `scripts/emulator-check.ts`, `scripts/lib/{android-devtools,check-routes}.ts`, `scripts/a11y-allowlist.json`; `M`
  `.github/workflows/*` (a release has no network permission).
- `A` `docs/user-guide.md`, `docs/screenshots/*`; `M` `PROJECT_SHEET.md` (D10) and the other docs.

## 692511d — feat: add progress graphs, records, statistics and goals

Phase 9. Uses the tables of `0008_goals.sql`.

- `A` `src-tauri/src/database/{progress,statistics,goals}.rs`, `src-tauri/src/commands/insights.rs`.
- `A` `src/pages/{progress,goals,statistics,records}/**`, `src/components/goals/*`, `src/components/today/OverviewCards.vue`,
  `src/lib/{charts,progress,statistics}.ts`, `src/stores/goals.ts`, tests; `M` `src/pages/today/TodayPage.vue`,
  `src/pages/history/WorkoutPage.vue`, `src/lib/body.ts`; docs.

## 685e2b3 — feat: add body measurements and the weight check-in

Phase 8. Uses the tables of `0007_body.sql` and `0008_goals.sql`.

- `A` `src-tauri/src/{database,commands}/body.rs`, `src/pages/body/*`, `src/components/body/*`, `src/lib/{body,checkIn}.ts`,
  `src/stores/body.ts`, tests; `M` `src/services/reminders.ts`, `src/App.vue`, `src/config/settings.ts`; docs.

## 0e791e2 — feat: add the food journal and food presets

Phase 7. Uses the tables of `0006_nutrition.sql`.

- `A` `src-tauri/src/{database,commands}/nutrition.rs`, `src/pages/nutrition/*`, `src/components/nutrition/*`,
  `src/lib/nutrition.ts`, `src/stores/foods.ts`, tests; docs.

## 611d631 — feat: add the 1RM, set and plate calculators

Phase 6.

- `A` `src/lib/{oneRepMax,plates}.ts`, `src/pages/tools/*`, `src/components/tools/LoadCard.vue`,
  `src/composables/{useBarbell,useQueryNumber,useUnitText}.ts`, tests; `M` `src/config/settings.ts` (formula, bar and plates),
  `src/components/workout/SetRow.vue`; `PROJECT_SHEET.md` (D4, D5) and the other docs.

## 03b1237 — feat: add the workout history calendar, list and filter

Phase 5. Also the first day of the week as a setting.

- `M` `src-tauri/src/database/workouts.rs` (history by date range and by page).
- `A` `src/pages/history/HistoryPage.vue`, `src/components/workout/{WorkoutCalendar,HistoryFilterDialog}.vue`, `src/lib/history.ts`,
  `src/composables/useParentPage.ts`, tests; `M` `src/router/*`, `src/pages/settings/GeneralSettings.vue`; docs.

## 8c503e8 — feat: add workout logging, the rest timer and workout sharing

Phase 4.

- `A` `src-tauri/src/{commands,database}/workouts.rs`, `src-tauri/src/share.rs`, `SharePlugin.kt`, `res/raw/*`; `M`
  `AndroidManifest.xml` (exact alarms, vibration), `src-tauri/capabilities/{default,mobile}.json`.
- `A` `src/stores/workout.ts`, `src/services/restAlert.ts`, `src/composables/use{WorkoutEditor,WorkoutSession,Clock}.ts`,
  `src/pages/today/TodayPage.vue`, `src/pages/history/WorkoutPage.vue`, `src/components/workout/*`, tests; `PROJECT_SHEET.md` (D3,
  D7) and the other docs.

## f301fe6 — feat: add exercises, routines, the weekly plan and training reminders

Phase 3.

- `A` `src-tauri/src/{commands,database}/{exercises,routines,plan}.rs`; `M` `src-tauri/src/error.rs` (`Rejected`).
- `A` `src/pages/{exercises,routines,plan}/*`, `src/components/training/*`, `src/stores/{exercises,routines,plan}.ts`,
  `src/services/reminders.ts`, tests; `M` `src/router/*`, `src/config/settings.ts`, `src/App.vue`; docs.

## b47eb72 — fix(ui): make the confirm button confirm

- `M` `src/components/shared/ConfirmDialog.vue`, `A` `src/__tests__/confirm.test.ts`: the button always answered "cancel".

## dcdf577 — fix(ui): show each page title once on phones

- `M` `src/components/layout/MobileTopBar.vue`, `src/components/shared/PageHeader.vue`, `src/pages/settings/UnitSettings.vue`; `A`
  `src/__tests__/mobile-titles.test.ts`: the top bar shows the title, so the page does not repeat it.

## be3630b — feat: add the data layer, unit and rest timer settings, and first-run setup

Phase 2.

- `A` `src-tauri/migrations/0002_exercises.sql` to `0008_goals.sql`: Fitvora's own schema and the built-in exercises; `M`
  `src-tauri/src/database/migrations.rs`.
- `A` `src/pages/settings/{UnitSettings,RestTimerSettings}.vue`, `src/pages/setup/FirstRunSetup.vue`, `src/stores/setup.ts`,
  `src/lib/units.ts`, `src/components/forms/*`, tests; `PROJECT_SHEET.md` (D9) and the other docs.

## aabfef6 — ci: use master as the default branch

- `M` `.github/workflows/{ci,release-tag}.yml`, `.github/ISSUE_TEMPLATE/config.yml`, `SECURITY.md`,
  `doc/{development,technical-log}.md`: renamed from `main`.

## efae1a5 — feat: scaffold Fitvora as an Android-only Tauri app

Phase 1. 512 paths, all `A`.

- `src-tauri/**`: crate `fitvora`, app ID `dev.vanam.fitvora`, `0001_init.sql`, and the Android project with backup off and no
  network permission in a release. The starter's tray, system commands, demo data and desktop capability were left out.
- `src/**`: navigation, router, layouts, settings pages and storage services, without the starter's showcase pages.
- `compose.yaml`, `docker/*`, `scripts/**`, `.github/**`: toolchain, checks, CI and releases.
- `README.md`, `PROJECT_SHEET.md` (D1–D9), `AGENTS.md`, `CONTRIBUTING.md` and the other project documents.
