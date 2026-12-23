<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { SelectGroup, SelectLabel } from "@/components/ui/select"

const props = defineProps<{ label: string, class?: HTMLAttributes["class"] }>()
</script>

<template>
  <SelectGroup :class="props.class">
    <SelectLabel>{{ label }}</SelectLabel>
    <slot />
  </SelectGroup>
</template>
