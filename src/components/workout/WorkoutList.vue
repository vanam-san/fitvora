<script setup lang="ts">
import { ChevronRightIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import ColourDot from '@/components/shared/ColourDot.vue'
import { Badge } from '@/components/ui/badge'
import { dayToDate } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import type { WorkoutSummary } from '@/types/training'
import { formatDuration } from '@/utils/time'

/** `oneDay`: the list is for a single day, so each workout shows its status instead of the date. */
const props = defineProps<{ workouts: WorkoutSummary[]; oneDay?: boolean }>()

const running = (w: WorkoutSummary) => w.status === 'active' || w.status === 'paused'
const facts = (w: WorkoutSummary) =>
  [
    ...(props.oneDay ? [] : [formatDay(dayToDate(w.date))]),
    ...(w.status === 'completed' ? [formatDuration(w.elapsedMs / 1000)] : []),
    `${w.setCount} ${w.setCount === 1 ? 'set' : 'sets'}`,
  ].join(' · ')
</script>

<template>
  <ul class="divide-y rounded-lg border">
    <li v-for="w in workouts" :key="w.id">
      <!-- The workout in progress is on Today. -->
      <RouterLink :to="running(w) ? '/' : `/history/${w.id}`" class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-[3px]">
        <ColourDot :colour="w.colour" />
        <span class="min-w-0 flex-1">
          <span class="block font-medium break-words">{{ w.name }}</span>
          <span class="text-muted-foreground">{{ facts(w) }}</span>
        </span>
        <Badge v-if="running(w)">In progress</Badge>
        <Badge v-else-if="oneDay && w.status === 'planned'" variant="secondary">Planned</Badge>
        <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      </RouterLink>
    </li>
  </ul>
</template>
