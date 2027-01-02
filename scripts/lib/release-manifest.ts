/**
 * Release name gate, checksums and the JSON release manifest.
 *
 * Every file published with a release must be named
 * `<Base>_<VERSION>_<abi>[_unsigned][_debug].<apk|aab>` for Android, e.g.
 * `Fitvora_1.0.0_arm64-v8a.apk`, and `<Base>_<VERSION>_<arch>` with `-setup.exe`, `.deb`, `.rpm` or
 * `.AppImage` for a computer, e.g. `Fitvora_1.0.0_x64-setup.exe`.
 * `parseReleaseFileName` rejects anything else (generic names such as `app-release.apk`,
 * another version, an architecture that does not fit the format),
 * so a release cannot ship a file without its version in the name.
 *
 * Pure functions only; tested in src/__tests__/release-files.test.ts.
 */
import { SUFFIX, type BundleKind } from './bundle-names.ts'

export type Platform = 'android' | 'windows' | 'linux'
export type Format = BundleKind

interface FormatRule {
  format: Format
  platform: Platform
  /** Architecture labels the tooling really produces for this format. */
  arches: string[]
}

const RULES: FormatRule[] = [
  { format: 'apk', platform: 'android', arches: ['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86', 'universal'] },
  { format: 'aab', platform: 'android', arches: ['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86', 'universal'] },
  { format: 'exe', platform: 'windows', arches: ['x64'] },
  { format: 'deb', platform: 'linux', arches: ['amd64'] },
  { format: 'rpm', platform: 'linux', arches: ['x86_64'] },
  { format: 'appimage', platform: 'linux', arches: ['amd64'] },
]

export interface ParsedReleaseFile {
  filename: string
  platform: Platform
  format: Format
  architecture: string
  signed: boolean
  debug: boolean
}

/** Parses a release file name, or throws with the reason it is not acceptable. */
export function parseReleaseFileName(filename: string, base: string, version: string): ParsedReleaseFile {
  const prefix = `${base}_${version}_`
  if (!filename.startsWith(prefix)) {
    throw new Error(`${filename}: name must start with "${prefix}" (product and version ${version})`)
  }
  const rule = RULES.find((r) => filename.endsWith(SUFFIX[r.format]))
  if (!rule) throw new Error(`${filename}: not a release package type (${RULES.map((r) => SUFFIX[r.format]).join(', ')})`)

  const rest = filename.slice(prefix.length, filename.length - SUFFIX[rule.format].length)
  // Architectures may contain underscores (x86_64), so match the known labels first.
  const architecture = [...rule.arches]
    .sort((a, b) => b.length - a.length)
    .find((a) => rest === a || rest.startsWith(`${a}_`))
  if (!architecture) {
    throw new Error(`${filename}: "${rest.split('_')[0]}" is not a ${rule.format} architecture (${rule.arches.join(', ')})`)
  }
  const parts = rest === architecture ? [] : rest.slice(architecture.length + 1).split('_')
  const android = rule.platform === 'android'
  const unsigned = android && parts[0] === 'unsigned' && !!parts.shift()
  const debug = android && parts[0] === 'debug' && !!parts.shift()
  if (parts.length) throw new Error(`${filename}: unexpected qualifier "${parts.join('_')}"`)

  // There is no certificate for the Windows and Linux packages.
  return { filename, platform: rule.platform, format: rule.format, architecture, signed: android && !unsigned && !debug, debug }
}

export interface ReleaseArtifact {
  platform: Platform
  architecture: string
  format: Format
  filename: string
  size: number
  sha256: string
  signed: boolean
  debug: boolean
}

export interface ReleaseManifest {
  application: string
  version: string
  tag?: string
  releaseDate: string
  artifacts: ReleaseArtifact[]
}

export function buildManifest(input: {
  application: string
  version: string
  tag?: string
  releaseDate: string
  files: { parsed: ParsedReleaseFile; size: number; sha256: string }[]
}): ReleaseManifest {
  for (const f of input.files) {
    if (!/^[0-9a-f]{64}$/.test(f.sha256)) throw new Error(`${f.parsed.filename}: invalid SHA-256 "${f.sha256}"`)
  }
  const artifacts = input.files
    .map(({ parsed, size, sha256 }) => ({
      platform: parsed.platform,
      architecture: parsed.architecture,
      format: parsed.format,
      filename: parsed.filename,
      size,
      sha256,
      signed: parsed.signed,
      debug: parsed.debug,
    }))
    .sort((a, b) => a.filename.localeCompare(b.filename))
  return {
    application: input.application,
    version: input.version,
    ...(input.tag ? { tag: input.tag } : {}),
    releaseDate: input.releaseDate,
    artifacts,
  }
}

/** `sha256sum`-compatible lines (`<hash>  <file>`), sorted by file name. */
export function sha256SumsText(artifacts: Pick<ReleaseArtifact, 'filename' | 'sha256'>[]): string {
  return [...artifacts]
    .sort((a, b) => a.filename.localeCompare(b.filename))
    .map((a) => `${a.sha256}  ${a.filename}\n`)
    .join('')
}

/**
 * Required outputs, as `format` or `format:arch` (e.g. `apk:arm64-v8a`). Returns the
 * requirements no artifact satisfies, so a release with a failed target is refused.
 */
export function missingRequirements(artifacts: Pick<ReleaseArtifact, 'format' | 'architecture'>[], required: string[]): string[] {
  return required.filter((req) => {
    const [format, arch] = req.split(':')
    return !artifacts.some((a) => a.format === format && (!arch || a.architecture === arch))
  })
}
