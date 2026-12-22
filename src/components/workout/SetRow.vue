<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EllipsisVerticalIcon, StickyNoteIcon, XIcon } from '@lucide/vue'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import type { SetItem } from '@/composables/useWorkoutEditor'
import { hasReps } from '@/lib/exercises'
import { fromKilograms, fromMetres, parseDecimal, toKilograms, toMetres } from '@/lib/units'
import { MISSING_RESULT, hasResult } from '@/lib/workout'
import { useSettingsStore } from '@/stores/settings'
import type { ExerciseType } from '@/types/training'
import { formatDuration, parseDuration } from '@/utils/time'
import SetField from './SetField.vue'

const props = defineProps<{ index: number; count: number; exerciseName: string; type: ExerciseType }>()
const emit = defineEmits<{ done: []; settle: []; move: [by: -1 | 1]; remove: [] }>()
const set = defineModel<SetItem>({ required: true })
const prefs = useSettingsStore()

const title = computed(() => `${props.exerciseName}, set ${props.index + 1}`)
const noteOpen = ref(false)

const plain = (value: number) =>
  new Intl.NumberFormat(prefs.locale, { maximumFractionDigits: 2, useGrouping: false }).format(value)
const within = (value: number | null, max: number) => (value !== null && value <= max ? value : null)
const weight = {
  format: (kg: number) => plain(fromKilograms(kg, prefs.settings.weightUnit)),
  parse: (text: string) => {
    const value = parseDecimal(text)
    return value === null ? null : within(toKilograms(value, prefs.settings.weightUnit), 2000)
  },
}
const distance = {
  format: (m: number) => plain(fromMetres(m, prefs.settings.distanceUnit)),
  parse: (text: string) => {
    const value = parseDecimal(text)
    return value === null ? null : within(toMetres(value, prefs.settings.distanceUnit), 1_000_000)
  },
}
const reps = { format: String, parse: (text: string) => (/^\d{1,4}$/.test(text.trim()) ? Number(text) : null) }
const time = { format: formatDuration, parse: (text: string) => within(parseDuration(text), 604_800) }

function toggle() {
  if (!set.value.done && !hasResult(set.value)) {
    toast.info(MISSING_RESULT[props.type])
    return
  }
  set.value.done = !set.value.done
  if (set.value.done) emit('done')
}
</script>

<template>
  <li class="space-y-1.5" @focusout="emit('settle')">
    <div class="-mx-1 flex items-center gap-1.5 rounded-md px-1" :class="set.done && 'bg-success/10'">
      <span class="text-muted-foreground w-5 shrink-0 text-center text-sm tabular-nums">{{ index + 1 }}</span>
      <SetField
        v-if="type === 'weight_reps'"
        v-model="set.weightKg"
        :label="`${title}, weight in ${prefs.settings.weightUnit}`"
        :format="weight.format"
        :parse="weight.parse"
        inputmode="decimal"
        placeholder="–"
      />
      <SetField v-if="hasReps(type)" v-model="set.reps" :label="`${title}, reps`" :format="reps.format" :parse="reps.parse" inputmode="numeric" placeholder="–" />
      <SetField
        v-if="type === 'distance_time'"
        v-model="set.distanceM"
        :label="`${title}, distance in ${prefs.settings.distanceUnit}`"
        :format="distance.format"
        :parse="distance.parse"
        inputmode="decimal"
        placeholder="–"
      />
      <SetField v-if="!hasReps(type)" v-model="set.durationSeconds" :label="`${title}, time in minutes and seconds`" :format="time.format" :parse="time.parse" inputmode="numeric" placeholder="0:00" />
      <Button
        type="button"
        size="icon"
        class="size-11 shrink-0"
        :variant="set.done ? 'default' : 'outline'"
        :aria-label="`${title} done`"
        :aria-pressed="set.done"
        @click="toggle"
      >
        <CheckIcon :class="!set.done && 'text-muted-foreground'" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button type="button" variant="ghost" size="icon" class="-mr-2 h-11 w-9 shrink-0" :aria-label="`More for ${title}`"><EllipsisVerticalIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
          <DropdownMenuItem v-if="!set.notes && !noteOpen" @select="noteOpen = true"><StickyNoteIcon /> Add note</DropdownMenuItem>
          <DropdownMenuItem :disabled="index === 0" @select="emit('move', -1)"><ArrowUpIcon /> Move up</DropdownMenuItem>
          <DropdownMenuItem :disabled="index === count - 1" @select="emit('move', 1)"><ArrowDownIcon /> Move down</DropdownMenuItem>
          <DropdownMenuItem @select="emit('remove')"><XIcon /> Remove set</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <Input v-if="set.notes || noteOpen" v-model="set.notes" class="ml-6 h-11 w-[calc(100%-1.5rem)]" maxlength="1000" placeholder="Note" :aria-label="`${title}, note`" @focus="noteOpen = true" />
  </li>
</template>
