import type { EChartsOption } from 'echarts'
import type { ChartTheme } from '@/composables/useChartTheme'
import { dayToDate } from '@/lib/dates'
import { formatDate } from '@/lib/format'

/** Options for the two chart forms of the app: a value over time, and totals side by side. */

export type ChartColours = Pick<ChartTheme, 'muted' | 'border' | 'background'>

export interface ChartPoint {
  date: string
  value: number
}

/** How stored values are drawn and written. */
export interface ChartText {
  /** The number on the axis. */
  shown: (value: number) => number
  /** With the unit. */
  text: (value: number) => string
  /** An axis label for a number from `shown`; by default the number itself. */
  axis?: (shown: number) => string
  /** Distances between axis lines to choose from; by default 1, 2 and 5 times a power of ten. */
  steps?: readonly number[]
}

const DAY_MS = 86_400_000

/** ECharts puts tooltips into the page as HTML, and names and units are typed by the user. */
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** A round distance between axis lines that gives about five of them. */
function axisStep(range: number, steps?: readonly number[]): number {
  const rough = (range || 1) / 5
  const fixed = steps?.find((n) => n >= rough)
  if (fixed) return fixed
  const power = 10 ** Math.floor(Math.log10(rough))
  return ([1, 2, 5].find((n) => n * power >= rough) ?? 10) * power
}

const tooltip = (lines: (index: number) => string[]): EChartsOption['tooltip'] => ({
  trigger: 'axis',
  formatter: (params: unknown) => {
    const first = (Array.isArray(params) ? params[0] : params) as { dataIndex?: number } | undefined
    return lines(first?.dataIndex ?? -1).map(escapeHtml).join('<br>')
  },
})

/** Straight line through the points (least squares): its value at the first and the last. */
export function trendLine(points: { at: number; value: number }[]): [number, number] | null {
  if (points.length < 3) return null
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const x = mean(points.map((p) => p.at))
  const y = mean(points.map((p) => p.value))
  const spread = points.reduce((sum, p) => sum + (p.at - x) ** 2, 0)
  if (!spread) return null
  const slope = points.reduce((sum, p) => sum + (p.at - x) * (p.value - y), 0) / spread
  return [y + slope * (points[0]!.at - x), y + slope * (points.at(-1)!.at - x)]
}

/** A dashed line at the goal. */
const goalLine = (target: number | null, t: ChartText, colours: ChartColours) =>
  target === null
    ? {}
    : {
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { type: 'dashed' as const, width: 1, color: colours.muted },
          // On a background of its own, to be readable in front of bars.
          label: { position: 'insideStartTop' as const, color: colours.muted, backgroundColor: colours.background, padding: [2, 4], borderRadius: 4, formatter: () => `Goal ${t.text(target)}` },
          data: [{ yAxis: t.shown(target) }],
        },
      }

export interface LineOptions {
  target?: number | null
  trend?: boolean
  /** Start the y-axis at 0 instead of just below the lowest value. */
  fromZero?: boolean
}

/** A line over time, oldest point first, with a dashed line at the target. */
export function lineChart(points: ChartPoint[], t: ChartText, colours: ChartColours, { target = null, trend = false, fromZero = false }: LineOptions = {}): EChartsOption {
  const times = points.map((p) => dayToDate(p.date).getTime())
  const values = points.map((p) => t.shown(p.value))
  const goal = target === null ? null : t.shown(target)
  const line = trend ? trendLine(values.map((value, i) => ({ at: times[i]!, value }))) : null
  const all = [...values, ...(goal === null ? [] : [goal]), ...(line ?? [])]
  const low = Math.min(...all)
  const high = Math.max(...all)
  // The axis does not have to start at 0: a change of one kilogram has to be visible.
  const step = axisStep(fromZero ? high : high - low, t.steps)
  // Always past the lowest and highest value, so that a goal line is not on the edge.
  const bottom = fromZero ? 0 : Math.max(0, (Math.ceil(low / step) - 1) * step)
  const top = (Math.floor(high / step) + 1) * step
  return {
    grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: tooltip((i) => (points[i] ? [t.text(points[i].value), formatDate(dayToDate(points[i].date))] : [])),
    xAxis: {
      type: 'time',
      minInterval: DAY_MS,
      splitNumber: 4,
      splitLine: { show: false },
      axisLabel: { color: colours.muted, hideOverlap: true, formatter: (at: number) => formatDate(at, { month: 'short', day: 'numeric' }) },
    },
    yAxis: {
      type: 'value',
      min: bottom,
      max: top,
      interval: step,
      splitLine: { lineStyle: { color: colours.border } },
      ...(t.axis ? { axisLabel: { color: colours.muted, formatter: t.axis } } : {}),
    },
    series: [
      {
        type: 'line',
        data: values.map((value, i) => [times[i]!, value]),
        lineStyle: { width: 2 },
        symbol: 'circle',
        symbolSize: 8,
        // One value alone has no line, so it always needs its dot.
        showSymbol: points.length <= 31,
        ...goalLine(target, t, colours),
      },
      ...(line
        ? [
            {
              type: 'line' as const,
              data: [[times[0]!, line[0]], [times.at(-1)!, line[1]]],
              silent: true,
              showSymbol: false,
              tooltip: { show: false },
              lineStyle: { width: 2, type: 'dotted' as const, color: colours.muted },
              itemStyle: { color: colours.muted },
            },
          ]
        : []),
    ],
  }
}

export interface Bar {
  /** Short text under the bar. */
  label: string
  /** What the bar stands for, in the tooltip and the table. */
  name: string
  value: number
}

/** Totals side by side, with a dashed line at the target. Bars always start at 0. */
export function barChart(bars: Bar[], t: ChartText, colours: ChartColours, target: number | null = null): EChartsOption {
  const values = bars.map((b) => t.shown(b.value))
  const high = Math.max(...values, target === null ? 0 : t.shown(target))
  const whole = values.every(Number.isInteger)
  const step = whole ? Math.max(1, axisStep(high, t.steps)) : axisStep(high, t.steps)
  return {
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    tooltip: tooltip((i) => (bars[i] ? [t.text(bars[i].value), bars[i].name] : [])),
    xAxis: { type: 'category', data: bars.map((b) => b.label), axisTick: { show: false }, splitLine: { show: false }, axisLabel: { color: colours.muted, hideOverlap: true } },
    yAxis: {
      type: 'value',
      min: 0,
      max: Math.max(1, Math.ceil(high / step)) * step,
      interval: step,
      splitLine: { lineStyle: { color: colours.border } },
      ...(t.axis ? { axisLabel: { color: colours.muted, formatter: t.axis } } : {}),
    },
    series: [{ type: 'bar', data: values, barMaxWidth: 24, barCategoryGap: '25%', itemStyle: { borderRadius: [4, 4, 0, 0] }, ...goalLine(target, t, colours) }],
  }
}
