---
title: Troubleshooting
description: Fixes for missing reminders, missing steps, failed imports and updates.
---

## No reminders or rest alerts

Allow notifications for Fitvora in Android's settings. Some phones also stop apps in the background to save
power; make an exception for Fitvora.

## Steps are missing

The phone may have stopped Fitvora to save power. See
[“Counting was interrupted”](/fitvora/health/steps/#counting-was-interrupted).

## An import from a spreadsheet fails

The spreadsheet may have changed the dates or saved in another encoding. Save it as “CSV UTF-8” with dates
like `2027-01-31`. The [CSV file format](/fitvora/data/csv/) lists the columns.

## An update does not install

The new file must come from the same source as the old one. [Make a backup](/fitvora/data/backup/) before you
uninstall anything.

## Report a problem

Open a [bug report](https://github.com/vanam-san/fitvora/issues/new?template=bug_report.yml) with your
Android version and device, and the app version from **Settings › About**. Report security problems
[privately](https://github.com/vanam-san/fitvora/security/advisories/new).
