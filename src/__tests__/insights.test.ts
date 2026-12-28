import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { openedFrom } from '@/composables/useParentPage'
import { barChart, lineChart, trendLine } from '@/lib/charts'
import { TYPE_METRICS, bestOf, dayBests, goalMetrics, goalPercent, metricText, repRecords } from '@/lib/progress'
import { averageFood, buckets, hoursText, perBucket, periodRange, periodText, sumTraining, trainingValue, weekOf } from '@/lib/statistics'
import type { ExerciseBests, ProgressSet, TrainingDay } from '@/types/insights'

beforeEach(() => setActivePinia(createPinia()))

const metric = { weightUnit: 'kg', distanceUnit: 'km', locale: 'en-US' } as const
const imperial = { weightUnit: 'lb', distanceUnit: 'mi', locale: 'en-US' } as const
const colours = { muted: '#888', border: '#ddd', background: '#fff' }
const set = (workoutId: number, date: string, s: Partial<ProgressSet>): ProgressSet => ({ workoutId, date, weightKg: null, reps: null, distanceM: null, durationSeconds: null, ...s })
const lift = (workoutId: number, date: string, weightKg: number, reps: number) => set(workoutId, date, { weightKg, reps })
const best = (value: number, date = '2027-01-01') => ({ value, date, workoutId: 1 })
const bests = (b: Partial<ExerciseBests>): ExerciseBests => ({
  exerciseId: 1, workouts: 1, lastDate: '2027-01-01', weight: null, reps: null, volume: null, distance: null, time: null, speed: null, repBests: [], ...b,
})

describe('metrics by day', () => {
  const sets = [
    lift(1, '2027-01-01', 100, 5), lift(1, '2027-01-01', 80, 10),
    lift(2, '2027-01-01', 60, 20),
    lift(3, '2027-01-03', 90, 1),
  ]
  const values = (m: Parameters<typeof dayBests>[1], list = sets) => dayBests(list, m, 'epley').map((p) => [p.date, Math.round(p.value * 100) / 100])

  it('takes the best set, and adds volume up within one workout only', () => {
    expect(values('weight')).toEqual([['2027-01-01', 100], ['2027-01-03', 90]])
    expect(values('reps')).toEqual([['2027-01-01', 20], ['2027-01-03', 1]])
    // Two workouts on one day: 1300 kg and 1200 kg are not added up.
    expect(values('volume')).toEqual([['2027-01-01', 1300], ['2027-01-03', 90]])
  })

  it('estimates the 1RM from 1 to 15 reps', () => {
    expect(values('estimated_1rm')).toEqual([['2027-01-01', 116.67], ['2027-01-03', 90]])
    expect(values('estimated_1rm', [lift(1, '2027-01-01', 60, 16)])).toEqual([])
  })

  it('needs both a distance and a time for speed and pace, where less is better', () => {
    const runs = [set(1, '2027-01-01', { distanceM: 5000, durationSeconds: 1500 }), set(1, '2027-01-01', { distanceM: 1000, durationSeconds: 240 }), set(2, '2027-01-02', { distanceM: 3000 })]
    expect(values('pace', runs)).toEqual([['2027-01-01', 0.24]])
    expect(values('speed', runs)).toEqual([['2027-01-01', 4.17]])
    expect(values('distance', runs)).toEqual([['2027-01-01', 5000], ['2027-01-02', 3000]])
  })

  it('leaves out bodyweight sets where the weight counts', () => {
    expect(values('weight', [set(1, '2027-01-01', { reps: 10 })])).toEqual([])
    expect(values('reps', [set(1, '2027-01-01', { reps: 10 })])).toEqual([['2027-01-01', 10]])
  })
})

