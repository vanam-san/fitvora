import { describe, expect, it } from 'vitest'
import { pickDebugApk } from '../../scripts/lib/debug-apk'

describe('APK of the emulator check', () => {
  const old = ['Fitvora_1.0.0_x86_64_debug.apk', 'Fitvora_1.1.0_x86_64_debug.apk', 'Fitvora_1.1.1_arm64-v8a_unsigned.apk']

  it('is the debug build of this version, not the first in the folder', () => {
    expect(pickDebugApk([...old, 'Fitvora_1.1.1_x86_64_debug.apk'], '1.1.1')).toBe('Fitvora_1.1.1_x86_64_debug.apk')
    expect(pickDebugApk([...old, 'Fitvora_1.1.1_universal_debug.apk'], '1.1.1')).toBe('Fitvora_1.1.1_universal_debug.apk')
  })

  it('has to be built first', () => {
    expect(() => pickDebugApk(old, '1.1.1')).toThrow('no x86_64 debug APK of 1.1.1')
    expect(() => pickDebugApk([], '1.1.1')).toThrow('build:android:debug')
  })
})
