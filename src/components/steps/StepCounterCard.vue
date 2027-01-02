<script setup lang="ts">
import { PauseIcon, PencilIcon, PlayIcon, TargetIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import TargetsDialog from '@/components/goals/TargetsDialog.vue'
import StepCorrectDialog from '@/components/steps/StepCorrectDialog.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { useNativeAction } from '@/composables/useNativeAction'
import { formatDate, formatNumber } from '@/lib/format'
import { goalPercent } from '@/lib/progress'
import { stepDistance, stepStreak, walkingCalories } from '@/lib/steps'
import { formatDistance } from '@/lib/units'
import { db } from '@/services/db'
import { runtimePlatform } from '@/services/native'
import { allowNotifications } from '@/services/reminders'
import { useBodyStore } from '@/stores/body'
import { useGoalsStore } from '@/stores/goals'
import { useProfileStore } from '@/stores/profile'
import { useSettingsStore } from '@/stores/settings'
import { useStepsStore } from '@/stores/steps'

/** Today's steps, and everything about the counter itself. */
const PAUSES = [
  { label: 'For 30 minutes', minutes: 30 },
  { label: 'For 1 hour', minutes: 60 },
  { label: 'For 3 hours', minutes: 180 },
  { label: 'Until I resume', minutes: null },
] as const

/** A computer never counts; a phone may still lack the sensor. */
const counts = runtimePlatform() === 'android'
const store = useStepsStore()
const goals = useGoalsStore()
const profile = useProfileStore()
const body = useBodyStore()
const prefs = useSettingsStore()
const { busy, run } = useNativeAction()
onMounted(() => Promise.all([goals.load(), profile.load(), body.load()]))

const goal = computed(() => goals.targets.stepsPerDay)
const percent = computed(() => (goal.value ? goalPercent(store.todaySteps, goal.value) : 0))
const facts = computed(() => {
  const metres = stepDistance(store.todaySteps, profile.profile)
  const kg = body.weight?.latest?.value
  return [
    `About ${formatDistance(Math.round(metres / 10) * 10, prefs.settings.distanceUnit, prefs.locale)}`,
    kg !== undefined && `${formatNumber(Math.round(walkingCalories(metres, kg)))} kcal`,
  ].filter(Boolean).join(' · ')
})
const streak = computed(() => (goal.value ? stepStreak(store.days, goal.value, store.today) : null))
const dayCount = (n: number) => `${formatNumber(n)} ${n === 1 ? 'day' : 'days'}`
const time = (ms: number) => formatDate(ms, { hour: 'numeric', minute: '2-digit', hour12: prefs.settings.timeFormat === '12h' })

const refused = ref(false)
const blocked = computed(() => refused.value || (store.counter.on && !store.counter.allowed))
const setOn = (on: boolean) =>
  run(on ? 'Turning on the step counter' : 'Turning off the step counter', async () => {
    refused.value = !(await store.turn(on)) && on
    // Counting works without it; the notification is only hidden then.
    if (on && !refused.value) await allowNotifications()
  })
const pause = (minutes: number | null) => run('Pausing', () => store.pause(minutes === null ? null : Date.now() + minutes * 60_000))
const openSettings = (page: 'battery' | 'app') => run('Opening the settings', () => db.stepsOpenSettings(page))

const goalOpen = ref(false)
const correctOpen = ref(false)
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle class="text-base">Today</CardTitle>
      <CardDescription v-if="store.counter.paused">{{ store.counter.pausedUntilMs ? `Paused until ${time(store.counter.pausedUntilMs)}` : 'Paused' }}</CardDescription>
    </CardHeader>
    <CardContent class="space-y-5 text-sm">
      <div class="space-y-2">
        <p class="flex flex-wrap items-baseline gap-x-2">
          <span class="text-4xl font-semibold tracking-tight tabular-nums" data-testid="today-steps">{{ formatNumber(store.todaySteps) }}</span>
          <span class="text-muted-foreground">{{ goal ? `of ${formatNumber(goal)} steps` : 'steps' }}</span>
        </p>
        <Progress v-if="goal" :model-value="percent" :aria-label="`Steps today: ${percent}% of the goal`" />
        <p class="text-muted-foreground">{{ facts }}</p>
        <p v-if="streak?.best">Goal reached {{ dayCount(streak.current) }} in a row. Best: {{ dayCount(streak.best) }}.</p>
      </div>

      <div v-if="store.counter.available" class="flex items-center justify-between gap-4">
        <div>
          <Label for="count-steps">Count my steps</Label>
          <p class="text-muted-foreground mt-1 text-xs">Shows a notification while it counts, also after a restart.</p>
        </div>
        <Switch id="count-steps" :model-value="store.counter.on" :disabled="busy" @update:model-value="setOn" />
      </div>
      <p v-else class="text-muted-foreground">{{ counts ? 'This device has no step sensor.' : 'Only the Android app counts steps. Restore its backup here to see them.' }} You can still enter your steps by hand.</p>

      <div v-if="blocked" role="alert" class="space-y-2">
        <p class="text-destructive">Android does not let Fitvora count your steps. Allow “Physical activity” in the phone's settings, or enter your steps by hand.</p>
        <Button variant="outline" class="h-11" @click="openSettings('app')">Open the settings</Button>
      </div>
      <div v-if="store.counter.interruptedMs" role="status" class="space-y-2 rounded-lg border p-3">
        <p class="font-medium">Counting was interrupted</p>
        <p class="text-muted-foreground">
          Missed steps were added on {{ formatDate(store.counter.interruptedMs, { dateStyle: 'medium' }) }} at {{ time(store.counter.interruptedMs) }}. Some may be from earlier.
          <template v-if="!store.counter.batteryUnrestricted">To prevent this, choose Fitvora in the battery settings and stop limiting it.</template>
        </p>
        <div class="flex flex-wrap gap-2">
          <Button v-if="!store.counter.batteryUnrestricted" variant="outline" class="h-11" @click="openSettings('battery')">Battery settings</Button>
          <Button variant="ghost" class="h-11" @click="run('Closing the note', store.dismiss)">Close</Button>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <template v-if="store.counter.on && store.counter.allowed">
          <Button v-if="store.counter.paused" class="h-11" :disabled="busy" @click="run('Resuming', store.resume)"><PlayIcon /> Resume</Button>
          <DropdownMenu v-else>
            <DropdownMenuTrigger as-child><Button variant="outline" class="h-11" :disabled="busy"><PauseIcon /> Pause</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" class="[&_[role=menuitem]]:min-h-11">
              <DropdownMenuItem v-for="p in PAUSES" :key="p.label" @select="pause(p.minutes)">{{ p.label }}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>
        <Button variant="outline" class="h-11" @click="goalOpen = true"><TargetIcon /> {{ goal ? 'Edit goal' : 'Set a goal' }}</Button>
        <Button variant="outline" class="h-11" @click="correctOpen = true"><PencilIcon /> Correct a day</Button>
      </div>
      <TargetsDialog v-model:open="goalOpen" @saved="store.sync" />
      <StepCorrectDialog v-model:open="correctOpen" :start="store.today" />
    </CardContent>
  </Card>
</template>
