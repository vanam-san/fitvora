/**
 * Maps the file names of the build tools onto the project's release naming:
 * `<Product_Name>_<version>_<arch>[_<variant>].<ext>`, with underscores instead of spaces, e.g.
 * `Fitvora_1.0.0_arm64-v8a.apk` or `Fitvora_1.0.0_x64-setup.exe`.
 *
 * Pure functions only, so the rules are unit-tested (src/__tests__/release-files.test.ts).
 */

export type BundleKind = 'apk' | 'aab' | 'exe' | 'deb' | 'rpm' | 'appimage'

/** What follows the architecture (and variant) in a release name. */
export const SUFFIX: Record<BundleKind, string> = {
  apk: '.apk',
  aab: '.aab',
  exe: '-setup.exe',
  deb: '.deb',
  rpm: '.rpm',
  appimage: '.AppImage',
}

export interface BundleName {
  kind: BundleKind
  version: string
  /** As it appears in the release name: arm64-v8a, x86_64, universal, x64, amd64, … */
  arch: string
  /** Extra qualifier: `debug` or `unsigned`. */
  variant?: string
}

/** "Fitvora" → "Fitvora"; spaces and other characters become underscores. */
export function releaseBaseName(productName: string): string {
  return productName.trim().replace(/[^A-Za-z0-9.-]+/g, '_').replace(/^_+|_+$/g, '')
}

const ANDROID_ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86'] as const

/**
 * Android ABI label from the native libraries packaged in an APK/AAB. The names are
 * read from the archive's (uncompressed) ZIP entry names, so the label reflects what
 * the file really contains: one ABI → its name, several → `universal`.
 */
export function androidAbiLabel(entryNames: Iterable<string>): string | undefined {
  const found = new Set<string>()
  for (const name of entryNames) {
    const m = name.match(/^(?:base\/)?lib\/([^/]+)\//)
    if (m && (ANDROID_ABIS as readonly string[]).includes(m[1]!)) found.add(m[1]!)
  }
  if (found.size === 0) return undefined
  return found.size === 1 ? [...found][0] : 'universal'
}

/** Debug / unsigned qualifier from Gradle's output name, e.g. `app-universal-release-unsigned.apk`. */
export function androidVariant(fileName: string): string | undefined {
  if (/-debug(\.|-)/.test(fileName)) return 'debug'
  if (/-unsigned\./.test(fileName)) return 'unsigned'
  return undefined
}

/**
 * True when the archive carries a JAR signature (`META-INF/*.RSA|DSA|EC`). App bundles
 * are signed this way; Gradle's AAB file name does not say whether it was signed.
 */
export function hasJarSignature(entryNames: Iterable<string>): boolean {
  for (const name of entryNames) if (/^META-INF\/[^/]+\.(RSA|DSA|EC)$/i.test(name)) return true
  return false
}

const DESKTOP: [BundleKind, RegExp][] = [
  ['exe', /_(\d+\.\d+\.\d+)_(x64)-setup\.exe$/],
  ['deb', /_(\d+\.\d+\.\d+)_(amd64)\.deb$/],
  ['rpm', /-(\d+\.\d+\.\d+)-\d+\.(x86_64)\.rpm$/],
  ['appimage', /_(\d+\.\d+\.\d+)_(amd64)\.AppImage$/],
]

/** Kind, version and architecture from the name Tauri gives a Windows or Linux package. */
export function desktopBundle(fileName: string): BundleName | undefined {
  for (const [kind, pattern] of DESKTOP) {
    const m = pattern.exec(fileName)
    if (m) return { kind, version: m[1]!, arch: m[2]! }
  }
  return undefined
}

export function releaseFileName(base: string, b: BundleName): string {
  const variant = b.variant ? `_${b.variant}` : ''
  return `${base}_${b.version}_${b.arch}${variant}${SUFFIX[b.kind]}`
}
