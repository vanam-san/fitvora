---
title: Architecture
description: The main parts of Fitvora and how they work together.
---

Fitvora is a [Tauri 2](https://tauri.app/) app for Android, Windows and Linux.

| Part | Where | What it does |
|---|---|---|
| Interface | `src/` | Vue 3 and TypeScript, shown in the WebView of the system |
| Core | `src-tauri/src/` | Rust commands that read and write the SQLite database |
| Android code | `src-tauri/gen/android/` | The step counter service, the share sheet and the colours of the status and navigation bars, in Kotlin |
| Scripts | `scripts/` | Checks, builds, versions and releases |
| Website | `website/` | This site |

- **Offline:** the Android release has no internet permission, and the content security policy allows no remote
  address.
- **Data:** SQLite, changed only through numbered migrations and parameterized queries. Weights are stored in
  kilograms and distances in metres, and converted for display.
- **Least privilege:** the interface can call only the commands granted in `src-tauri/capabilities/`.

The repository has the full
[architecture diagram](https://github.com/vanam-san/fitvora/blob/master/doc/architecture.md), the
[technology stack](https://github.com/vanam-san/fitvora/blob/master/doc/tech-stack.md) and the
[project sheet](https://github.com/vanam-san/fitvora/blob/master/PROJECT_SHEET.md) with scope and decisions.
