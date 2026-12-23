<script setup lang="ts">
import { computed } from 'vue'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatDate } from '@/lib/format'
import { useSettingsStore } from '@/stores/settings'

/** A time of day as `HH:MM`, chosen from two in-app lists instead of Android's clock dialog. */
defineProps<{ label: string; id?: string }>()
const model = defineModel<string>({ required: true })
const prefs = useSettingsStore()

const two = (n: number) => String(n).padStart(2, '0')
const part = (index: 0 | 1) =>
  computed({
    get: () => Number(model.value.split(':')[index]),
    set: (value: number) => {
      const parts = model.value.split(':')
      parts[index] = two(value)
      model.value = parts.join(':')
    },
  })
const hour = part(0)
const minute = part(1)
const hours = computed(() =>
  Array.from({ length: 24 }, (_, h) => (prefs.settings.timeFormat === '24h' ? two(h) : formatDate(new Date(2024, 0, 1, h), { hour: 'numeric', hour12: true }))),
)
</script>

<template>
  <div role="group" :aria-label="label" class="flex shrink-0 items-center gap-1">
    <NativeSelect :id="id" v-model="hour" :aria-label="`${label}, hour`" class="h-11 tabular-nums">
      <NativeSelectOption v-for="(text, h) in hours" :key="h" :value="h">{{ text }}</NativeSelectOption>
    </NativeSelect>
    <span aria-hidden="true">:</span>
    <NativeSelect v-model="minute" :aria-label="`${label}, minutes`" class="h-11 tabular-nums">
      <NativeSelectOption v-for="m in 60" :key="m" :value="m - 1">{{ two(m - 1) }}</NativeSelectOption>
    </NativeSelect>
  </div>
</template>
