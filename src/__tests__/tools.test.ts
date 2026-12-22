import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, sanitizeSettings } from '@/config/settings'
import { MAX_ESTIMATE_REPS, ONE_REP_MAX_FORMULAS, estimateOneRepMax, weightForReps } from '@/lib/oneRepMax'
import { DEFAULT_BAR, DEFAULT_PLATES, findLoads, groupPlates, nearestLoad } from '@/lib/plates'
import { displayWeight, toKilograms } from '@/lib/units'

describe('1RM formulas', () => {
  it('matches known values for 100 × 10', () => {
    const values = ONE_REP_MAX_FORMULAS.map((f) => [f.id, Number(estimateOneRepMax(100, 10, f.id).toFixed(2))])
    expect(Object.fromEntries(values)).toEqual({ epley: 133.33, brzycki: 133.33, lombardi: 125.89, oconner: 125, wathan: 134.75 })
  })

  it.each(ONE_REP_MAX_FORMULAS.map((f) => f.id))('%s keeps one rep, inverts and falls with more reps', (id) => {
    expect(estimateOneRepMax(142.5, 1, id)).toBe(142.5)
    let previous = Infinity
    for (let reps = 1; reps <= MAX_ESTIMATE_REPS; reps++) {
      expect(weightForReps(estimateOneRepMax(80, reps, id), reps, id)).toBeCloseTo(80, 9)
      const weight = weightForReps(100, reps, id)
      expect(weight).toBeLessThan(previous)
      previous = weight
    }
  })
})

describe('plates', () => {
  const kg = (target: number) => findLoads(target, DEFAULT_BAR.kg, DEFAULT_PLATES.kg)

  it('loads an exact target', () => {
    const load = { total: 102.5, perSide: [25, 15, 1.25] }
    expect(kg(102.5)).toEqual({ below: load, above: load })
    expect(kg(20)).toEqual({ below: { total: 20, perSide: [] }, above: { total: 20, perSide: [] } })
  })

  it('gives the closest weights around a target that does not fit', () => {
    expect(kg(101)).toEqual({ below: { total: 100, perSide: [25, 15] }, above: { total: 102.5, perSide: [25, 15, 1.25] } })
    expect(nearestLoad(101, kg(101))?.total).toBe(100)
    expect(nearestLoad(102, kg(102))?.total).toBe(102.5)
    expect(nearestLoad(101.25, kg(101.25))?.total).toBe(100)
  })

  it('finds loads that taking the largest plate first would miss', () => {
    expect(findLoads(100, 20, [25, 20]).below).toEqual({ total: 100, perSide: [20, 20] })
    // Fewest plates: 20 + 20, not 25 + 10 + 5.
    expect(findLoads(100, 20, [25, 20, 10, 5]).below?.perSide).toEqual([20, 20])
  })

  it('agrees with trying every combination', () => {
    const sizes = [20, 15, 2.5]
    const sums = new Map<number, number>()
    for (let a = 0; a <= 6; a++) for (let b = 0; b <= 8; b++) for (let c = 0; c <= 48; c++) {
      const sum = a * 20 + b * 15 + c * 2.5
      sums.set(sum, Math.min(sums.get(sum) ?? Infinity, a + b + c))
    }
    for (let target = 20; target <= 200; target += 0.75) {
      const { below, above } = findLoads(target, 20, sizes)
      const reachable = [...sums.keys()].map((s) => 20 + 2 * s)
      expect(below!.total).toBe(Math.max(...reachable.filter((t) => t <= target)))
      expect(above!.total).toBe(Math.min(...reachable.filter((t) => t >= target)))
      expect(below!.perSide).toHaveLength(sums.get((below!.total - 20) / 2)!)
    }
  })

  it('handles a target below the bar and no plates', () => {
    expect(kg(15)).toEqual({ below: null, above: { total: 20, perSide: [] } })
    expect(findLoads(60, 20, [])).toEqual({ below: { total: 20, perSide: [] }, above: null })
  })

  it('loads whole pounds after storing them in kilograms', () => {
    for (let lb = 45; lb <= 700; lb += 5) {
      const target = displayWeight(toKilograms(lb, 'lb'), 'lb')
      expect(findLoads(target, DEFAULT_BAR.lb, DEFAULT_PLATES.lb).below?.total).toBe(lb)
    }
    expect(findLoads(225, 45, DEFAULT_PLATES.lb).below?.perSide).toEqual([45, 45])
  })

  it('groups equal plates', () => {
    expect(groupPlates([20, 20, 5])).toEqual([{ size: 20, count: 2 }, { size: 5, count: 1 }])
  })
})

describe('calculator settings', () => {
  it('keeps valid values and replaces invalid ones one by one', () => {
    const raw = { oneRepMaxFormula: 'lombardi', bar: { kg: 15, lb: -1 }, plates: { kg: [5, 20, 7, '10'], lb: 'all' } }
    expect(sanitizeSettings(raw)).toEqual({
      ...DEFAULT_SETTINGS,
      oneRepMaxFormula: 'lombardi',
      bar: { kg: 15, lb: 45 },
      plates: { kg: [20, 5], lb: DEFAULT_PLATES.lb },
    })
    expect(sanitizeSettings({ oneRepMaxFormula: 'guess', bar: 20, plates: null })).toEqual(DEFAULT_SETTINGS)
    expect(sanitizeSettings({ plates: { kg: [] } }).plates.kg).toEqual([])
  })

  it('does not share lists with the defaults', () => {
    sanitizeSettings({}).plates.kg.pop()
    expect(DEFAULT_SETTINGS.plates.kg).toEqual(DEFAULT_PLATES.kg)
  })
})
