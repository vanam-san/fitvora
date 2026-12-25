<script setup lang="ts">
import { computed, useId } from 'vue'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { useMeasureText } from '@/composables/useMeasureText'

/** A labelled value, typed in the chosen unit and kept in the stored one. */
const props = defineProps<{ label: string; unit: string }>()
const model = defineModel<number | null>({ required: true })
const id = useId()
const measure = useMeasureText()
const text = computed(() => measure(props.unit))
const full = computed(() => `${props.label} (${text.value.unit})`)
</script>

<template>
  <div class="min-w-0 space-y-1.5">
    <Label :for="id" class="leading-snug wrap-anywhere">{{ full }}</Label>
    <SetField :id="id" v-model="model" :label="full" :format="text.format" :parse="text.parse" inputmode="decimal" placeholder="–" />
  </div>
</template>
