<script setup lang="ts">
import { computed, useId } from 'vue'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import SetField from '@/components/workout/SetField.vue'
import { feetAndInches, fromFeetAndInches } from '@/lib/energy'
import { formatPlain, parseDecimal } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

/** A height kept in centimetres. People who weigh in pounds choose feet and inches. */
defineProps<{ small?: boolean }>()
const model = defineModel<number | null>({ required: true })
const MIN_CM = 50
const MAX_CM = 280

const prefs = useSettingsStore()
const id = useId()
const parse = (text: string) => {
  const cm = parseDecimal(text)
  return cm !== null && cm >= MIN_CM && cm <= MAX_CM ? cm : null
}

const imperial = computed(() => prefs.settings.weightUnit === 'lb')
const feet = computed(() => (model.value === null ? null : feetAndInches(model.value)))
const setFeet = (value: number | undefined) => value !== undefined && (model.value = fromFeetAndInches(value, feet.value?.inches ?? 0))
const setInches = (value: number | undefined) => value !== undefined && (model.value = fromFeetAndInches(feet.value?.feet ?? 5, value))
</script>

<template>
  <fieldset v-if="imperial" class="min-w-0 space-y-1.5">
    <legend class="mb-1.5 font-medium" :class="small ? 'text-muted-foreground text-xs' : 'text-sm'">Height</legend>
    <div class="grid grid-cols-2 gap-2">
      <NativeSelect class="h-11 w-full" aria-label="Height, feet" :model-value="feet?.feet" @update:model-value="setFeet">
        <NativeSelectOption v-for="n in 7" :key="n" :value="n + 1">{{ n + 1 }} ft</NativeSelectOption>
      </NativeSelect>
      <NativeSelect class="h-11 w-full" aria-label="Height, inches" :model-value="feet?.inches" @update:model-value="setInches">
        <NativeSelectOption v-for="n in 12" :key="n" :value="n - 1">{{ n - 1 }} in</NativeSelectOption>
      </NativeSelect>
    </div>
  </fieldset>
  <div v-else class="min-w-0 space-y-1.5">
    <Label :for="id" :class="small && 'text-muted-foreground text-xs'">Height (cm)</Label>
    <SetField :id="id" v-model="model" label="Height (cm)" :format="(v) => formatPlain(v, prefs.locale)" :parse="parse" inputmode="decimal" placeholder="–" />
  </div>
</template>
