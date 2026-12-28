---
title: CSV file format
description: The columns Fitvora reads when you import your own CSV file.
---

The first line has the column names. Commas, semicolons and tabs work. Save the file as UTF-8.

Weights are in **kilograms**, distances in **metres**, times in **seconds**, and dates look like
`2027-01-31`, whatever units you use in the app.

## Workouts

- **Needed:** `date`, `workout`, `exercise`
- **Optional:** `started_at`, `workout_seconds`, `workout_notes`, `exercise_type`, `category`, `superset`,
  `rest_seconds`, `exercise_notes`, `set`, `weight_kg`, `reps`, `distance_m`, `time_seconds`, `set_notes`

Lines of one workout must follow each other. `exercise_type` is `weight_reps`, `reps`, `distance_time` or
`time`; without it Fitvora uses the type it knows, or works it out from the columns you filled in.

```csv
date,workout,exercise,set,weight_kg,reps
2027-01-04,Morning,Barbell Squat,1,100,5
2027-01-04,Morning,Barbell Squat,2,102.5,5
```

## Food

- **Needed:** `date`, `kind` (meal, snack or drink), `food`
- **Optional:** `serving`, `servings`, `calories`, `protein`, `carbohydrates`, `fat`, `fibre`

## Measurements

- **Needed:** `date`, `measurement`, `value`, `unit`
- **Optional:** `notes`

## Apostrophes in exported files

An export adds an apostrophe before a text that starts with `=`, `+`, `-` or `@`, so that a spreadsheet does
not run it as a formula. An import removes it again.
