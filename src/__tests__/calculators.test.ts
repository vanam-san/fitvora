import { describe, expect, it } from 'vitest'
import { bodyFatPercent } from '@/lib/bodyFat'
import { energyFor } from '@/lib/energy'
import { MACRO_SPLITS, macroGrams } from '@/lib/macros'
import { predictTime, solveRun } from '@/lib/pace'

describe('body fat', () => {
  const inches = (n: number) => n * 2.54

  it('matches the published example of a man', () => {
    // omnicalculator.com/health/navy-body-fat: 6 ft, waist 40.2 in, neck 15.2 in
    expect(bodyFatPercent({ sex: 'male', heightCm: inches(72), waistCm: inches(40.2), neckCm: inches(15.2), hipsCm: null })).toBe(26.8)
  })

  it('agrees with the separately published formulas in inches', () => {
    for (const [height, neck, waist, hips] of [[60, 12, 26, 36], [64, 13, 30, 40], [66, 13.5, 36, 44], [70, 14, 32, 41]] as const) {
      const percent = bodyFatPercent({ sex: 'female', heightCm: inches(height), neckCm: inches(neck), waistCm: inches(waist), hipsCm: inches(hips) })!
      expect(Math.abs(percent - (163.205 * Math.log10(waist + hips - neck) - 97.684 * Math.log10(height) - 78.387))).toBeLessThan(0.7)
    }
    for (const [height, neck, waist] of [[68, 15, 32], [70, 15.5, 36], [72, 16, 40]] as const) {
      const percent = bodyFatPercent({ sex: 'male', heightCm: inches(height), neckCm: inches(neck), waistCm: inches(waist), hipsCm: null })!
      expect(Math.abs(percent - (86.01 * Math.log10(waist - neck) - 70.041 * Math.log10(height) + 36.76))).toBeLessThan(0.7)
    }
  })

  it('has no answer for measurements that cannot be right', () => {
    const man = { sex: 'male', heightCm: 180, neckCm: 40, waistCm: 90, hipsCm: null } as const
    expect(bodyFatPercent({ ...man, waistCm: 40 })).toBeNull()
    expect(bodyFatPercent({ ...man, waistCm: 45 })).toBeNull()
    expect(bodyFatPercent({ ...man, sex: 'female' })).toBeNull()
  })
})

describe('calories from an age', () => {
  it('match a published Mifflin-St Jeor example', () => {
    // A woman of 40, 90.7 kg and 168 cm: 1,596 kcal at rest, shown in tens.
    expect(energyFor({ kg: 90.7, heightCm: 168, age: 40, sex: 'female', activity: 'sedentary', aim: 'maintain' }).rest).toBe(1600)
  })
})

describe('macros', () => {
  it('divide the calories by 4, 4 and 9 per gram', () => {
    expect(macroGrams(2000, { protein: 20, fat: 30 })).toEqual({
      protein: { percent: 20, grams: 100 },
      carbohydrates: { percent: 50, grams: 250 },
      fat: { percent: 30, grams: 67 },
    })
    expect(macroGrams(2000, { protein: 60, fat: 41 })).toBeNull()
  })

  it('suggest only splits in the usual ranges for adults', () => {
    for (const { split } of MACRO_SPLITS) {
      const carbohydrates = 100 - split.protein - split.fat
      expect(split.protein >= 10 && split.protein <= 35).toBe(true)
      expect(carbohydrates >= 45 && carbohydrates <= 65).toBe(true)
      expect(split.fat >= 20 && split.fat <= 35).toBe(true)
    }
  })
})

describe('pace', () => {
  it('finds the missing part of a run', () => {
    expect(solveRun('pace', { metres: 10_000, seconds: 3000, pace: null })!.pace).toBeCloseTo(0.3)
    expect(solveRun('time', { metres: 42_195, seconds: null, pace: 0.3 })!.seconds).toBeCloseTo(12_658.5)
    expect(solveRun('distance', { metres: null, seconds: 1800, pace: 0.36 })!.metres).toBeCloseTo(5000)
    expect(solveRun('pace', { metres: 0, seconds: 3000, pace: null })).toBeNull()
    expect(solveRun('time', { metres: 5000, seconds: 1500, pace: null })).toBeNull()
  })

  it('predicts the published race times for a 5 km run in 20:00', () => {
    const run = solveRun('pace', { metres: 5000, seconds: 1200, pace: null })!
    expect(Math.round(predictTime(run, 10_000)!)).toBe(41 * 60 + 42)
    expect(Math.round(predictTime(run, 21_097.5)! / 60)).toBe(92)
    expect(predictTime({ ...run, seconds: 60 }, 10_000)).toBeNull()
  })
})
