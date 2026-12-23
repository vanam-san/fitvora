<script setup lang="ts">
import { DumbbellIcon, EllipsisVerticalIcon, PlayIcon } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import OverviewCards from '@/components/today/OverviewCards.vue'
import LiveWorkout from '@/components/workout/LiveWorkout.vue'
import WorkoutList from '@/components/workout/WorkoutList.vue'
import { useLoader } from '@/composables/useLoader'
import { useNativeAction } from '@/composables/useNativeAction'
import { localDay } from '@/lib/dates'
import { db } from '@/services/db'
import { usePlanStore } from '@/stores/plan'
import { useRoutinesStore } from '@/stores/routines'
import { useWorkoutStore } from '@/stores/workout'
import type { WorkoutSummary } from '@/types/training'

const store = useWorkoutStore()
const plan = usePlanStore()
const routines = useRoutinesStore()
const { busy, run } = useNativeAction()

const workouts = ref<WorkoutSummary[]>([])
const { status, error, load } = useLoader(async () => {
  const [overview] = await Promise.all([db.workoutOverview(localDay()), store.load(), plan.load(), routines.load()])
  const failed = store.error ?? plan.error ?? routines.error
  if (failed) throw new Error(failed)
  workouts.value = overview
})
onMounted(load)
// The day may have changed while the app was in the background.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible' && !store.active) void load()
})
// A discarded workout leaves this page open.
watch(() => store.active, (active) => !active && void load())

const today = computed(() => (plan.plan.startsOn ? plan.upcoming[0] : undefined))
const planned = computed(() => workouts.value.filter((w) => w.status === 'planned').reverse())
const finished = computed(() => workouts.value.filter((w) => w.status === 'completed'))
const doneToday = computed(() => {
  const d = today.value
  return !!d?.routineId && finished.value.some((w) => w.date === d.date && w.routineId === d.routineId)
})
const others = computed(() => routines.routines.filter((r) => r.id !== today.value?.routineId))
const start = (routineId: number | null) => run('Starting the workout', () => store.start(routineId))
</script>

<template>
  <div class="page pb-0 sm:pb-0 lg:pb-0">
    <DataState :status="status" :error="error" @retry="load">
      <LiveWorkout v-if="store.active" class="mx-auto max-w-3xl" />
      <div v-else class="space-y-4 pb-4">
        <PageHeader title="Today" description="Start a workout and log your sets." :icon="DumbbellIcon" />

        <div class="page-columns">
          <div class="space-y-4">
            <Card v-if="today">
              <CardHeader>
                <CardTitle class="text-base">Weekly plan</CardTitle>
                <CardDescription v-if="doneToday">Done for today.</CardDescription>
              </CardHeader>
              <CardContent class="flex items-center gap-2">
                <ColourDot v-if="today.routineId" :colour="today.colour" />
                <span class="min-w-0 flex-1 font-medium break-words" :class="!today.routineId && 'text-muted-foreground'">
                  {{ today.routineName ?? (today.change === 'skip' ? `Skipped: ${today.plannedName}` : 'Rest day') }}
                </span>
                <Button v-if="today.routineId" class="h-11" :variant="doneToday ? 'outline' : 'default'" :disabled="busy" @click="start(today.routineId)">
                  <PlayIcon /> {{ doneToday ? 'Again' : 'Start' }}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger as-child>
                    <Button variant="ghost" size="icon" class="-mr-2 size-11 shrink-0" :disabled="busy" aria-label="Change today"><EllipsisVerticalIcon /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" class="max-w-72 [&_[role=menuitem]]:min-h-11">
                    <DropdownMenuItem v-if="today.change" @select="run('Undoing the change', () => plan.undo(today!.date))">Undo change</DropdownMenuItem>
                    <DropdownMenuItem v-if="today.routineId" @select="run('Skipping the day', () => plan.skip(today!.date))">Skip today</DropdownMenuItem>
                    <DropdownMenuLabel v-if="others.length">Do another routine</DropdownMenuLabel>
                    <DropdownMenuItem v-for="r in others" :key="r.id" @select="run('Swapping the day', () => plan.swap(today!.date, r.id))">{{ r.name }}</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardContent>
            </Card>

            <section v-if="planned.length" aria-labelledby="planned-heading" class="space-y-2">
              <h2 id="planned-heading" class="text-sm font-medium">Planned</h2>
              <WorkoutList :workouts="planned" />
            </section>

            <Card>
              <CardHeader>
                <CardTitle class="text-base">{{ today?.routineId ? 'Something else' : 'Start a workout' }}</CardTitle>
              </CardHeader>
              <CardContent class="space-y-3">
                <ul v-if="others.length" class="divide-y rounded-lg border">
                  <li v-for="r in others" :key="r.id" class="flex min-h-12 items-center gap-3 pl-3 text-sm">
                    <ColourDot :colour="r.colour" />
                    <span class="min-w-0 flex-1 break-words">{{ r.name }}</span>
                    <Button variant="ghost" class="h-12" :disabled="busy" :aria-label="`Start ${r.name}`" @click="start(r.id)"><PlayIcon /> Start</Button>
                  </li>
                </ul>
                <p v-else-if="!routines.routines.length" class="text-muted-foreground text-sm">
                  Save the workouts you repeat as <RouterLink to="/routines" class="text-foreground underline underline-offset-4">routines</RouterLink> to start them from here.
                </p>
                <Button variant="outline" class="h-11 w-full" :disabled="busy" @click="start(null)">Start an empty workout</Button>
              </CardContent>
            </Card>
          </div>
          <div class="space-y-4">
            <OverviewCards />

            <section v-if="finished.length" aria-labelledby="recent-heading" class="space-y-2">
              <h2 id="recent-heading" class="text-sm font-medium">Recent workouts</h2>
              <WorkoutList :workouts="finished" />
            </section>
          </div>
        </div>
      </div>
    </DataState>
  </div>
</template>
