import { describe, expect, it } from 'vitest'
import { formatDistance, formatWeight, fromKilograms, fromMetres, toKilograms, toMetres } from '@/lib/units'
import { formatDuration } from '@/utils/time'

describe('units', () => {
  it('converts with the exact definitions', () => {
    expect(toKilograms(100, 'lb')).toBeCloseTo(45.359237, 9)
    expect(toMetres(1, 'mi')).toBeCloseTo(1609.344, 9)
    expect(toKilograms(62.5, 'kg')).toBe(62.5)
    expect(toMetres(5, 'km')).toBe(5000)
  })

  it('shows a typed value unchanged after storing it', () => {
    for (let lb = 0.25; lb <= 1000; lb += 0.25) {
      expect(Math.round(fromKilograms(toKilograms(lb, 'lb'), 'lb') * 100) / 100).toBe(lb)
    }
    for (let i = 1; i <= 3000; i++) {
      const mi = i / 100
      expect(Math.round(fromMetres(toMetres(mi, 'mi'), 'mi') * 100) / 100).toBe(mi)
    }
  })

  it('formats in the chosen unit and locale', () => {
    expect(formatWeight(1.25, 'kg', 'en-US')).toBe('1.25 kg')
    expect(formatWeight(100, 'lb', 'en-US')).toBe('220.46 lb')
    expect(formatWeight(62.5, 'kg', 'de-DE')).toBe('62,5 kg')
    expect(formatDistance(5000, 'mi', 'en-US')).toBe('3.11 mi')
  })
})

describe('formatDuration', () => {
  it('formats seconds as a clock', () => {
    expect([0, 45, 90, 3599, 3600, 3905].map(formatDuration)).toEqual(['0:00', '0:45', '1:30', '59:59', '1:00:00', '1:05:05'])
  })
})
