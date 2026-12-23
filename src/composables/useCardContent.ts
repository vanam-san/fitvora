import type { EChartsOption } from 'echarts'
import { computed, shallowRef, type Ref } from 'vue'
import { useChartTheme } from '@/composables/useChartTheme'
import { useEnergy } from '@/composables/useEnergy'
import { useLoader } from '@/composables/useLoader'
import { useMeasureText } from '@/composables/useMeasureText'
import { useStatTexts } from '@/composables/useStatTexts'
import { useTargetProgress } from '@/composables/useTargetProgress'
import { goalText } from '@/lib/body'
import { barChart, lineChart, type Bar, type ChartPoint, type ChartText } from '@/lib/charts'
import { CARD_PERIODS, TRAINING_MEASURES, kindOf, type DashboardCard, type TrainingMeasure } from '@/lib/dashboard'
import { addDays, dayToDate, localDay } from '@/lib/dates'
import { bodyMassIndex } from '@/lib/energy'
import { formatDate, formatDay, formatNumber } from '@/lib/format'
import { NUTRIENTS } from '@/lib/nutrition'
import { METRIC_LABEL, TYPE_METRICS, dayBests, metricText, type Metric } from '@/lib/progress'
import { averageFood, buckets, hoursText, perBucket, sumTraining, trainingValue } from '@/lib/statistics'
import { averageSteps } from '@/lib/steps'
import { formatDistance, formatWeight } from '@/lib/units'
import { RECORD_LABEL, formatRecord } from '@/lib/workout'
import { db } from '@/services/db'
import { useBodyStore } from '@/stores/body'
import { useExercisesStore } from '@/stores/exercises'
import { useGoalsStore } from '@/stores/goals'
import { useProfileStore } from '@/stores/profile'
import { useSettingsStore } from '@/stores/settings'
import { useStepsStore } from '@/stores/steps'
import type { MeasuredValue } from '@/types/body'
import type { NewRecord, ProgressSet, Statistics } from '@/types/insights'
import type { Nutrients } from '@/types/nutrition'

export type CardContent =
  | { type: 'chart'; option: EChartsOption; label: string; caption: string; rows: { name: string; value: string }[]; headline?: string }
  | { type: 'progress'; items: { label: string; text: string; percent: number }[] }
  | { type: 'list'; rows: { key: string; name: string; value: string; note?: string; colour?: string | null; share?: number }[] }
  | { type: 'empty'; text: string }

interface Found {
  /** What was asked, so an answer never stands under a card that was changed since. */
  key: string
  statistics?: Statistics
  sets?: ProgressSet[]
  entries?: MeasuredValue[]
  records?: NewRecord[]
  hours?: number[]
}

const NEWEST_RECORDS = 5
const empty = (text: string): CardContent => ({ type: 'empty', text })

