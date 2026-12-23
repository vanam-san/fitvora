import { describe, expect, it } from 'vitest'
import { averageSteps, milestones, stepDistance, stepStreak, walkingCalories } from '@/lib/steps'

const day = (date: string, steps: number) => ({ date, steps, estimated: false, corrected: false })
const TODAY = '2027-03-02'

describe('streaks', () => {
  const days = [day('2027-02-20', 9000), day('2027-02-26', 8000), day('2027-02-27', 8500), day('2027-02-28', 9000), day('2027-03-01', 8000)]

  it('go on while today is not reached yet', () => {
    expect(stepStreak([...days, day(TODAY, 100)], 8000, TODAY)).toEqual({ current: 4, best: 4 })
    expect(stepStreak([...days, day(TODAY, 8000)], 8000, TODAY)).toEqual({ current: 5, best: 5 })
  })

  it('end with a missed day', () => {
    expect(stepStreak(days, 8000, '2027-03-03')).toEqual({ current: 0, best: 4 })
    expect(stepStreak(days, 8500, TODAY)).toEqual({ current: 0, best: 2 })
    expect(stepStreak([], 8000, TODAY)).toEqual({ current: 0, best: 0 })
  })
})

describe('totals', () => {
  it('average only the days that were counted', () => {
    expect(averageSteps([day('2027-03-01', 1000), day(TODAY, 0), day('2027-02-01', 2001)])).toBe(1501)
    expect(averageSteps([])).toBe(0)
  })

  it('mark the day a milestone was reached', () => {
    const { total, list } = milestones([day('2027-03-01', 9999), day(TODAY, 45_000)])
    expect(total).toBe(54_999)
    expect(list.slice(0, 3)).toEqual([{ steps: 10_000, date: TODAY }, { steps: 50_000, date: TODAY }, { steps: 100_000, date: null }])
  })
})

describe('distance and calories', () => {
  it('use the height, or a usual one', () => {
    expect(stepDistance(1000, { heightCm: 180, sex: 'male' })).toBeCloseTo(747)
    expect(stepDistance(1000, { heightCm: null, sex: null })).toBeCloseTo(705.5)
    expect(walkingCalories(5000, 80)).toBe(200)
  })
})
