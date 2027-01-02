# Changelog

All notable changes are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

Fitvora started from [tauri-vue-starter](https://github.com/vanam-san/tauri-vue-starter) v1.1.0
and brings the features of [fittrack](https://github.com/vanam-san/fittrack) to Android; those
projects' histories are in their own changelogs.

## [Unreleased]

## [1.4.0] - 2027-01-02

### Added

- Fitvora for Windows and Linux. Restore the backup from your phone on the computer, or a computer's backup on your phone: it is the same file.
- On a computer, a workout can be copied as text.

### Changed

- Restoring a backup now warns clearly that it replaces everything in the app, before you choose the file and again before it starts.

### Fixed

- The clock, notifications and other icons at the top of the screen are visible again when Fitvora's theme differs from the phone's, and while a dialog or the menu is open.
- The name, value and buttons of a dashboard card line up, also while you edit the dashboard.

## [1.3.0] - 2026-12-28

### Added

- Fibre for foods, days, daily goals, statistics, dashboards and the food files. Food you logged before counts as 0 g.
- Meal presets: save foods you eat together, for example from a day you logged, and add them all to any day at once.
- A food you typed into the journal can be saved as a food preset.

## [1.2.0] - 2026-12-26

### Added

- The calendar in History shows your steps on each day and marks the days that reached your step goal; tap the steps
  of a day to see them by hour.

## [1.1.2] - 2026-12-25

### Fixed

- The popup of a chart stays below the navigation bar, dialogs and the menu, and closes when you tap
  elsewhere or scroll.
- Long names, units and totals wrap or shrink to fit in Goals, Exercises, Body, Statistics, lists and dialogs.
- The buttons for changing a dashboard have their own row, so they stay on the screen next to long titles.
- The goal label in charts can be read in front of bars.

## [1.1.1] - 2026-12-24

### Fixed

- The backup note in Settings names the right settings that are not in a backup.

## [1.1.0] - 2026-12-23

### Added

- Step counter that runs in the background, with a daily goal, streaks, distance, walking calories,
  milestones, and charts by hour, day, week, month and year. It is off until you turn it on.
- Steps in Statistics: total, daily average, best day and distance for any period.
- Pause the step counter for a while or until you resume it, and correct the steps of any day.
- BMI and an estimate of the calories you need each day, from your weight, height, age, sex and
  activity level, with a button to use it as your calorie goal.
- Dashboards you put together yourself from charts, totals, goals and records; you can have several.
- Dashboard as a choice for the start page.
- Swipe right to open the menu, and left to close it.
- Calculators for running pace and race times, BMI, daily calories, body fat from tape measurements,
  and protein, carbs and fat. They fill in what you logged and never change it.

### Changed

- Two columns on tablets, so more fits on the screen.
- Charts use the full width of the screen on phones.
- Lists and times are chosen inside the app and scroll there, instead of in a full-screen Android
  dialog.

## [1.0.0] - 2026-12-23

### Added

- Fitvora for Android phones and tablets, with the dumbbell app icon (also as a themed icon on
  Android 13 and later).
- Settings for start page, motion, deletion prompts, theme, accent colour and corner radius, kept on
  the phone.
- First-run setup for units, theme and rest between sets; it can be skipped.
- Kilograms or pounds and kilometres or miles, changeable at any time in Settings.
- Rest timer that starts after a set and keeps time in the background, with vibration, sound and a
  notification you can turn on or off.
- Exercise library with 170 built-in exercises, search, favourites, your own exercises, and
  categories whose names, colours and order you can change.
- Routines with planned sets, reps and rest, supersets, and a way to duplicate them.
- Weekly plan: a routine or a rest day for each weekday from a start date, with single days you can
  swap or skip.
- Optional reminder on training days.
- Workout logging for weight and reps, reps, distance and time, or time, with notes, supersets, last
  time's sets and a clock you can pause.
- Workout summary with new records; edit, repeat, move, share or delete a workout.
- History as a month calendar or a list of past and planned workouts, with a filter for one category
  or exercise.
- 1RM calculator with five formulas and your estimated best weight for 2 to 15 reps.
- Set calculator: percentages of a weight, rounded to the plates you have.
- Plate calculator for your own bar and plates, in kilograms or pounds.
- Food journal: meals, snacks and drinks for each day, with calories, protein, carbohydrates and fat
  for every entry and the whole day.
- Food presets to log the same food again; changing one leaves past days as they are.
- Body weight, body fat and 13 other measurements, plus your own, with notes, a chart and a goal to go
  up, go down or reach a value.
- Optional weight check-in every few days, as a notification and a question when you open the app.
- A choice of Monday or Sunday as the first day of the week in calendars.
- Progress graphs for every exercise: estimated 1RM, heaviest weight, volume, reps, distance, time, speed
  or pace, with an optional trend line.
- Personal records: your best results, the heaviest weight for 1 to 15 reps, and the newest records.
- Goals for exercises, workouts per week, and calories, protein, carbs and fat for each day.
- Statistics for a workout, week, month, year or your own dates: training, sets by category, food and body
  weight.
- An overview on Today with this week's workouts, today's food and your last weight.
- Backup of everything to one file, and restore, also when you set up a new phone.
- Export of all your data as JSON, and of workouts, food and measurements as CSV for spreadsheets.
- Import of JSON and CSV files, which shows what it adds first and leaves what you have as it is.
- Undo for the last restore or import.
