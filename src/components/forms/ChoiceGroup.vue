<script setup lang="ts" generic="T extends string">
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import type { Component } from 'vue'

/** A row of large buttons where exactly one is chosen. */
defineProps<{ label: string; options: readonly { value: T; label: string; icon?: Component }[] }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <RadioGroupRoot
    :model-value="model"
    :aria-label="label"
    orientation="horizontal"
    class="grid auto-cols-fr grid-flow-col gap-2"
    @update:model-value="(v) => (model = v as T)"
  >
    <RadioGroupItem
      v-for="o in options"
      :key="o.value"
      :value="o.value"
      class="hover:bg-accent focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:ring-primary/30 flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] data-[state=checked]:ring-2"
    >
      <component :is="o.icon" v-if="o.icon" class="size-4 shrink-0" />
      {{ o.label }}
    </RadioGroupItem>
  </RadioGroupRoot>
</template>
