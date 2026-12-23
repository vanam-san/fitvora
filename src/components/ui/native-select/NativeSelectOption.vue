<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { SelectItem } from "@/components/ui/select"

const props = defineProps<{ value: string | number, disabled?: boolean, class?: HTMLAttributes["class"] }>()
</script>

<template>
  <SelectItem :value="value" :disabled="disabled" :class="['min-h-11', props.class]">
    <slot />
  </SelectItem>
</template>
