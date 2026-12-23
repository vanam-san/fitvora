<script setup lang="ts">
import { computed, useId } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import ResultCard from '@/components/tools/ResultCard.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { useQueryChoice } from '@/composables/useQueryChoice'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { useUnitText } from '@/composables/useUnitText'
import { RACES, predictTime, solveRun } from '@/lib/pace'
import { formatDistance, formatPlain, fromMetres, toMetres } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'
import { formatDuration, parseDuration } from '@/utils/time'

const PARTS = [
  { value: 'pace', label: 'Pace' },
  { value: 'time', label: 'Time' },
  { value: 'distance', label: 'Distance' },
] as const
const MAX_SECONDS = 604_800

const prefs = useSettingsStore()
const { distance } = useUnitText()
const id = useId()
const unit = computed(() => prefs.settings.distanceUnit)
/** Metres in one kilometre or mile. */
const one = computed(() => toMetres(1, unit.value))

const find = useQueryChoice('find', PARTS, 'pace')
const metres = useQueryNumber('distance', { min: 0, max: 1_000_000 })
const seconds = useQueryNumber('time', { min: 1, max: MAX_SECONDS })
const pace = useQueryNumber('pace', { min: 0.01, max: 10 })

const parseTime = (text: string) => {
  const value = parseDuration(text)
  return value && value <= MAX_SECONDS ? value : null
}
const parsePace = (text: string) => {
  const value = parseTime(text)
  return value && value / one.value <= 10 && value / one.value >= 0.01 ? value / one.value : null
}
const paceText = (v: number) => `${formatDuration(v * one.value)} /${unit.value}`

const run = computed(() => solveRun(find.value, { metres: metres.value, seconds: seconds.value, pace: pace.value }))
const result = computed(() => {
  if (!run.value) return null
  if (find.value === 'pace') return paceText(run.value.pace)
  return find.value === 'time' ? formatDuration(run.value.seconds) : formatDistance(run.value.metres, unit.value, prefs.locale)
})
const speed = computed(() => (run.value ? `${formatPlain(fromMetres(3600 / run.value.pace, unit.value), prefs.locale)} ${unit.value === 'km' ? 'km/h' : 'mph'}` : ''))
const races = computed(() =>
  RACES.flatMap(({ label, metres: far }) => {
    const time = run.value && predictTime(run.value, far)
    return time ? [{ label, time: formatDuration(time), pace: paceText(time / far) }] : []
  }),
)
const hint = computed(() => ({ pace: 'Enter a distance and a time.', time: 'Enter a distance and a pace.', distance: 'Enter a time and a pace.' })[find.value])
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-1.5">
      <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">Work out</p>
      <ChoiceGroup v-model="find" label="Work out" :options="PARTS" />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div v-if="find !== 'distance'" class="min-w-0 space-y-1.5">
        <Label :for="`${id}-distance`" class="text-muted-foreground text-xs">Distance ({{ unit }})</Label>
        <SetField :id="`${id}-distance`" v-model="metres" :label="`Distance (${unit})`" :format="distance.format" :parse="distance.parse" inputmode="decimal" placeholder="–" />
      </div>
      <div v-if="find !== 'time'" class="min-w-0 space-y-1.5">
        <Label :for="`${id}-time`" class="text-muted-foreground text-xs">Time</Label>
        <SetField :id="`${id}-time`" v-model="seconds" label="Time" :format="formatDuration" :parse="parseTime" inputmode="numeric" placeholder="0:00:00" />
      </div>
      <div v-if="find !== 'pace'" class="min-w-0 space-y-1.5">
        <Label :for="`${id}-pace`" class="text-muted-foreground text-xs">Pace (min/{{ unit }})</Label>
        <SetField :id="`${id}-pace`" v-model="pace" :label="`Pace (min/${unit})`" :format="(v) => formatDuration(v * one)" :parse="parsePace" inputmode="numeric" placeholder="0:00" />
      </div>
    </div>
    <div v-if="find !== 'distance'" class="flex flex-wrap gap-2" role="group" aria-label="Race distances">
      <Button v-for="r in RACES" :key="r.label" variant="outline" class="h-11 grow" :aria-pressed="metres === r.metres" @click="metres = r.metres">{{ r.label }}</Button>
    </div>
    <p class="text-muted-foreground text-xs">Times can be typed without colons: 4530 is 45:30.</p>

    <ResultCard :title="PARTS.find((p) => p.value === find)!.label" :value="result" :hint="hint">
      <p class="text-muted-foreground text-sm">Speed: {{ speed }}</p>
    </ResultCard>

    <template v-if="races.length">
      <table class="w-full text-sm">
        <caption class="pb-1 text-left font-medium">Expected race times at this effort</caption>
        <thead class="text-muted-foreground text-xs">
          <tr class="border-b">
            <th scope="col" class="px-3 py-2 text-left font-medium">Race</th>
            <th scope="col" class="px-3 py-2 text-right font-medium">Time</th>
            <th scope="col" class="px-3 py-2 text-right font-medium">Pace</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in races" :key="r.label" class="border-b last:border-0">
            <th scope="row" class="px-3 py-2 text-left font-normal">{{ r.label }}</th>
            <td class="px-3 py-2 text-right tabular-nums">{{ r.time }}</td>
            <td class="px-3 py-2 text-right tabular-nums">{{ r.pace }}</td>
          </tr>
        </tbody>
      </table>
      <p class="text-muted-foreground text-xs">Estimates with Riegel’s formula, for a run at full effort. The marathon is often slower than this.</p>
    </template>
  </div>
</template>
