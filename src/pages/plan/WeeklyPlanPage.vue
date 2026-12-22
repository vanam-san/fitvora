<script setup lang="ts">
import { CalendarRangeIcon, EllipsisVerticalIcon, PlusIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { toast } from 'vue-sonner'
import DatePicker from '@/components/forms/DatePicker.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useNativeAction } from '@/composables/useNativeAction'
import { useUnsavedGuard } from '@/composables/useUnsavedGuard'
import { isTime } from '@/config/settings'
import { WEEKDAYS, dayToDate, localDay } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { allowNotifications, remindersBlocked, remindersSupported } from '@/services/reminders'
import { usePlanStore } from '@/stores/plan'
import { useRoutinesStore } from '@/stores/routines'
import { useSettingsStore } from '@/stores/settings'
import type { WeeklyPlan } from '@/types/training'

const store = usePlanStore()
const routines = useRoutinesStore()
const prefs = useSettingsStore()
const { busy, run } = useNativeAction()

const enabled = ref(false)
const start = ref<Date | undefined>()
/** Routine id for each ISO weekday; a missing one is a rest day. */
const days = ref<Record<number, number>>({})

const draft = computed<WeeklyPlan>(() => ({
  startsOn: enabled.value ? localDay(start.value) : null,
  days: WEEKDAYS.flatMap(({ value }) => (days.value[value] ? [{ weekday: value, routineId: days.value[value] }] : [])),
}))
const dirty = computed(() => store.status === 'ready' && JSON.stringify(draft.value) !== JSON.stringify(store.plan))

function reset() {
  enabled.value = store.plan.startsOn !== null
  start.value = dayToDate(store.plan.startsOn ?? localDay())
  days.value = Object.fromEntries(store.plan.days.map((d) => [d.weekday, d.routineId]))
}
async function load() {
  await Promise.all([store.load(), routines.load()])
  reset()
}
onMounted(load)
useUnsavedGuard(() => dirty.value)

const status = computed(() => (store.status === 'ready' ? routines.status : store.status))

function setDay(weekday: number, value: string) {
  const { [weekday]: _, ...rest } = days.value
  days.value = value === 'rest' ? rest : { ...rest, [weekday]: Number(value) }
  // The first routine someone plans is meant to count.
  if (value !== 'rest' && !store.plan.days.length) enabled.value = true
}

const save = () =>
  run('Saving the plan', async () => {
    await store.save(draft.value)
    reset()
    toast.success('Plan saved')
  })

const reminders = remindersSupported()
const refused = ref(false)
async function setReminder(on: boolean) {
  refused.value = false
  if (on) {
    const allowed = await run('Turning the reminder on', allowNotifications)
    refused.value = allowed === false
    if (!allowed) return
  }
  prefs.settings.planReminder = on
}
function setTime(value: string | number) {
  if (isTime(value)) prefs.settings.planReminderTime = value
}
</script>

<template>
  <div class="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Weekly plan" description="A routine or a rest day for each weekday, repeating every week." :icon="CalendarRangeIcon" />

    <DataState :status="status" :error="store.error ?? routines.error" @retry="load">
      <Card>
        <CardHeader>
          <CardTitle class="text-base">Every week</CardTitle>
          <CardDescription v-if="!routines.routines.length">Create a routine first, then give it a day.</CardDescription>
        </CardHeader>
        <CardContent class="space-y-5">
          <div class="flex items-center justify-between gap-4">
            <Label for="plan-on">Use this plan</Label>
            <Switch id="plan-on" v-model="enabled" />
          </div>
          <ul class="space-y-2">
            <li v-for="d in WEEKDAYS" :key="d.value" class="flex items-center gap-3">
              <Label :for="`day-${d.value}`" class="w-24 shrink-0">{{ d.label }}</Label>
              <Select :model-value="String(days[d.value] ?? 'rest')" @update:model-value="(v) => setDay(d.value, String(v))">
                <SelectTrigger :id="`day-${d.value}`" class="min-h-11 w-full min-w-0 flex-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rest">Rest day</SelectItem>
                  <SelectItem v-for="r in routines.routines" :key="r.id" :value="String(r.id)">{{ r.name }}</SelectItem>
                </SelectContent>
              </Select>
            </li>
          </ul>
          <div v-if="enabled" class="flex items-center gap-3">
            <Label for="plan-start" class="w-24 shrink-0">Starts on</Label>
            <div class="min-w-0 flex-1 [&_button]:h-11"><DatePicker id="plan-start" :model-value="start" @update:model-value="(d) => d && (start = d)" /></div>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button class="h-11" :disabled="busy || !dirty" @click="save">Save plan</Button>
            <Button variant="outline" class="h-11" as-child><RouterLink to="/routines/new"><PlusIcon /> New routine</RouterLink></Button>
          </div>
        </CardContent>
      </Card>

      <Card v-if="store.plan.startsOn">
        <CardHeader>
          <CardTitle class="text-base">Next 14 days</CardTitle>
          <CardDescription>{{ dirty ? 'Save the plan to see its new days here.' : 'Swap or skip a single day; the plan stays the same.' }}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul class="divide-y rounded-lg border">
            <li v-for="d in store.upcoming" :key="d.date" class="flex min-h-12 items-center gap-3 pl-3 text-sm">
              <span class="w-24 shrink-0 tabular-nums">{{ formatDay(dayToDate(d.date)) }}</span>
              <ColourDot v-if="d.routineId" :colour="d.colour" />
              <span class="min-w-0 flex-1 break-words" :class="!d.routineId && 'text-muted-foreground'">
                {{ d.routineName ?? (d.change === 'skip' ? `Skipped: ${d.plannedName}` : 'Rest day') }}
              </span>
              <Badge v-if="d.change === 'swap'" variant="secondary">Swapped</Badge>
              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button variant="ghost" size="icon" class="size-12 shrink-0" :disabled="busy" :aria-label="`Change ${formatDay(dayToDate(d.date))}`"><EllipsisVerticalIcon /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" class="max-w-72 [&_[role=menuitem]]:min-h-11">
                  <DropdownMenuItem v-if="d.change" @select="run('Undoing the change', () => store.undo(d.date))">Undo change</DropdownMenuItem>
                  <DropdownMenuItem v-if="d.routineId" @select="run('Skipping the day', () => store.skip(d.date))">Skip this day</DropdownMenuItem>
                  <DropdownMenuSeparator v-if="d.change || d.routineId" />
                  <DropdownMenuLabel>Do another routine</DropdownMenuLabel>
                  <DropdownMenuItem
                    v-for="r in routines.routines.filter((r) => r.id !== d.routineId)"
                    :key="r.id"
                    @select="run('Swapping the day', () => store.swap(d.date, r.id))"
                  >
                    {{ r.name }}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card v-if="reminders">
        <CardHeader>
          <CardTitle class="text-base">Reminder</CardTitle>
          <CardDescription>A notification on training days. Android may show it up to an hour late.</CardDescription>
        </CardHeader>
        <CardContent class="space-y-5">
          <div class="flex items-center justify-between gap-4">
            <Label for="plan-reminder">Remind me on training days</Label>
            <Switch id="plan-reminder" :model-value="prefs.settings.planReminder" @update:model-value="setReminder" />
          </div>
          <div v-if="prefs.settings.planReminder" class="flex items-center justify-between gap-4">
            <Label for="plan-time">Time</Label>
            <Input id="plan-time" type="time" class="h-11 w-32" required :model-value="prefs.settings.planReminderTime" @update:model-value="setTime" />
          </div>
          <p v-if="refused || remindersBlocked" role="alert" class="text-destructive text-sm">
            Notifications are turned off for Fitvora. Allow them in the phone's settings to get reminders.
          </p>
        </CardContent>
      </Card>
    </DataState>
  </div>
</template>
