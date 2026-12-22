<script setup lang="ts">
import { ChevronRightIcon } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CountField from '@/components/forms/CountField.vue'
import WeightField from '@/components/forms/WeightField.vue'
import { useBarbell } from '@/composables/useBarbell'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { nearestLoad } from '@/lib/plates'
import { displayWeight, formatPlain, toKilograms } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

const prefs = useSettingsStore()
const { unit, plates, loads, describe } = useBarbell()
const weight = useQueryNumber('weight', { min: 0, max: 4000 })
const percent = useQueryNumber('percent', { min: 1, max: 150 })

/** 100% down to 40% in steps of 5. */
const STEPS = Array.from({ length: 13 }, (_, i) => 100 - i * 5)
const show = (value: number) => `${formatPlain(value, prefs.locale)} ${unit.value}`

const rows = computed(() => {
  if (!weight.value) return []
  const percents = new Set(percent.value === null ? STEPS : [...STEPS, percent.value])
  return [...percents]
    .sort((a, b) => b - a)
    .map((p) => {
      const exact = displayWeight((weight.value! * p) / 100, unit.value)
      const found = loads(exact)
      const load = plates.value.length && found.below ? nearestLoad(exact, found) : null
      return {
        percent: p,
        exact: show(exact),
        load: load && { total: show(load.total), plates: describe(load.perSide), kg: toKilograms(load.total, unit.value) },
      }
    })
})
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <WeightField v-model="weight" label="1RM or working weight" />
      <CountField v-model="percent" label="Your own %" :min="1" :max="150" :step="5" :start="75" optional placeholder="–" />
    </div>

    <p v-if="!rows.length" class="bg-card rounded-lg border p-4 text-sm">Enter a weight to see its percentages.</p>
    <template v-else>
      <p class="text-muted-foreground text-sm">
        <template v-if="plates.length">The weight on the right is the closest you can load. Tap it to see the plates.</template>
        <template v-else>No plates are selected, so only exact weights are shown.</template>
        <RouterLink to="/tools/plate-calculator" class="text-foreground ml-1 inline-block py-1 underline underline-offset-4">Change bar and plates</RouterLink>
      </p>
      <ul class="divide-y rounded-lg border">
        <li v-for="r in rows" :key="r.percent" :class="r.percent === percent && 'bg-accent'">
          <component
            :is="r.load ? RouterLink : 'div'"
            v-bind="r.load ? { to: { path: '/tools/plate-calculator', query: { weight: r.load.kg } } } : {}"
            class="focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"
            :class="r.load && 'hover:bg-accent/40'"
          >
            <span class="w-12 shrink-0 font-medium tabular-nums">{{ r.percent }}%</span>
            <span class="text-muted-foreground min-w-0 flex-1 tabular-nums">{{ r.exact }}</span>
            <span v-if="r.load" class="min-w-0 flex-[2] text-right">
              <span class="block font-medium tabular-nums">{{ r.load.total }}</span>
              <span class="text-muted-foreground block text-xs tabular-nums">{{ r.load.plates }}</span>
            </span>
            <span v-else-if="plates.length" class="text-muted-foreground flex-[2] text-right text-xs">Lighter than the bar</span>
            <ChevronRightIcon v-if="r.load" class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          </component>
        </li>
      </ul>
    </template>
  </div>
</template>
