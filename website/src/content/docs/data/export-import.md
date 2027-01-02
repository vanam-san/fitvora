---
title: Export and import
description: Use your Fitvora data in another program, or add records from a file.
---

Use an export to look at your data in another program, or to add records to an app that already has some.
To move everything to a new phone or a computer, use a [backup](/fitvora/data/backup/).

## Export

Go to **Settings › Your data** and choose a file:

| File | What it has |
|---|---|
| Everything (JSON) | Exercises, routines, weekly plan, workouts, food, food and meal presets, measurements, goals, profile and steps. No settings, no dashboards, and not the workout in progress. |
| Workouts (CSV) | One line for each set you did in a finished workout |
| Food (CSV) | One line for each food you logged, with values for one serving |
| Measurements (CSV) | One line for each value |

## Import

**Import a file** takes any of these, or a [CSV file you wrote yourself](/fitvora/data/csv/). It shows what
it will add and asks first.

An import **adds** what is missing and leaves what you have as it is, so importing a file twice adds nothing
the second time:

- A finished workout that started at the same moment is the same workout, even if you edited it.
- Food is the same when all of its values are. If you change it after an export, importing that file adds the old
  version again. Fibre you filled in later is the exception: a file without fibre still finds that food.
- If you already have a weekly plan or a goal, yours stays.
- If an exercise has the same name but logs something else, it is added as “Name (imported)”.

If something in the file is wrong, nothing is imported and the message says which line or record.
