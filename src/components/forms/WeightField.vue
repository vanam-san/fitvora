<script setup lang="ts">
import { computed, useId } from 'vue'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { useUnitText } from '@/composables/useUnitText'
import { useSettingsStore } from '@/stores/settings'

/** A labelled weight, typed in the chosen unit and kept in kilograms. */
const props = defineProps<{ label: string }>()
const model = defineModel<number | null>({ required: true })
const id = useId()
const prefs = useSettingsStore()
const { weight } = useUnitText()
const text = computed(() => `${props.label} (${prefs.settings.weightUnit})`)
</script>

<template>
  <div class="min-w-0 space-y-1.5">
    <Label :for="id" class="text-muted-foreground text-xs">{{ text }}</Label>
    <SetField :id="id" v-model="model" :label="text" :format="weight.format" :parse="weight.parse" inputmode="decimal" placeholder="–" />
  </div>
</template>
