<script setup lang="ts">
import { ChevronRightIcon } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { toRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ChartTable from '@/components/charts/ChartTable.vue'
import EChart from '@/components/charts/EChart.vue'
import GoalProgress from '@/components/goals/GoalProgress.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCardContent } from '@/composables/useCardContent'
import { kindOf, type DashboardCard } from '@/lib/dashboard'

/** One card. It may fail without stopping the others. */
const props = defineProps<{ card: DashboardCard }>()
const { error, load, key, content, title, link, periodText, theme } = useCardContent(toRef(props, 'card'))
watch(key, load, { immediate: true })
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})
</script>

<template>
  <article class="bg-card border-y pt-2 pb-4 max-sm:-mx-4 sm:rounded-lg sm:border" :aria-label="title">
    <header class="flex items-center gap-3 px-4">
      <RouterLink :to="link" class="focus-visible:ring-ring/50 flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-md outline-none focus-visible:ring-[3px]">
        <span class="min-w-0">
          <span class="block font-medium break-words">{{ title }}</span>
          <span v-if="kindOf(card.kind).period" class="text-muted-foreground block text-xs">
            {{ content?.type === 'chart' && content.caption !== title ? `${content.caption} · ` : '' }}Last {{ periodText }}
          </span>
        </span>
        <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      </RouterLink>
      <p v-if="content?.type === 'chart' && content.headline" class="max-w-1/2 shrink-0 text-right text-lg font-semibold tabular-nums">{{ content.headline }}</p>
    </header>
    <!-- Below the header, not in it: next to the buttons a name without a value had no width left. -->
    <slot name="actions" />
    <div v-if="error" role="alert" class="mt-3 flex items-center gap-3 px-4 text-sm">
      <p class="min-w-0 flex-1 break-words">{{ error }}</p>
      <Button variant="outline" class="h-11" @click="load">Try again</Button>
    </div>
    <Skeleton v-else-if="!content" class="mx-4 mt-3 h-40" />
    <p v-else-if="content.type === 'empty'" class="text-muted-foreground mt-3 px-4 py-6 text-center text-sm">{{ content.text }}</p>
    <template v-else-if="content.type === 'chart'">
      <!-- The chart fills the card, and on a phone the screen. -->
      <EChart class="mt-3" :option="content.option" :theme="theme" :label="content.label" height="220px" />
      <ChartTable class="px-4" :caption="content.caption" :rows="content.rows" />
    </template>
    <div v-else-if="content.type === 'progress'" class="mt-3 space-y-4 px-4"><GoalProgress v-for="i in content.items" :key="i.label" v-bind="i" /></div>
    <ul v-else class="mt-2 px-4 text-sm">
      <li v-for="r in content.rows" :key="r.key" class="space-y-1.5 border-b py-2 last:border-0">
        <p class="flex items-center gap-2">
          <ColourDot v-if="r.colour !== undefined" :colour="r.colour" />
          <span class="min-w-0 flex-1 break-words">{{ r.name }}<span v-if="r.note" class="text-muted-foreground block text-xs">{{ r.note }}</span></span>
          <span class="shrink-0 font-medium tabular-nums">{{ r.value }}</span>
        </p>
        <div v-if="r.share !== undefined" class="bg-muted h-2 rounded-full" aria-hidden="true"><div class="bg-primary h-full rounded-full" :style="{ width: `${r.share}%` }" /></div>
      </li>
    </ul>
  </article>
</template>
