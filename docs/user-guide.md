# Fitvora user guide

Fitvora is a workout, food and body tracker for Android phones and tablets. Everything stays on
your phone: there is no account and the app does not use the internet. That also means nobody
else has a copy of your data, so [make a backup](#backups) from time to time.

<p>
  <img src="screenshots/phone-today.png" width="240" alt="The Today page with an overview of the week">
  <img src="screenshots/phone-progress.png" width="240" alt="The progress graph of an exercise">
  <img src="screenshots/phone-history.png" width="240" alt="The history calendar">
</p>

## First start

Choose your units, a theme and how long you usually rest. You can skip this and change it later in
**Settings**. If you have a backup from another phone, tap **Restore a backup** on the first screen.

The bar at the bottom has Today, History, Progress and Body. **More** opens everything else; so does a
swipe to the right that starts a little inside the left edge of the screen. (From the very edge, Android
goes back instead.)

## Training

- **Log a workout:** on **Today**, start an empty workout or a routine. Enter the sets and tick each
  one when it is done. Your sets from last time are shown next to it. You can pause the clock.
- **Rest timer:** it starts when you tick a set, and tells you when the rest is over, also while you
  use another app. Sound, vibration and notification are in **Settings › Rest timer**.
- **Exercises:** 170 are built in. Add your own, mark favourites, and change the categories.
- **Routines:** saved workouts with planned sets, reps and rest. Link neighbours as a superset.
- **Weekly plan:** choose a routine or a rest day for each weekday. It repeats every week. You can
  swap or skip a single day, and get a reminder on training days.
- **History:** a calendar and a list of your workouts. Open one to edit, repeat, move or share it.

## Food and body

- **Nutrition:** log meals, snacks and drinks for each day. Save foods you eat often as presets.
- **Body:** log your weight, body fat and other measurements, and set a goal for each.
- **Weight check-in:** Fitvora can ask for your weight every few days. Turn it on in **Body**.

- **BMI and daily calories:** enter your height, sex, date of birth and activity level in
  **Settings › Profile**. **Body** then shows your BMI and about how many calories you need to keep, lose
  or gain weight. Tap **Use as my calorie goal** to take it over; your goal never changes by itself.
  These are estimates for adults and no medical advice. They are not shown for people under 18.

## Steps

Open **Steps** from the menu and turn on **Count my steps**. Android asks for the “Physical activity”
permission. While it counts, a notification stays visible: Android requires that.

- It goes on when the app is closed, and starts again after the phone restarts.
- **Pause** it for a while, or until you resume it. Steps you take meanwhile are not counted.
- Set a daily goal under **Goals**. You get a notification when you reach it, and see how many days in a
  row you did.
- Distance and calories are estimated from your height and weight. The calories are not added to your
  daily calories.
- **Statistics** adds up your steps for any week, month, year or range of dates.
- **Correct a day** if a number is wrong, or to enter steps by hand on a phone without a step sensor.
- **“Counting was interrupted”** means that the phone stopped Fitvora to save power. The steps are caught
  up when they can be, and the day is marked as estimated. Tap **Battery settings** there and allow
  Fitvora to run without restrictions.

## Dashboards

**Dashboard** in the menu shows the cards you choose. **Add a card** lists everything there is; you can
add the same one twice, for example for two exercises. **Edit** lets you move, change and remove cards,
and the menu next to it adds, renames and deletes whole dashboards. To see it first, choose it under
**Settings › General › Start page**.

## Progress

- **Progress** has a graph for each exercise, **Records** your bests for each number of reps, and
  **Statistics** your totals for a week, month, year or dates you choose.
- **Goals:** for exercises, workouts per week and daily nutrition.
- **Tools:** calculators for your one-rep max, percentages of a weight, the plates to put on the bar,
  running pace and race times, BMI, daily calories, body fat, and protein, carbs and fat. They start
  with your profile, last measurements and calorie goal. You can type other numbers to try something:
  nothing you type there is saved. The body estimates are for adults and are not medical advice.

## Backups

If the phone is lost, or Fitvora is uninstalled, your data is gone unless you have a backup
somewhere else. Android's own backup does not include it, on purpose.

**Make one:** go to **Settings › Your data**, tap **Back up** and choose where to save the file.
Then keep a copy off the phone, for example on a computer.

- The file has everything, settings included. Only theme, accent colour and text size are left out.
- **It is not encrypted.** Anyone who has the file can read it.

**Restore one:** tap **Restore a backup** and choose the file, or do it on the first screen of a new
installation. Fitvora checks the file and shows what is in it before it changes anything.

- Restoring **replaces** everything in the app.
- A backup from an older version works. One from a newer version needs an app update first.
- Finish or delete a workout in progress first.

**Changed your mind?** **Undo** on the same page goes back to how the app was just before the last
restore or import. Only one step is kept, and anything you logged since then is lost.

## Export and import

Use an export to look at your data in another program, or to add records to a phone that already
has some. Use a backup to move everything to a new phone.

| File | What it has |
|---|---|
| Everything (JSON) | Exercises, routines, weekly plan, workouts, food, measurements, goals, profile and steps. No settings, no dashboards, and not the workout in progress. |
| Workouts (CSV) | One line for each set you did in a finished workout |
| Food (CSV) | One line for each food you logged, with values for one serving |
| Measurements (CSV) | One line for each value |

**Import a file** takes any of these. It shows what it will add and asks first. It **adds** what is
missing and leaves what you have as it is, so importing a file twice adds nothing the second time:

- A finished workout that started at the same moment is the same workout, even if you edited it.
- If you already have a weekly plan or a goal, yours stays.
- If an exercise has the same name but logs something else, it is added as “Name (imported)”.

If something in the file is wrong, nothing is imported and the message says which line or record.

### Writing your own CSV file

The first line has the column names. Commas, semicolons and tabs work. Save the file as UTF-8.
Weights are in **kilograms**, distances in **metres**, times in **seconds**, and dates look like
`2027-01-31`, whatever units you use in the app.

| File | Needed columns | Optional columns |
|---|---|---|
| Workouts | `date`, `workout`, `exercise` | `started_at`, `workout_seconds`, `workout_notes`, `exercise_type`, `category`, `superset`, `rest_seconds`, `exercise_notes`, `set`, `weight_kg`, `reps`, `distance_m`, `time_seconds`, `set_notes` |
| Food | `date`, `kind` (meal, snack or drink), `food` | `serving`, `servings`, `calories`, `protein`, `carbohydrates`, `fat` |
| Measurements | `date`, `measurement`, `value`, `unit` | `notes` |

Lines of one workout must follow each other. `exercise_type` is `weight_reps`, `reps`,
`distance_time` or `time`; without it Fitvora uses the type it knows, or works it out from the
columns you filled in.

```csv
date,workout,exercise,set,weight_kg,reps
2027-01-04,Morning,Barbell Squat,1,100,5
2027-01-04,Morning,Barbell Squat,2,102.5,5
```

An apostrophe before a text that starts with `=`, `+`, `-` or `@` is added on export, so that a
spreadsheet does not run it as a formula. An import removes it again.

## When something is wrong

- **No reminders or rest alerts:** allow notifications for Fitvora in Android's settings. Some
  phones also stop apps in the background to save power; make an exception for Fitvora.
- **Steps are missing:** see “Counting was interrupted” under [Steps](#steps).
- **An import from a spreadsheet fails:** the spreadsheet may have changed the dates or saved in
  another encoding. Save it as “CSV UTF-8” with dates like `2027-01-31`.
- **An update does not install:** the new file must come from the same source as the old one. Make a
  backup before you uninstall anything.

To report a problem, see [SUPPORT.md](../SUPPORT.md). **Settings › About** has the version.
