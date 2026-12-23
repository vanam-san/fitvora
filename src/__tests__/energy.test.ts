import { describe, expect, it } from 'vitest'
import { ageOn, bmiLabel, bodyMassIndex, estimateEnergy, feetAndInches, fromFeetAndInches } from '@/lib/energy'
import type { Profile } from '@/types/profile'

const TODAY = '2027-01-13'
const man: Profile = { heightCm: 180, sex: 'male', bornOn: '1997-01-13', activity: 'moderate', aim: 'maintain' }
const ready = (profile: Profile, kg = 80) => {
  const result = estimateEnergy(profile, kg, TODAY)
  if (result.status !== 'ready') throw new Error(result.status)
  return result.energy
}

describe('age', () => {
  it('changes on the birthday', () => {
    expect(ageOn('1997-01-13', TODAY)).toBe(30)
    expect(ageOn('1997-01-14', TODAY)).toBe(29)
    expect(ageOn('1996-02-29', '2027-02-28')).toBe(30)
    expect(ageOn('1996-02-29', '2027-03-01')).toBe(31)
  })
})

describe('BMI', () => {
  it('is weight by height squared, with the adult ranges', () => {
    expect(bodyMassIndex(80, 180)).toBe(24.7)
    expect([18.4, 18.5, 24.9, 25, 29.9, 30].map(bmiLabel)).toEqual(['Underweight', 'Healthy weight', 'Healthy weight', 'Overweight', 'Overweight', 'Obesity'])
  })
})

describe('daily calories', () => {
  it('follow Mifflin-St Jeor and the activity level', () => {
    // 10 × 80 + 6.25 × 180 − 5 × 30 + 5 = 1780; × 1.55 = 2759
    expect(ready(man)).toMatchObject({ rest: 1780, daily: 2760, goal: 2760, limited: false })
    // … − 161 = 1614; × 1.2 = 1936.8
    expect(ready({ ...man, sex: 'female', activity: 'sedentary' })).toMatchObject({ rest: 1610, daily: 1940 })
  })

  it('change with the aim, but never go below the calories at rest', () => {
    expect(ready({ ...man, aim: 'lose' })).toMatchObject({ goal: 2260, limited: false })
    expect(ready({ ...man, aim: 'gain' }).goal).toBe(3060)
    expect(ready({ ...man, aim: 'lose', activity: 'sedentary' })).toMatchObject({ rest: 1780, daily: 2140, goal: 1780, limited: true })
  })

  it('say what is missing, and are not made for minors', () => {
    expect(estimateEnergy({ ...man, sex: null, activity: null }, null, TODAY)).toEqual({ status: 'missing', missing: ['weight', 'sex', 'activity level'] })
    expect(estimateEnergy({ ...man, bornOn: '2009-01-14' }, 60, TODAY).status).toBe('minor')
    expect(estimateEnergy({ ...man, bornOn: '2009-01-13' }, 60, TODAY).status).toBe('ready')
    expect(estimateEnergy({ ...man, bornOn: '2015-01-01', heightCm: null }, null, TODAY).status).toBe('minor')
  })
})

describe('height in feet and inches', () => {
  it('survives the way there and back', () => {
    expect(feetAndInches(180)).toEqual({ feet: 5, inches: 11 })
    expect(feetAndInches(182.9)).toEqual({ feet: 6, inches: 0 })
    for (let feet = 2; feet <= 8; feet++) for (let inches = 0; inches < 12; inches++) expect(feetAndInches(fromFeetAndInches(feet, inches))).toEqual({ feet, inches })
  })
})