describe('bests', () => {
  const b = bests({ speed: best(4), repBests: [{ reps: 1, ...best(110) }, { reps: 3, ...best(95) }, { reps: 5, ...best(100) }, { reps: 16, ...best(108) }] })

  it('works out the 1RM without sets above 15 reps', () => {
    expect(bestOf(b, 'estimated_1rm', 'epley')!.value).toBeCloseTo(116.67)
    expect(bestOf(bests({ repBests: [{ reps: 16, ...best(60) }] }), 'estimated_1rm', 'epley')).toBeNull()
    expect(bestOf(b, 'pace', 'epley')!.value).toBe(0.25)
    expect(bestOf(b, 'distance', 'epley')).toBeNull()
  })

  it('counts a set for fewer reps too', () => {
    const rows = repRecords(b)
    expect(rows).toHaveLength(15)
    expect(rows.slice(0, 5).map((r) => r.best.value)).toEqual([110, 108, 108, 108, 108])
    const few = repRecords(bests({ repBests: [{ reps: 3, ...best(95) }, { reps: 5, ...best(100, '2027-02-01') }] }))
    expect(few.map((r) => [r.reps, r.best.value])).toEqual([[1, 100], [2, 100], [3, 100], [4, 100], [5, 100]])
  })

  it('reaches 100% only at the goal', () => {
    expect([goalPercent(0, 5), goalPercent(99.9, 100), goalPercent(100, 100), goalPercent(130, 100), goalPercent(0.29, 0.29)]).toEqual([0, 99, 100, 100, 100])
  })
})

describe('metric text', () => {
  it('uses the chosen units', () => {
    expect(metricText('weight', imperial).text(100)).toBe('220.46 lb')
    expect(metricText('distance', imperial).text(1609.344)).toBe('1 mi')
    expect(metricText('speed', metric).text(4)).toBe('14.4 km/h')
    expect(metricText('speed', imperial).text(4.4704)).toBe('10 mph')
    expect(metricText('pace', metric).text(0.3)).toBe('5:00 /km')
    expect(metricText('time', metric).text(3900)).toBe('1:05:00')
    expect(metricText('reps', metric).text(1)).toBe('1 rep')
  })

  it('reads back what a goal field shows, and refuses what cannot be saved', () => {
    for (const [m, value] of [['weight', 102.5], ['reps', 12], ['distance', 5000], ['time', 90], ['volume', 12_000]] as const) {
      const t = metricText(m, metric)
      expect(t.parse(t.format(value)), m).toBeCloseTo(value)
    }
    for (const [m, text] of [['weight', '2001'], ['weight', '0'], ['weight', '0.001'], ['reps', '1.5'], ['reps', '0'], ['time', 'x'], ['time', '0'], ['distance', '1001']] as const)
      expect(metricText(m, metric).parse(text), `${m} ${text}`).toBeNull()
  })

  it('offers goals only where they can be saved', () => {
    expect(goalMetrics('distance_time')).toEqual(['distance', 'time'])
    expect(goalMetrics('weight_reps')).toEqual(TYPE_METRICS.weight_reps)
  })
})

describe('charts', () => {
  type Option = { yAxis: { min: number; max: number; interval: number }; series: { data: unknown[] }[]; tooltip: { formatter: (p: unknown) => string } }
  const points = [80, 82, 84].map((value, i) => ({ date: `2027-01-0${i + 1}`, value }))
  const kg = metricText('weight', metric)
  const line = (options: Parameters<typeof lineChart>[3], p = points, t = kg) => lineChart(p, t, colours, options) as unknown as Option

  it('can start at 0', () => {
    expect(line({}).yAxis.min).toBeGreaterThan(70)
    expect(line({ fromZero: true }).yAxis.min).toBe(0)
  })

  it('draws a trend through three points or more', () => {
    expect(trendLine([{ at: 0, value: 1 }, { at: 1, value: 2 }, { at: 2, value: 3 }])).toEqual([1, 3])
    expect(trendLine([{ at: 0, value: 1 }, { at: 1, value: 2 }])).toBeNull()
    expect(trendLine([1, 2, 3].map((value) => ({ at: 0, value })))).toBeNull()
    const trend = line({ trend: true }).series[1]!.data as [number, number][]
    expect(trend[0]![1]).toBeCloseTo(80)
    expect(trend[1]![1]).toBeCloseTo(84)
    expect(line({ trend: true }, points.slice(0, 2)).series).toHaveLength(1)
  })

  it('puts times on round axis lines', () => {
    const { yAxis } = line({}, [{ date: '2027-01-01', value: 60 }, { date: '2027-01-02', value: 200 }], metricText('time', metric))
    expect(yAxis.interval).toBe(30)
  })

  it('starts bars at 0, counts in whole steps and escapes names', () => {
    const t = { shown: (v: number) => v, text: (v: number) => `${v} x` }
    const { yAxis, tooltip } = barChart([{ label: 'a', name: '<b>', value: 1 }, { label: 'b', name: 'b', value: 0 }], t, colours) as unknown as Option
    expect([yAxis.min, yAxis.interval, yAxis.max]).toEqual([0, 1, 1])
    expect(tooltip.formatter([{ dataIndex: 0 }])).toBe('1 x<br>&#60;b&#62;')
    expect((barChart([{ label: 'a', name: 'a', value: 0 }], t, colours) as unknown as Option).yAxis.max).toBeGreaterThan(0)
  })
})

