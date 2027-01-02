# Technology stack and dependencies

Generated from the repository's manifests, lockfiles and tool configuration. Resolved versions
come from `bun.lock` and `src-tauri/Cargo.lock`; where only a constraint is recorded, it is
shown as such.

## Toolchain

| Tool | Version | Source |
|---|---|---|
| Bun | 1.4.5 | `.bun-version`, `package.json` `packageManager`, `docker/toolchain.Dockerfile` (`oven/bun:1.4.5`) |
| Rust | 1.100.1 in Docker and CI; crate requires ≥ 1.92 (edition 2024) | `docker/toolchain.Dockerfile` and `.github/workflows/{rust-checks,android-build,desktop-build}.yml` `RUST_TOOLCHAIN`, `src-tauri/Cargo.toml` `rust-version` |
| Temurin JDK | 25.0.5.1+2 | `docker/android.Dockerfile` `JDK_RELEASE` |
| Android SDK platform / build-tools | android-37.0 / 37.0.0 | `docker/android.Dockerfile` |
| Android NDK | 30.0.16248370 | `docker/android.Dockerfile` |
| Emulator system image | android-37.0 google_apis x86_64 | `docker/android.Dockerfile` |
| Gradle | 9.9.2 | `src-tauri/gen/android/gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle Plugin | 9.5.2 | `src-tauri/gen/android/build.gradle.kts` |
| Kotlin Gradle plugin | 2.2.10 | `src-tauri/gen/android/build.gradle.kts` |
| Android SDK levels | compileSdk 37, targetSdk 37, minSdk 24 | `src-tauri/gen/android/app/build.gradle.kts` |
| AppImage tools (CI only, checked by SHA-256) | linuxdeploy `07333c6`, linuxdeploy-plugin-appimage 1-alpha-20250213-1, type2-runtime 20251108, AppRun `apprun-old` | `.github/workflows/desktop-build.yml` |
| Docker Compose services | `dev`, `android`, `android-emulator`, `website` (`oven/bun:1.4.5`) | `compose.yaml` |

## Frontend runtime dependencies (`package.json` → `bun.lock`)

| Package | Constraint | Resolved |
|---|---|---|
| vue | ^3.5.47 | 3.5.47 |
| vue-router | ^5.7.1 | 5.7.1 |
| pinia | ^4.1.0 | 4.1.0 |
| reka-ui (shadcn-vue primitives) | ^2.12.0 | 2.12.0 |
| class-variance-authority | ^0.7.1 | 0.7.1 |
| cn | ^0.5.2 | 0.5.2 |
| @vueuse/core | ^15.1.0 | 15.1.0 |
| @lucide/vue | ^1.91.0 | 1.91.0 |
| vue-sonner | ^2.1.0 | 2.1.0 |
| echarts | 6.1.0 | 6.1.0 |
| vue-echarts | 8.4.0 | 8.4.0 |
| @internationalized/date | 3.12.4 | 3.12.4 |
| @tauri-apps/api | ^2.13.0 | 2.13.0 |
| @tauri-apps/plugin-dialog | ^2.9.0 | 2.9.0 |
| @tauri-apps/plugin-fs | ^2.8.0 | 2.8.0 |
| @tauri-apps/plugin-log | ^2.10.2 | 2.10.2 |
| @tauri-apps/plugin-notification | ^2.8.1 | 2.8.1 |
| @tauri-apps/plugin-os | ^2.4.0 | 2.4.0 |

## Frontend development dependencies

| Package | Constraint | Resolved |
|---|---|---|
| @tauri-apps/cli | ^2.13.1 | 2.13.1 |
| vite | ^8.4.2 | 8.4.2 |
| @vitejs/plugin-vue | ^6.1.1 | 6.1.1 |
| tailwindcss / @tailwindcss/vite | ^4.3.5 | 4.3.5 |
| tw-animate-css | ^1.4.0 | 1.4.0 |
| typescript | ~6.0.0 | 6.0.3 |
| vue-tsc | ^3.4.1 | 3.4.1 |
| eslint | ^10.17.0 | 10.17.0 |
| typescript-eslint | ^8.75.0 | 8.75.0 |
| eslint-plugin-vue | ^10.13.0 | 10.13.0 |
| vitest | ^5.1.2 | 5.1.2 |
| axe-core (emulator check) | 4.14.1 | 4.14.1 |
| happy-dom | ^21.0.4 | 21.0.4 |
| @vue/test-utils | ^2.6.0 | 2.6.0 |

Also declared, without a version-specific role: `@eslint/js`, `@types/bun`, `@vue/tsconfig`,
`globals`, `vue-eslint-parser` (see `package.json`).

## Website dependencies (`website/package.json` → `website/bun.lock`)

| Package | Constraint | Resolved |
|---|---|---|
| astro | ^7.5.3 | 7.5.3 |
| @astrojs/starlight | ^0.43.4 | 0.43.4 |
| sharp (image sizes at build time) | ^0.35.6 | 0.35.6 |
| starlight-links-validator | ^0.27.2 | 0.27.2 |

## Rust crate `fitvora` (`src-tauri/Cargo.toml` → `Cargo.lock`)

| Crate | Constraint | Resolved |
|---|---|---|
| tauri | 2.13.1 | 2.13.1 |
| tauri-build (build) | 2.8.1 | 2.8.1 |
| tauri-plugin-log | 2 | 2.10.2 |
| tauri-plugin-dialog | 2.8.4 | 2.9.0 |
| tauri-plugin-fs | 2.7.1 | 2.8.0 |
| tauri-plugin-notification | 2.8.1 | 2.8.1 |
| tauri-plugin-os | 2.4.0 | 2.4.0 |
| tauri-plugin-persisted-scope | 2.4.3 | 2.4.3 |
| tauri-plugin-single-instance (Windows and Linux) | 2 | 2.5.5 |
| rusqlite (features `backup`, `bundled`) | 0.44.0 | 0.44.0 |
| csv | 1.3 | 1.4.0 |
| serde | 1.0 | 1.0.230 |
| serde_json | 1.0 | 1.0.157 |
| log | 0.4 | 0.4.35 |
| tempfile (dev) | 3.27.0 | 3.27.0 |

## CI

GitHub Actions workflows in `.github/workflows/` (`ci.yml`, `rust-checks.yml`,
`android-build.yml`, `desktop-build.yml`, `release-tag.yml`, `release.yml`, `website.yml`) use Bun only, with actions pinned
to commit SHAs. `ci.yml` and `release.yml` share `rust-checks.yml`, `android-build.yml` and `desktop-build.yml`.
