<script setup lang="ts">
import { computed, useId } from 'vue'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { CM_PER_INCH } from '@/lib/energy'
import { formatPlain, parseDecimal } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

/** A tape measurement kept in centimetres, in inches for people who weigh in pounds. */
const props = defineProps<{ label: string; hint?: string }>()
const model = defineModel<number | null>({ required: true })
const MAX_CM = 300

const prefs = useSettingsStore()
const id = useId()
const unit = computed(() => (prefs.settings.weightUnit === 'lb' ? 'in' : 'cm'))
const size = computed(() => (unit.value === 'in' ? CM_PER_INCH : 1))
const text = computed(() => `${props.label} (${unit.value})`)
const format = (cm: number) => formatPlain(Math.round((cm / size.value) * 100) / 100, prefs.locale)
const parse = (typed: string) => {
  const value = parseDecimal(typed)
  return value && value * size.value <= MAX_CM ? value * size.value : null
}
</script>

<template>
  <div class="min-w-0 space-y-1.5">
    <Label :for="id" class="text-muted-foreground text-xs">{{ text }}</Label>
    <SetField :id="id" v-model="model" :label="text" :format="format" :parse="parse" inputmode="decimal" placeholder="–" :aria-describedby="hint ? `${id}-hint` : undefined" />
    <p v-if="hint" :id="`${id}-hint`" class="text-muted-foreground text-xs">{{ hint }}</p>
  </div>
</template>
