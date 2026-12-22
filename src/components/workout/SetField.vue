<script setup lang="ts">
import { computed, ref } from 'vue'
import { Input } from '@/components/ui/input'

/** One value of a set. What is typed counts at once; unreadable text is dropped on leaving. */
const props = defineProps<{
  label: string
  format: (value: number) => string
  /** The value for a text, or null when it is not valid. */
  parse: (text: string) => number | null
  inputmode: 'decimal' | 'numeric'
  placeholder?: string
}>()
const model = defineModel<number | null>({ required: true })

/** The text while the field is being edited. */
const typed = ref<string | null>(null)
const shown = computed(() => typed.value ?? (model.value === null ? '' : props.format(model.value)))
const invalid = computed(() => !!typed.value?.trim() && props.parse(typed.value) === null)

function update(value: string | number) {
  const text = String(value)
  if (text === shown.value) return
  typed.value = text
  if (!text.trim()) model.value = null
  else model.value = props.parse(text) ?? model.value
}
</script>

<template>
  <Input
    :model-value="shown"
    :aria-label="label"
    :aria-invalid="invalid || undefined"
    :inputmode="inputmode"
    :placeholder="placeholder"
    autocomplete="off"
    class="h-11 px-1 text-center tabular-nums"
    @update:model-value="update"
    @focus="(e: FocusEvent) => (e.target as HTMLInputElement).select()"
    @blur="typed = null"
  />
</template>
