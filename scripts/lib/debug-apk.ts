/**
 * The debug APK the emulator check installs (`scripts/emulator-check.ts`). Kept apart from the
 * script so a unit test does not load the adb helpers.
 */

/** Builds of other versions stay in dist-artifacts/, so only the one of `version` will do. */
export function pickDebugApk(files: string[], version: string): string {
  const names = ['x86_64', 'universal'].map((abi) => `Fitvora_${version}_${abi}_debug.apk`)
  const apk = names.find((name) => files.includes(name))
  if (!apk) throw new Error(`no x86_64 debug APK of ${version} in dist-artifacts/: run \`bun run build:android:debug\` first`)
  return apk
}
