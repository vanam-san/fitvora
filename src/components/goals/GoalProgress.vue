<script setup lang="ts">
import { Progress } from '@/components/ui/progress'

/** How far a goal is: its name, `80 kg / 100 kg` and a bar. */
defineProps<{ label: string; text: string; percent: number }>()
</script>

<template>
  <div class="min-w-0 space-y-1.5 text-sm">
    <p class="flex flex-wrap justify-between gap-x-3">
      <span class="min-w-0 break-words">{{ label }}</span>
      <span class="text-muted-foreground tabular-nums">{{ text }}</span>
    </p>
    <Progress :model-value="percent" :aria-label="`${label}: ${percent}% of the goal`" />
  </div>
</template>
