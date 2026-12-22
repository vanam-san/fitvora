import type { EChartsOption } from 'echarts'
import type { ChartTheme } from '@/composables/useChartTheme'
import { addDays, dayToDate } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { displayWeight, formatPlain, parseDecimal, toKilograms, type WeightUnit } from '@/lib/units'
import type { GoalDirection, MeasuredValue, MeasurementType } from '@/types/body'

export const GOAL_DIRECTIONS = [
  { value: 'increase', label: 'Go up' },
  { value: 'decrease', label: 'Go down' },
  { value: 'reach', label: 'Reach' },
] as const satisfies readonly { value: GoalDirection; label: string }[]

export const CHART_RANGES = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'all', label: 'All' },
] as const
export type ChartRange = (typeof CHART_RANGES)[number]['value']

/** Turns stored values of one measurement into text and back. Kilograms use the chosen unit. */
export interface MeasureText {
  unit: string
  /** The number as it is shown, without conversion noise. */
  shown: (value: number) => number
  /** For a field: no unit. */
  format: (value: number) => string
  parse: (text: string) => number | null
  /** With the unit. */
  text: (value: number) => string
  /** How far two values are apart, with the unit. */
  distance: (from: number, to: number) => string
  /** A difference with its sign and unit. */
  change: (from: number, to: number) => string
}

export function measureText(storedUnit: string, weightUnit: WeightUnit, locale: string): MeasureText {
  const isWeight = storedUnit === 'kg'
  const unit = isWeight ? weightUnit : storedUnit
  const shown = (value: number) => (isWeight ? displayWeight(value, weightUnit) : Math.round(value * 100) / 100)
  const withUnit = (text: string) => (unit === '%' ? `${text}%` : `${text} ${unit}`)
  const number = (value: number, options: Intl.NumberFormatOptions = {}) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2, ...options }).format(value)
  return {
    unit,
    shown,
    format: (value) => formatPlain(shown(value), locale),
    parse: (text) => {
      const typed = parseDecimal(text)
      if (typed === null) return null
      if (!isWeight) return typed <= (storedUnit === '%' ? 100 : 100_000) ? typed : null
      const kg = toKilograms(typed, weightUnit)
      return typed >= 0.01 && kg <= 2000 ? kg : null
    },
    text: (value) => withUnit(number(shown(value))),
    // Differences are of what is shown, so they match the two numbers a person sees.
    distance: (from, to) => withUnit(number(Math.abs(shown(to) - shown(from)))),
    change: (from, to) => withUnit(number(shown(to) - shown(from), { signDisplay: 'exceptZero' })),
  }
}

/** One line about the goal, such as `Goal: 75 kg · 2.5 kg to go`; null without a goal. */
export function goalText({ goal, latest }: Pick<MeasurementType, 'goal' | 'latest'>, m: MeasureText): string | null {
  if (!goal) return null
  if (goal.target === null) return goal.direction === 'increase' ? 'Goal: go up' : 'Goal: go down'
  const text = `Goal: ${m.text(goal.target)}`
  if (!latest) return text
  const missing = m.shown(goal.target) - m.shown(latest.value)
  const reached = goal.direction === 'increase' ? missing <= 0 : goal.direction === 'decrease' ? missing >= 0 : missing === 0
  return reached ? `${text} · reached` : `${text} · ${m.distance(latest.value, goal.target)} to go`
}

/** The values to draw, oldest first: the last one logged for each day in the range. */
export function chartPoints(entries: readonly MeasuredValue[], range: ChartRange, today: string): MeasuredValue[] {
  const from = range === 'all' ? '' : addDays(today, 1 - Number(range))
  const byDay = new Map<string, MeasuredValue>()
  // Entries come newest first, so the first one of a day is the last one logged.
  for (const e of entries) if (e.date >= from && !byDay.has(e.date)) byDay.set(e.date, e)
  return [...byDay.values()].reverse()
}

const DAY_MS = 86_400_000

/** A round distance between axis lines that gives about five of them. */
function axisStep(range: number): number {
  const rough = (range || 1) / 5
  const power = 10 ** Math.floor(Math.log10(rough))
  return ([1, 2, 5].find((n) => n * power >= rough) ?? 10) * power
}

/** A line over time, with a dashed line at the goal's target. */
export function measurementChart(points: MeasuredValue[], target: number | null, m: MeasureText, colours: Pick<ChartTheme, 'muted' | 'border'>): EChartsOption {
  const values = points.map((p) => m.shown(p.value))
  const goal = target === null ? null : m.shown(target)
  const all = goal === null ? values : [...values, goal]
  const low = Math.min(...all)
  const high = Math.max(...all)
  // The axis does not start at 0: a change of one kilogram has to be visible.
  const step = axisStep(high - low)
  // Always past the lowest and highest value, so that a goal line is not on the edge.
  const bottom = Math.max(0, (Math.ceil(low / step) - 1) * step)
  const top = (Math.floor(high / step) + 1) * step
  return {
    grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const first = (Array.isArray(params) ? params[0] : params) as { dataIndex?: number } | undefined
        const point = points[first?.dataIndex ?? -1]
        // Escaped: ECharts puts this into the page as HTML, and the unit is typed by the user.
        return point ? `${escapeHtml(m.text(point.value))}<br>${escapeHtml(formatDate(dayToDate(point.date)))}` : ''
      },
    },
    xAxis: {
      type: 'time',
      minInterval: DAY_MS,
      splitNumber: 4,
      splitLine: { show: false },
      axisLabel: { color: colours.muted, hideOverlap: true, formatter: (at: number) => formatDate(at, { month: 'short', day: 'numeric' }) },
    },
    yAxis: { type: 'value', min: bottom, max: top, interval: step, splitLine: { lineStyle: { color: colours.border } } },
    series: [
      {
        type: 'line',
        data: points.map((p, i) => [dayToDate(p.date).getTime(), values[i]!]),
        lineStyle: { width: 2 },
        symbol: 'circle',
        symbolSize: 8,
        // One value alone has no line, so it always needs its dot.
        showSymbol: points.length <= 31,
        ...(goal === null || target === null
          ? {}
          : {
              markLine: {
                silent: true,
                symbol: 'none',
                lineStyle: { type: 'dashed', width: 1, color: colours.muted },
                label: { position: 'insideStartTop', color: colours.muted, formatter: () => `Goal ${m.text(target)}` },
                data: [{ yAxis: goal }],
              },
            }),
      },
    ],
  }
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
