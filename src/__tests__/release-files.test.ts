import { describe, expect, it } from 'vitest'
import { desktopBundle, releaseFileName } from '../../scripts/lib/bundle-names'
import { missingRequirements, parseReleaseFileName } from '../../scripts/lib/release-manifest'
import { downloadsTable } from '../../scripts/lib/release-notes'

const parse = (name: string) => parseReleaseFileName(name, 'Fitvora', '1.4.0')

/** What Tauri calls each package, and its name in a release. */
const DESKTOP = [
  ['Fitvora_1.4.0_x64-setup.exe', 'Fitvora_1.4.0_x64-setup.exe', 'windows', 'x64'],
  ['Fitvora_1.4.0_amd64.deb', 'Fitvora_1.4.0_amd64.deb', 'linux', 'amd64'],
  ['Fitvora-1.4.0-1.x86_64.rpm', 'Fitvora_1.4.0_x86_64.rpm', 'linux', 'x86_64'],
  ['Fitvora_1.4.0_amd64.AppImage', 'Fitvora_1.4.0_amd64.AppImage', 'linux', 'amd64'],
] as const

describe('release files', () => {
  it.each(DESKTOP)('%s is released as %s', (built, released, platform, architecture) => {
    const name = releaseFileName('Fitvora', desktopBundle(built)!)
    expect(name).toBe(released)
    expect(parse(name)).toMatchObject({ platform, architecture, signed: false, debug: false })
  })

  it('tells signed and unsigned Android packages apart', () => {
    expect(parse('Fitvora_1.4.0_arm64-v8a.apk')).toMatchObject({ platform: 'android', signed: true })
    expect(parse('Fitvora_1.4.0_arm64-v8a_unsigned.aab')).toMatchObject({ format: 'aab', signed: false })
    expect(parse('Fitvora_1.4.0_x86_64_debug.apk')).toMatchObject({ architecture: 'x86_64', debug: true })
  })

  it.each(['fitvora.exe', 'Fitvora_1.3.0_x64-setup.exe', 'Fitvora_1.4.0_x64.exe', 'Fitvora_1.4.0_x64.msi', 'Fitvora_1.4.0_arm64-v8a.deb', 'Fitvora_1.4.0_amd64_debug.deb'])(
    'refuses %s',
    (name) => expect(() => parse(name)).toThrow(name),
  )

  it('notices a platform that is missing', () => {
    const built = ['Fitvora_1.4.0_arm64-v8a.apk', 'Fitvora_1.4.0_amd64.deb'].map(parse)
    expect(missingRequirements(built, ['apk:arm64-v8a', 'exe:x64', 'deb:amd64', 'appimage'])).toEqual(['exe:x64', 'appimage'])
  })

  it('lists the downloads by platform and explains the Windows warning', () => {
    const table = downloadsTable(DESKTOP.map(([, name]) => parse(name)).concat(parse('Fitvora_1.4.0_arm64-v8a.apk')))
    expect([...table.matchAll(/^\| (Android|Windows|Linux) /gm)].map((m) => m[1])).toEqual(['Android', 'Windows', 'Linux', 'Linux', 'Linux'])
    expect(table).toContain('Run anyway')
    expect(table).not.toContain('unsigned APK')
  })
})
