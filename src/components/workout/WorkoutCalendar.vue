<script setup lang="ts">
import type { DateValue } from '@internationalized/date'
import { ChevronLeftIcon, ChevronRightIcon } from '@lucide/vue'
import { CalendarRoot } from 'reka-ui'
import { computed, shallowRef, watch } from 'vue'
import { Button } from '@/components/ui/button'
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
} from '@/components/ui/calendar'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useStatTexts } from '@/composables/useStatTexts'
import { dayToDate, fromDateValue, localDay, toCalendarDate } from '@/lib/dates'
import { formatDate, formatNumber } from '@/lib/format'
import { useSettingsStore } from '@/stores/settings'
import type { PlanDate, WorkoutSummary } from '@/types/training'

/**
 * A month of workouts: a filled dot for each one done, an outlined dot for each one still to do.
 * The steps of a day stand under its number, bold when they reached the goal.
 */
const props = defineProps<{
  today: string
  workouts: WorkoutSummary[]
  planDays: PlanDate[]
  /** Steps by day; days without any are left out. */
  steps: ReadonlyMap<string, number>
  stepGoal: number | null
}>()
/** The chosen day, `YYYY-MM-DD`. Its month is the one shown. */
const day = defineModel<string>('day', { required: true })
const prefs = useSettingsStore()
const texts = useStatTexts()

const MAX_DOTS = 3
const selected = computed(() => toCalendarDate(dayToDate(day.value)))
/** Moves with the arrow keys before the chosen day follows. */
const shown = shallowRef<DateValue>(selected.value)
watch(selected, (value) => (shown.value = value))

const month = computed(() => localDay(fromDateValue(shown.value)).slice(0, 7))
/** Another month opens on today, or on its first day. */
function showMonth(next: string) {
  if (next !== day.value.slice(0, 7)) day.value = props.today.startsWith(next) ? props.today : `${next}-01`
}
watch(month, showMonth)

const step = (by: 1 | -1) => (shown.value = shown.value.set({ day: 1 }).add({ months: by }))
const months = computed(() => Array.from({ length: 12 }, (_, i) => formatDate(new Date(2024, i, 1), { month: 'short' })))
const years = computed(() => {
  const now = Number(props.today.slice(0, 4))
  const first = Math.min(now - 20, shown.value.year)
  return Array.from({ length: Math.max(now + 2, shown.value.year) - first + 1 }, (_, i) => first + i)
})
const pick = (value: number | undefined, part: 'month' | 'year') => (shown.value = shown.value.set({ day: 1, [part]: value }))

interface Mark {
  key: string
  colour: string | null
  done: boolean
}
const marks = computed(() => {
  const byDay = new Map<string, Mark[]>()
  const add = (date: string, mark: Mark) => byDay.set(date, [...(byDay.get(date) ?? []), mark])
  for (const w of props.workouts) add(w.date, { key: `w${w.id}`, colour: w.colour, done: w.status !== 'planned' })
  for (const d of props.planDays) add(d.date, { key: 'plan', colour: d.colour, done: false })
  return byDay
})
const marksOn = (date: DateValue) => marks.value.get(date.toString()) ?? []

const stepsOn = (date: DateValue) => props.steps.get(date.toString()) ?? 0
const reached = (date: DateValue) => props.stepGoal !== null && stepsOn(date) >= props.stepGoal

function label(date: DateValue) {
  const all = marksOn(date)
  const done = all.filter((m) => m.done).length
  const steps = stepsOn(date)
  const facts = [
    formatDate(fromDateValue(date), { dateStyle: 'full' }),
    done && `${done} ${done === 1 ? 'workout' : 'workouts'}`,
    all.length > done && `${all.length - done} planned`,
    steps > 0 && texts.steps.text(steps),
    steps > 0 && reached(date) && 'step goal reached',
  ]
  return facts.filter(Boolean).join(', ')
}
</script>

<template>
  <CalendarRoot
    v-slot="{ grid, weekDays }"
    v-model:placeholder="shown"
    :model-value="selected"
    :week-starts-on="prefs.settings.weekStartsOn"
    :locale="prefs.locale"
    fixed-weeks
    prevent-deselect
    weekday-format="short"
    calendar-label="Workouts"
    data-slot="calendar"
    @update:model-value="(v: DateValue | undefined) => v && (day = v.toString())"
  >
    <div class="flex items-center gap-1">
      <Button variant="ghost" size="icon" class="size-11 shrink-0" aria-label="Previous month" @click="step(-1)"><ChevronLeftIcon /></Button>
      <!-- The names stay whole on narrow phones with large text. -->
      <div class="flex min-w-0 flex-1 flex-wrap justify-center gap-1 *:shrink-0">
        <NativeSelect class="h-11 gap-1 px-2 font-medium" aria-label="Month" :model-value="shown.month" @update:model-value="(v) => pick(v, 'month')">
          <NativeSelectOption v-for="(name, i) in months" :key="i" :value="i + 1">{{ name }}</NativeSelectOption>
        </NativeSelect>
        <NativeSelect class="h-11 gap-1 px-2 font-medium" aria-label="Year" :model-value="shown.year" @update:model-value="(v) => pick(v, 'year')">
          <NativeSelectOption v-for="y in years" :key="y" :value="y">{{ y }}</NativeSelectOption>
        </NativeSelect>
      </div>
      <Button variant="ghost" size="icon" class="size-11 shrink-0" aria-label="Next month" @click="step(1)"><ChevronRightIcon /></Button>
    </div>
    <CalendarGrid v-for="m in grid" :key="m.value.toString()" class="mt-2">
      <CalendarGridHead>
        <CalendarGridRow><CalendarHeadCell v-for="d in weekDays" :key="d">{{ d }}</CalendarHeadCell></CalendarGridRow>
      </CalendarGridHead>
      <CalendarGridBody>
        <CalendarGridRow v-for="(week, i) in m.rows" :key="i">
          <CalendarCell v-for="date in week" :key="date.toString()" :date="date" class="min-w-0">
            <CalendarCellTrigger :day="date" :month="m.value" :aria-label="label(date)" class="group/day h-14 w-full flex-col gap-1">
              <span class="leading-none">{{ date.day }}</span>
              <!-- Drawn with CSS: the day stays the only text of the button, as in its label, which has the full count. -->
              <span
                class="h-2.5 text-[0.625rem] leading-none tabular-nums before:content-[attr(data-steps)] group-data-[selected]/day:text-current"
                :class="reached(date) ? 'text-primary font-bold' : 'text-muted-foreground'"
                :data-steps="stepsOn(date) ? formatNumber(stepsOn(date), true) : ''"
                aria-hidden="true"
              />
              <span class="flex h-2 items-center gap-0.5" aria-hidden="true">
                <!-- The ring keeps a dot visible on the chosen day. -->
                <span
                  v-for="mark in marksOn(date).slice(0, MAX_DOTS)"
                  :key="mark.key"
                  :data-mark="mark.done ? 'done' : 'planned'"
                  class="bg-background ring-background size-2 rounded-full border-2 ring-1"
                  :class="!mark.colour && 'border-muted-foreground'"
                  :style="{ borderColor: mark.colour ?? undefined, backgroundColor: mark.done ? (mark.colour ?? 'var(--muted-foreground)') : undefined }"
                />
              </span>
            </CalendarCellTrigger>
          </CalendarCell>
        </CalendarGridRow>
      </CalendarGridBody>
    </CalendarGrid>
  </CalendarRoot>
</template>
