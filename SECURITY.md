# Security Policy

## Supported versions

Security fixes are made on the `master` branch and shipped in the next release. Only the latest
release receives fixes.

| Version | Supported |
|---|---|
| Latest release / `master` | ✅ |
| Older releases | ❌ |

## Reporting a vulnerability

**Please do not report security vulnerabilities through public issues, discussions or pull
requests.**

Report them privately through GitHub's private vulnerability reporting:

1. Open the repository's **Security** tab.
2. Select **Report a vulnerability**.
3. Describe the issue, the affected version, the operating system and device, the steps to
   reproduce it and the impact you expect.

Direct link: <https://github.com/vanam-san/fitvora/security/advisories/new>

What to expect:

- An acknowledgement within 7 days.
- An assessment and, where the report is confirmed, a fix plan or mitigation.
- Credit in the advisory and changelog, unless you prefer to stay anonymous.

Please give us reasonable time to release a fix before disclosing the issue publicly.

## Security model

- **Tauri capabilities follow least privilege.** Commands and plugins are only callable from
  windows whose capability files in `src-tauri/capabilities/` grant them. Review those files when
  you add commands or plugins.
- **SQLite uses parameterized queries.** Never build SQL from user input by string concatenation.
- **Android keeps the data on the device.** The manifest turns off Android backup and
  device-to-device transfer for the app's data (`allowBackup=false`, data extraction rules that
  exclude everything), and release builds have no `INTERNET` permission. Fitvora has no account,
  sync or telemetry.
- **On Windows and Linux** the database is an ordinary file in your user account's app data folder. It is
  not encrypted, so other programs you run can read it. The packages are not signed: compare the
  download with `SHA256SUMS.txt` in the release.
- **Backups are plain files.** A backup or export you save is not encrypted: anyone who has the
  file can read your training, nutrition and body data. Keep it somewhere private.
- **No secrets belong in the repository.** Signing keys and credentials must come from CI secrets
  or local files that `.gitignore` excludes.
