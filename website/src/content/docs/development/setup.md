---
title: Development setup
description: Run, check and build Fitvora with Docker and Bun.
---

Everything runs in Docker, so you need no toolchain on your computer. Bun is the only JavaScript runtime and
package manager.

```powershell
./scripts/docker.ps1 -Build                  # build the toolchain image
./scripts/docker.ps1 bun install
./scripts/docker.ps1 -Ports bun run dev      # browser preview at http://localhost:1420
./scripts/docker.ps1 bun run check           # lint, types, tests, build and Rust checks
```

The browser preview shows the interface. Your data lives in SQLite, which needs the real app.

## Build the Android app

```powershell
./scripts/docker.ps1 -Android -Build                       # build the Android toolchain image
./scripts/docker.ps1 -Android bun run build:android:debug  # debug APK for the emulator
./scripts/docker.ps1 -Android bun run build:android        # release APK and AAB
```

## Build the Linux app

```powershell
./scripts/docker.ps1 bun run build:desktop --bundles deb,rpm
```

The Windows installer is built by GitHub Actions for every pull request.

The [development guide](https://github.com/vanam-san/fitvora/blob/master/doc/development.md) has every
command, signing and the emulator check.

## Contribute

Read [CONTRIBUTING.md](https://github.com/vanam-san/fitvora/blob/master/CONTRIBUTING.md) first. A change that
people can see in the app also updates [this website](/fitvora/development/website/).
