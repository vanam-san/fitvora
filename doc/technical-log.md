# Technical log

One entry per commit: commit ID, changed paths with status, and a short description grounded in
the diff. Generated from `git log` and `git show --name-status`.

**History boundary:** the repository was created with `git init` on branch `main` and has **no
commits yet**. The upstream history this project starts from lives in its source repositories:

- [tauri-vue-starter](https://github.com/vanam-san/tauri-vue-starter) at `3fed3e7` (v1.1.0), copied
  with `git archive HEAD`;
- [cuneva](https://github.com/vanam-san/cuneva), whose Docker toolchain, scripts, workflows,
  storage services and Android manifests were copied and renamed;
- [fittrack](https://github.com/vanam-san/fittrack) at `b8136b8`, the feature source (no files
  copied yet; its migrations are ported in Phase 2).

## Uncommitted — Phase 1: scaffold Fitvora for Android

Not yet committed; reconcile this entry with its commit ID on the next refresh. All paths are
new (`A`) relative to the empty repository. Main groups:

- **App identity:** `VERSION` (1.0.0), `package.json` (name `fitvora`, Android build scripts,
  desktop-only and showcase dependencies removed), `bun.lock`, `src-tauri/Cargo.toml` (crate
  `fitvora`, lib `fitvora_lib`; tray, clipboard and global-shortcut removed),
  `src-tauri/Cargo.lock`, `src-tauri/tauri.conf.json` (`dev.vanam.fitvora`, CSP with no remote
  origin, Android bundle only), `src-tauri/src/main.rs`, `index.html`, `LICENSE`.
- **Rust core:** `src-tauri/src/{lib.rs,error.rs,commands/{mod,app,db}.rs,database/{mod,migrations,repo}.rs,models/mod.rs}`,
  `src-tauri/migrations/0001_init.sql` (one `settings` table), `src-tauri/build.rs`,
  `src-tauri/capabilities/{default,mobile}.json`. The starter's tray, system commands, demo seed
  and desktop capability were not carried over.
- **Android project:** `src-tauri/gen/android/**` with package `dev.vanam.fitvora`
  (`MainActivity.kt` moved), theme `Theme.fitvora`, `app/src/main/AndroidManifest.xml`
  (backup off, no Android TV entries), `app/src/release/AndroidManifest.xml` (removes `INTERNET`
  and `ACCESS_LOCAL_NETWORK`), `res/xml/data_extraction_rules.xml`, and launcher icons with a
  monochrome layer.
- **Icon:** `src-tauri/app-icon.svg`, `app-icon-foreground.svg`, `app-icon.json` and the
  generated `src-tauri/icons/*` and `gen/android/app/src/main/res/mipmap-*`: a white dumbbell on
  `#18181B`.
- **Frontend:** `src/config/navigation.ts` (Fitvora's sections, each with its delivery phase),
  `src/router/pages.ts`, `src/config/settings.ts`, settings pages (General, Appearance, About),
  `src/components/shared/AppLogo.vue` (dumbbell), layout components without the demo
  notification centre and user menu, `src/components/layout/MobileBottomNav.vue` and
  `src/services/{storage,db,native}.ts` from cuneva, `src/types/navigation.ts` (phases 1–10).
  The starter's showcase pages, demo data, stores and tests were not carried over.
- **Tests:** `src/__tests__/navigation.test.ts` (rewritten for Fitvora's sections, bottom bar and
  start pages), `src/__tests__/time.test.ts`, `src/__tests__/appearance.test.ts`.
- **Toolchain and CI:** `compose.yaml`, `docker/{toolchain,android}.Dockerfile`,
  `scripts/**`, `.github/workflows/{ci,android-build,release-tag,release}.yml` (branch `main`),
  `eslint.config.js`.
- **Docs:** `README.md`, `PROJECT_SHEET.md` (decisions D1–D9, sections, phases), `AGENTS.md`,
  `CONTRIBUTING.md`, `SECURITY.md`, `SUPPORT.md`, `CHANGELOG.md`, `.github/ISSUE_TEMPLATE/*`,
  `doc/*`.
