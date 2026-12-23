<script setup lang="ts">
import { ChevronRightIcon } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import GoalProgress from '@/components/goals/GoalProgress.vue'
import { Button } from '@/components/ui/button'
import { useMeasureText } from '@/composables/useMeasureText'
import { useTargetProgress } from '@/composables/useTargetProgress'
import { goalText } from '@/lib/body'
import { dayToDate } from '@/lib/dates'
import { formatDay, formatNumber } from '@/lib/format'
import { nutrientText } from '@/lib/nutrition'
import { useBodyStore } from '@/stores/body'
import { useStepsStore } from '@/stores/steps'

/** This week's workouts, today's steps and food, and the last weigh-in. It may fail without stopping the page. */
const body = useBodyStore()
const counter = useStepsStore()
const measure = useMeasureText()
const { status, error, load, workouts, food, week, steps: stepGoal, nutrients } = useTargetProgress()
const start = () => Promise.all([load(), body.load(), counter.sync()])
onMounted(start)
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void start()
})

const weight = computed(() => {
  const type = body.weight
  const m = measure('kg')
  return { value: type?.latest ? m.text(type.latest.value) : null, date: type?.latest?.date, goal: type ? goalText(type, m) : null }
})
/** Null while nothing is counted. */
const steps = computed(() => (counter.todaySteps || counter.counter.on ? formatNumber(counter.todaySteps) : null))
const card = 'bg-card hover:bg-accent/40 focus-visible:ring-ring/50 block space-y-3 rounded-lg border p-4 text-sm outline-none focus-visible:ring-[3px]'
</script>

<template>
  <section aria-labelledby="overview-heading" class="space-y-2">
    <h2 id="overview-heading" class="text-sm font-medium">Overview</h2>
    <div v-if="error || body.error" role="alert" class="flex items-center gap-3 rounded-lg border p-4 text-sm">
      <p class="min-w-0 flex-1 break-words">The overview could not be loaded: {{ error ?? body.error }}</p>
      <Button variant="outline" class="h-11" @click="start">Try again</Button>
    </div>
    <div v-else-if="status === 'ready' && body.status === 'ready'" class="grid gap-3 sm:grid-cols-2">
      <RouterLink to="/statistics" :class="card">
        <span class="flex items-center justify-between font-medium">Training <ChevronRightIcon class="text-muted-foreground size-4" aria-hidden="true" /></span>
        <GoalProgress v-if="week" v-bind="week" />
        <p v-else class="text-muted-foreground">{{ workouts ? `${workouts} ${workouts === 1 ? 'workout' : 'workouts'} this week` : 'No workouts this week yet.' }}</p>
      </RouterLink>
      <RouterLink to="/body" :class="card">
        <span class="flex items-center justify-between font-medium">Weight <ChevronRightIcon class="text-muted-foreground size-4" aria-hidden="true" /></span>
        <p v-if="weight.value">
          <span class="text-xl font-semibold tabular-nums">{{ weight.value }}</span>
          <span class="text-muted-foreground ml-2">{{ formatDay(dayToDate(weight.date!)) }}</span>
        </p>
        <p v-else class="text-muted-foreground">Nothing logged yet.</p>
        <p v-if="weight.goal" class="text-muted-foreground">{{ weight.goal }}</p>
      </RouterLink>
      <RouterLink to="/steps" :class="card">
        <span class="flex items-center justify-between font-medium">Steps today <ChevronRightIcon class="text-muted-foreground size-4" aria-hidden="true" /></span>
        <GoalProgress v-if="steps && stepGoal" v-bind="stepGoal" label="Goal" />
        <p v-else-if="steps"><span class="text-xl font-semibold tabular-nums">{{ steps }}</span></p>
        <p v-else class="text-muted-foreground">The step counter is off.</p>
      </RouterLink>
      <RouterLink to="/nutrition" :class="card">
        <span class="flex items-center justify-between font-medium">Food today <ChevronRightIcon class="text-muted-foreground size-4" aria-hidden="true" /></span>
        <div v-if="nutrients.length" class="grid gap-3"><GoalProgress v-for="n in nutrients" :key="n.label" v-bind="n" /></div>
        <p v-else class="text-muted-foreground">{{ food ? nutrientText(food) : 'No food logged today.' }}</p>
      </RouterLink>
    </div>
  </section>
</template>
