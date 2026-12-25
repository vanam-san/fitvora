<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import type { EChartsOption } from 'echarts'
import { init } from 'echarts/core'
import { computed, ref, useTemplateRef } from 'vue'
import VChart from 'vue-echarts'
import '@/lib/echarts'
import type { ChartTheme } from '@/composables/useChartTheme'
import { downloadDataUrl, downloadText } from '@/lib/export'

const props = withDefaults(
  defineProps<{
    option: EChartsOption
    theme: ChartTheme
    height?: string
    label: string
  }>(),
  { height: '360px' },
)

const chart = ref<InstanceType<typeof VChart>>()
const box = useTemplateRef<HTMLElement>('box')

/**
 * ECharts gives its popup a z-index above the navigation bar and dialogs, so the chart is isolated.
 * A tap leaves the popup open: a tap elsewhere and scrolling close it.
 */
let touched = false
function closePopup() {
  if (!touched) return
  touched = false
  chart.value?.dispatchAction({ type: 'hideTip' })
  chart.value?.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' })
}
/**
 * Android goes on sending touches to the chart after it took a swipe for scrolling
 * (`pointercancel`); ECharts would open the popup again.
 */
let swiped = false
function press() {
  touched = true
  swiped = false
}
function swipe() {
  closePopup()
  swiped = true
}
const keepFromChart = (e: Event) => swiped && e.stopPropagation()
useEventListener(document, 'pointerdown', (e) => box.value?.contains(e.target as Node) || closePopup(), { capture: true, passive: true })
useEventListener(document, 'scroll', closePopup, { capture: true, passive: true })

/** Base styling from design tokens; the caller's option wins on conflicts. */
const merged = computed<EChartsOption>(() => {
  const t = props.theme
  const axisCommon = {
    axisLine: { lineStyle: { color: t.border } },
    axisTick: { lineStyle: { color: t.border } },
    axisLabel: { color: t.muted },
    splitLine: { lineStyle: { color: t.border, type: 'dashed' as const } },
    nameTextStyle: { color: t.muted },
  }
  const withAxis = (axis: unknown) =>
    Array.isArray(axis) ? axis.map((a) => ({ ...axisCommon, ...a })) : axis ? { ...axisCommon, ...(axis as object) } : undefined
  const o = props.option
  return {
    color: t.palette,
    backgroundColor: 'transparent',
    textStyle: { color: t.text, fontFamily: 'inherit' },
    animationDuration: document.documentElement.classList.contains('reduce-motion') ? 0 : 600,
    aria: { enabled: true, decal: { show: false } },
    ...o,
    tooltip: o.tooltip
      ? {
          backgroundColor: t.background,
          borderColor: t.border,
          textStyle: { color: t.text },
          confine: true,
          ...(o.tooltip as object),
        }
      : undefined,
    legend: o.legend ? { textStyle: { color: t.muted }, inactiveColor: t.border, ...(o.legend as object) } : undefined,
    xAxis: withAxis(o.xAxis) as EChartsOption['xAxis'],
    yAxis: withAxis(o.yAxis) as EChartsOption['yAxis'],
  }
})

function exportPng(filename: string) {
  const url = chart.value?.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: props.theme.background })
  if (url) void downloadDataUrl(`${filename}.png`, url)
}

/** Render the current option off-screen with the SVG renderer (server-side mode) and download it. */
function exportSvg(filename: string) {
  const el = chart.value?.$el as HTMLElement | undefined
  const width = el?.clientWidth || 800
  const height = el?.clientHeight || 400
  const svgChart = init(null, null, { renderer: 'svg', ssr: true, width, height })
  svgChart.setOption({ ...merged.value, animation: false, backgroundColor: props.theme.background })
  const svg = svgChart.renderToSVGString()
  svgChart.dispose()
  void downloadText(`${filename}.svg`, svg, 'image/svg+xml')
}

defineExpose({ exportPng, exportSvg })
</script>

<template>
  <div
    ref="box"
    role="img"
    :aria-label="label"
    class="isolate w-full"
    :style="{ height }"
    @pointerdown="press"
    @pointermove="touched = true"
    @pointercancel="swipe"
    @touchmove.capture.passive="keepFromChart"
    @touchend.capture="keepFromChart"
  >
    <VChart ref="chart" :option="merged" autoresize :update-options="{ notMerge: true }" class="size-full" />
  </div>
</template>