/** Loads what a dashboard card shows, and turns it into a chart, bars or a list. */
export function useCardContent(card: Ref<DashboardCard>) {
  const prefs = useSettingsStore()
  const library = useExercisesStore()
  const body = useBodyStore()
  const goals = useGoalsStore()
  const profile = useProfileStore()
  const steps = useStepsStore()
  const theme = useChartTheme()
  const texts = useStatTexts()
  const measure = useMeasureText()
  const targets = useTargetProgress()
  const { result: energy } = useEnergy()

  const found = shallowRef<Found>()
  const key = computed(() => JSON.stringify(card.value))
  const type = computed(() => (card.value.typeId ? body.types.find((t) => t.id === card.value.typeId) : body.weight))
  const exercise = computed(() => library.byId.get(card.value.exerciseId ?? 0))
  const range = () => {
    const to = localDay()
    return { from: addDays(to, 1 - Number(card.value.period)), to }
  }

  const { status, error, load } = useLoader(async () => {
    const asked = key.value
    const { kind, exerciseId } = card.value
    const next: Found = { key: asked }
    const all = async (...jobs: Promise<unknown>[]) => void (await Promise.all(jobs))
    switch (kind) {
      case 'training':
      case 'categories':
      case 'totals':
      case 'food':
        await all(goals.load(), db.statisticsRange(range().from, range().to).then((s) => (next.statistics = s)))
        break
      case 'exercise':
        await all(goals.load(), library.load(), db.progressSets(exerciseId!).then((s) => (next.sets = s)))
        break
      case 'measurement':
      case 'bmi':
      case 'energy':
        await all(body.load(), profile.load())
        if (kind !== 'energy' && type.value) next.entries = await db.measurementList(type.value.id)
        break
      case 'records':
        await all(library.load(), db.recordList().then((r) => (next.records = r.newest)))
        break
      case 'goals':
        await all(targets.load(), steps.sync())
        break
      case 'step-hours':
        await steps.sync()
        next.hours = await db.stepsHours(localDay())
        break
      case 'steps':
        await all(goals.load(), steps.sync())
    }
    const failed = [goals, library, body, profile, steps].map((s) => s.error).find(Boolean) ?? targets.error.value
    if (failed) throw new Error(failed)
    if (asked === key.value) found.value = next
  })

  const periodText = computed(() => CARD_PERIODS.find((p) => p.value === card.value.period)!.label)
  const title = computed(() => {
    const { kind, measure: chosen } = card.value
    const name = kindOf(kind).title
    if (kind === 'training') return TRAINING_MEASURES.find((m) => m.value === chosen)?.label ?? name
    if (kind === 'food') return NUTRIENTS.find((n) => n.key === chosen)?.label ?? name
    if (kind === 'exercise') return exercise.value?.name ?? name
    if (kind === 'measurement') return type.value?.name ?? name
    return name
  })
  /** The page with more about it. */
  const link = computed(() => {
    const { kind, exerciseId } = card.value
    if (kind === 'exercise') return exercise.value ? `/progress/${exerciseId}` : '/progress'
    if (kind === 'measurement' || kind === 'bmi') return type.value ? `/body/${type.value.id}` : '/body'
    return { steps: '/steps', 'step-hours': '/steps', training: '/statistics', categories: '/statistics', totals: '/statistics', food: '/nutrition', energy: '/body', goals: '/goals', records: '/records' }[kind]
  })

  function bars(caption: string, list: Bar[], text: ChartText, target: number | null = null): CardContent {
    if (!list.some((b) => b.value > 0)) return empty('Nothing in this period yet.')
    return {
      type: 'chart',
      caption,
      option: barChart(list, text, theme.value, target),
      rows: list.map((b) => ({ name: b.name, value: text.text(b.value) })),
      label: `${caption}, last ${periodText.value}. The most: ${text.text(Math.max(...list.map((b) => b.value)))}.`,
    }
  }
  function line(caption: string, points: ChartPoint[], text: ChartText, target: number | null = null): CardContent {
    const [first, last] = [points[0], points.at(-1)]
    if (!first || !last) return empty('Nothing in this period yet.')
    const at = (p: ChartPoint) => `${text.text(p.value)} on ${formatDate(dayToDate(p.date))}`
    return {
      type: 'chart',
      caption,
      headline: text.text(last.value),
      option: lineChart(points, text, theme.value, { target }),
      rows: points.map((p) => ({ name: formatDate(dayToDate(p.date)), value: text.text(p.value) })).reverse(),
      label: first === last ? `${caption}: ${at(first)}` : `${caption} from ${at(first)} to ${at(last)}`,
    }
  }
  /** Entries come newest first; the last one of each day counts. */
  function perDay(entries: MeasuredValue[]): MeasuredValue[] {
    const { from } = range()
    const byDay = new Map<string, MeasuredValue>()
    for (const e of entries) if (e.date >= from && !byDay.has(e.date)) byDay.set(e.date, e)
    return [...byDay.values()].reverse()
  }

  const content = computed<CardContent | null>(() => {
    const data = found.value
    if (!data || data.key !== key.value) return null
    const { kind, measure: chosen } = card.value
    const parts = () => buckets(range(), prefs.settings.weekStartsOn)
    const long = Number(card.value.period) > 31
    switch (kind) {
      case 'steps': {
        const { from } = range()
        const days = steps.days.filter((d) => d.date >= from)
        return bars(long ? 'Average steps on a day' : 'Steps by day', perBucket(parts(), days, averageSteps), texts.steps, goals.targets.stepsPerDay)
      }
      case 'step-hours': {
        const hour = (h: number) => formatDate(new Date(2024, 0, 1, h % 24), { hour: 'numeric', hour12: prefs.settings.timeFormat === '12h' })
        const list = (data.hours ?? []).map((value, h) => ({ label: hour(h), name: `${hour(h)} – ${hour(h + 1)}`, value }))
        const content = bars('Steps by hour', list, texts.steps)
        if (content.type !== 'chart') return empty('No steps counted today yet.')
        return { ...content, rows: content.rows.filter((_, h) => list[h]!.value > 0), label: `Steps today by hour. ${texts.steps.text(steps.todaySteps)} in all.` }
      }
      case 'training': {
        const by = (chosen ?? 'workouts') as TrainingMeasure
        return bars(title.value, perBucket(parts(), data.statistics?.training ?? [], trainingValue(by)), texts.training.value[by])
      }
      case 'food': {
        const nutrient = (chosen ?? 'calories') as keyof Nutrients
        return bars(`${title.value} on a logged day`, perBucket(parts(), data.statistics?.food ?? [], (days) => averageFood(days)[nutrient]), texts.nutrient(nutrient), goals.targets[nutrient])
      }
      case 'categories': {
        const list = data.statistics?.categories ?? []
        if (!list.length) return empty('No finished workouts in this period.')
        const most = Math.max(...list.map((c) => c.sets), 1)
        return {
          type: 'list',
          rows: list.map((c) => ({ key: c.name ?? '', name: c.name ?? 'Uncategorised', value: formatNumber(c.sets), colour: c.colour, share: (c.sets / most) * 100 })),
        }
      }
      case 'totals': {
        const t = sumTraining(data.statistics?.training ?? [])
        if (!t.workouts) return empty('No finished workouts in this period.')
        const rows = [
          { key: 'workouts', name: 'Workouts', value: formatNumber(t.workouts) },
          { key: 'time', name: 'Time', value: hoursText(t.elapsedMs) },
          { key: 'sets', name: 'Sets', value: formatNumber(t.sets) },
          ...(t.volumeKg ? [{ key: 'volume', name: 'Volume', value: formatWeight(t.volumeKg, prefs.settings.weightUnit, prefs.locale) }] : []),
          ...(t.distanceM ? [{ key: 'distance', name: 'Distance', value: formatDistance(t.distanceM, prefs.settings.distanceUnit, prefs.locale) }] : []),
        ]
        return { type: 'list', rows }
      }
      case 'exercise': {
        if (!exercise.value) return empty('This exercise no longer exists. Choose another one.')
        const metrics = TYPE_METRICS[exercise.value.exerciseType]
        const metric: Metric = metrics.find((m) => m === chosen) ?? metrics[0]!
        const { from } = range()
        const points = dayBests(data.sets ?? [], metric, prefs.settings.oneRepMaxFormula).filter((p) => p.date >= from)
        const target = goals.exercises.find((g) => g.exerciseId === card.value.exerciseId && g.metric === metric)?.target ?? null
        return line(METRIC_LABEL[metric], points, metricText(metric, prefs.settings), target)
      }
      case 'measurement':
        if (!type.value) return empty('This measurement no longer exists. Choose another one.')
        return line(type.value.name, perDay(data.entries ?? []), measure(type.value.unit), type.value.goal?.target ?? null)
      case 'bmi': {
        const height = profile.profile.heightCm
        if (energy.value.status === 'minor') return empty('BMI ranges are for adults, so this is not shown.')
        if (height === null) return empty('Add your height under Settings → Profile.')
        const points = perDay(data.entries ?? []).map((e) => ({ date: e.date, value: bodyMassIndex(e.value, height) }))
        return line('BMI', points, { shown: (v) => v, text: formatNumber })
      }
      case 'energy': {
        const e = energy.value
        if (e.status === 'minor') return empty('These estimates are for adults, so they are not shown.')
        if (e.status === 'missing') return empty(`Missing: ${e.missing.join(', ')}. Add them under Body and Settings → Profile.`)
        const kcal = (value: number) => `${formatNumber(value)} kcal`
        return {
          type: 'list',
          rows: [
            { key: 'bmi', name: 'BMI', value: formatNumber(e.energy.bmi), note: e.energy.bmiLabel },
            { key: 'rest', name: 'Calories at rest', value: kcal(e.energy.rest) },
            { key: 'daily', name: 'With your activity', value: kcal(e.energy.daily) },
            { key: 'goal', name: 'For your aim', value: kcal(e.energy.goal) },
          ],
        }
      }
      case 'goals': {
        const items = [targets.week.value, targets.steps.value, ...targets.nutrients.value].filter((i) => i !== null)
        if (items.length) return { type: 'progress', items }
        const weight = body.weight && goalText(body.weight, measure('kg'))
        return empty(weight ?? 'No goals for the week or the day yet.')
      }
      case 'records': {
        const rows = (data.records ?? []).slice(0, NEWEST_RECORDS).flatMap((r) => {
          const e = library.byId.get(r.exerciseId)
          if (!e) return []
          const value = formatRecord({ exerciseName: e.name, exerciseType: e.exerciseType, value: r.value }, prefs.settings)
          const note = `${RECORD_LABEL[e.exerciseType]} · ${formatDay(dayToDate(r.date))}`
          return [{ key: `${r.workoutId}-${r.exerciseId}`, name: e.name, value, note, colour: library.categoryById.get(e.categoryId ?? 0)?.colour }]
        })
        return rows.length ? { type: 'list', rows } : empty('No records yet.')
      }
    }
    return null
  })

  return { status, error, load, key, content, title, link, periodText, theme }
}
