<script setup lang="ts">
import { useBarbell } from '@/composables/useBarbell'
import { PLATE_SIZES, type Load } from '@/lib/plates'
import { formatPlain } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

/** One way to load the bar: the total and the plates for each side. */
defineProps<{ title: string; load: Load }>()
const prefs = useSettingsStore()
const { unit, describe } = useBarbell()

/** Heavier plates are drawn taller. */
const height = (size: number) => `${35 + 65 * Math.sqrt(size / PLATE_SIZES[unit.value][0]!)}%`
</script>

<template>
  <div class="bg-card space-y-3 rounded-lg border p-4">
    <div>
      <p class="text-muted-foreground text-sm">{{ title }}</p>
      <p class="text-2xl font-semibold tracking-tight tabular-nums">{{ formatPlain(load.total, prefs.locale) }} {{ unit }}</p>
    </div>
    <div v-if="load.perSide.length && load.perSide.length <= 10" class="flex h-20 items-center" aria-hidden="true">
      <span class="bg-muted-foreground/50 h-2 w-6 shrink-0" />
      <span
        v-for="(size, i) in load.perSide"
        :key="i"
        class="bg-primary border-card w-4 shrink-0 rounded-sm border-x"
        :style="{ height: height(size) }"
      />
      <span class="bg-muted-foreground/50 h-2 w-6 shrink-0" />
    </div>
    <p class="text-sm">
      <span class="text-muted-foreground">Each side:</span> <span class="font-medium tabular-nums">{{ describe(load.perSide) }}</span>
    </p>
  </div>
</template>
