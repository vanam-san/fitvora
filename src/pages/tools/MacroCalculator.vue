<script setup lang="ts">
import { computed, onMounted } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import CountField from '@/components/forms/CountField.vue'
import ResultCard from '@/components/tools/ResultCard.vue'
import { useEnergy } from '@/composables/useEnergy'
import { orKnown, useKnownBody } from '@/composables/useKnownBody'
import { useQueryChoice } from '@/composables/useQueryChoice'
import { useQueryNumber } from '@/composables/useQueryNumber'
import { formatNumber } from '@/lib/format'
import { MACRO_SPLITS, macroGrams, type MacroSplit } from '@/lib/macros'
import { useGoalsStore } from '@/stores/goals'

const OPTIONS = [...MACRO_SPLITS.map(({ value, label }) => ({ value, label })), { value: 'own' as const, label: 'Your own' }]

const goals = useGoalsStore()
const known = useKnownBody()
const { result } = useEnergy()
onMounted(goals.load)

/** The calorie goal, or else what the profile suggests. */
const suggested = () => goals.targets.calories ?? (result.value.status === 'ready' ? result.value.energy.goal : null)
const typed = orKnown(useQueryNumber('calories', { min: 1, max: 20_000 }), suggested)
const calories = computed({ get: () => (typed.value === null ? null : Math.round(typed.value)), set: (value) => (typed.value = value) })

const choice = useQueryChoice('split', OPTIONS, 'balanced')
const ownProtein = useQueryNumber('protein', { min: 0, max: 100 })
const ownFat = useQueryNumber('fat', { min: 0, max: 100 })
const protein = computed({ get: () => Math.round(ownProtein.value ?? 20), set: (value: number | null) => (ownProtein.value = value) })
const fat = computed({ get: () => Math.round(ownFat.value ?? 30), set: (value: number | null) => (ownFat.value = value) })
const split = computed<MacroSplit>(() => MACRO_SPLITS.find((s) => s.value === choice.value)?.split ?? { protein: protein.value, fat: fat.value })

const macros = computed(() => macroGrams(calories.value ?? 0, split.value))
const rows = computed(() =>
  macros.value && calories.value
    ? [
        { label: 'Protein', ...macros.value.protein },
        { label: 'Carbs', ...macros.value.carbohydrates },
        { label: 'Fat', ...macros.value.fat },
      ]
    : [],
)
const perKilogram = computed(() => (rows.value.length && known.kg.value ? Math.round((macros.value!.protein.grams / known.kg.value) * 10) / 10 : null))
</script>

<template>
  <div class="space-y-4">
    <CountField v-model="calories" label="Calories a day" :min="1" :max="20000" :step="50" :start="2000" optional placeholder="–" />
    <div class="space-y-1.5">
      <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">Split</p>
      <ChoiceGroup v-model="choice" label="Split" :options="OPTIONS" class="max-sm:grid-flow-row max-sm:grid-cols-2" />
    </div>
    <div v-if="choice === 'own'" class="grid grid-cols-2 gap-3">
      <CountField v-model="protein" label="Protein %" :min="0" :max="100" :step="5" />
      <CountField v-model="fat" label="Fat %" :min="0" :max="100" :step="5" />
    </div>
    <ResultCard
      title="Each day"
      :value="rows.length ? `${formatNumber(calories!)} kcal` : null"
      :hint="macros ? 'Enter the calories of a day.' : 'Protein and fat are more than 100% together.'"
    >
      <dl class="divide-y border-t text-sm">
        <div v-for="r in rows" :key="r.label" class="flex justify-between gap-3 py-2">
          <dt>{{ r.label }} <span class="text-muted-foreground tabular-nums">{{ r.percent }}%</span></dt>
          <dd class="font-medium tabular-nums">{{ formatNumber(r.grams) }} g</dd>
        </div>
      </dl>
      <p v-if="perKilogram" class="text-muted-foreground text-sm">The protein is {{ formatNumber(perKilogram) }} g for each kilogram you weigh.</p>
    </ResultCard>
    <p class="text-muted-foreground text-xs">A gram of protein or carbs has 4 kcal, a gram of fat 9. This does not change your goals. The ready-made splits are for adults.</p>
  </div>
</template>
