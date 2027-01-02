---
title: Troubleshooting
description: Fixes for missing reminders, missing steps, failed imports and updates.
---

## No reminders or rest alerts

On a computer there are none. On Android, allow notifications for Fitvora in the system settings. Some phones also stop apps in the background to save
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

## A backup cannot be restored

If the message says the backup is from a newer version, [update the app](/fitvora/start/install/#update-the-app) first.

## Windows warns about the installer

It is not signed. See [Install Fitvora](/fitvora/start/install/#windows).

## Report a problem

Open a [bug report](https://github.com/vanam-san/fitvora/issues/new?template=bug_report.yml) with your
device and its Android, Windows or Linux version, and the app version from **Settings › About**. Report security problems
[privately](https://github.com/vanam-san/fitvora/security/advisories/new).