describe('periods', () => {
  it('follows the first weekday', () => {
    // 2027-01-03 is a Sunday.
    expect(weekOf('2027-01-03', 1)).toEqual({ from: '2026-12-28', to: '2027-01-03' })
    expect(weekOf('2027-01-03', 0)).toEqual({ from: '2027-01-03', to: '2027-01-09' })
  })

  it('steps over month and year ends', () => {
    expect(periodRange('month', '2027-03-31', 1, -1)).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    expect(periodRange('month', '2028-02-10', 1)).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(periodRange('month', '2027-12-31', 1, 1)).toEqual({ from: '2028-01-01', to: '2028-01-31' })
    expect(periodRange('year', '2027-06-01', 1, -1)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(periodRange('week', '2027-01-01', 1, 1)).toEqual({ from: '2027-01-04', to: '2027-01-10' })
    expect(periodText('month', { from: '2027-02-01', to: '2027-02-28' })).toBe('February 2027')
  })

  it('splits a range into parts without gaps, cut at both ends', () => {
    for (const [from, to, count] of [['2027-01-04', '2027-01-10', 7], ['2027-01-06', '2027-02-20', 7], ['2027-01-01', '2027-12-31', 12], ['2026-11-15', '2027-06-02', 8]] as const) {
      const parts = buckets({ from, to }, 1)
      expect(parts, from).toHaveLength(count)
      expect([parts[0]!.from, parts.at(-1)!.to]).toEqual([from, to])
      parts.slice(1).forEach((p, i) => expect(p.from > parts[i]!.to).toBe(true))
    }
    expect(buckets({ from: '2027-01-06', to: '2027-02-20' }, 1).map((p) => p.from).slice(0, 2)).toEqual(['2027-01-06', '2027-01-11'])
  })

  it('adds up training and averages food over logged days', () => {
    const day = (date: string, workouts: number): TrainingDay => ({ date, workouts, elapsedMs: 60_000, sets: 3, reps: 15, volumeKg: 500, distanceM: 0 })
    const days = [day('2027-01-04', 1), day('2027-01-06', 2)]
    expect(sumTraining(days)).toMatchObject({ workouts: 3, sets: 6, volumeKg: 1000 })
    expect(perBucket(buckets(weekOf('2027-01-04', 1), 1), days, trainingValue('workouts')).map((b) => b.value)).toEqual([1, 0, 2, 0, 0, 0, 0])
    const food = (date: string, calories: number) => ({ date, calories, protein: 10, carbohydrates: 0, fat: 0, fibre: calories / 100 })
    expect(averageFood([food('2027-01-04', 2000), food('2027-01-06', 3000)])).toMatchObject({ calories: 2500, protein: 10, fibre: 25 })
    expect(averageFood([]).calories).toBe(0)
    expect([45, 60, 725].map((m) => hoursText(m * 60_000))).toEqual(['45 min', '1 h', '12 h 5 min'])
  })
})

describe('page above', () => {
  afterEach(() => window.history.replaceState(null, ''))
  const from = (back: string | null) => {
    window.history.replaceState({ back }, '')
    return openedFrom({ '/': 'Today', '/history': 'History', '/progress': 'Progress' }, '/history')
  }

  it('is where it was opened from, with its query', () => {
    expect(from('/progress/3?metric=reps')).toEqual({ to: '/progress/3?metric=reps', title: 'Progress' })
    expect(from('/')).toEqual({ to: '/', title: 'Today' })
    expect(from('/history?view=list')).toEqual({ to: '/history?view=list', title: 'History' })
    for (const other of [null, '/plan', '/history/4']) expect(from(other)).toEqual({ to: '/history', title: 'History' })
  })
})
