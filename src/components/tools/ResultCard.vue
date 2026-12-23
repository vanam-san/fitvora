<script setup lang="ts">
/** The answer of a calculator, read out when it changes. `hint` says what is still needed. */
defineProps<{ title: string; value: string | null; hint: string }>()
</script>

<template>
  <div class="bg-card space-y-1 rounded-lg border p-4" aria-live="polite">
    <p class="text-muted-foreground text-sm">{{ title }}</p>
    <template v-if="value !== null">
      <p class="text-3xl font-semibold tracking-tight tabular-nums">{{ value }}</p>
      <slot />
    </template>
    <p v-else class="text-sm">{{ hint }}</p>
  </div>
</template>
