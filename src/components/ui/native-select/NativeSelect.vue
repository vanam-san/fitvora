<script setup lang="ts" generic="T extends string | number">
import type { HTMLAttributes } from "vue"
import { ChevronDownIcon } from "@lucide/vue"
import { cn } from "cn"
import { SelectIcon, SelectRoot, SelectTrigger, SelectValue } from "reka-ui"
import { SelectContent } from "@/components/ui/select"

/**
 * A drop-down drawn by the app instead of Android's system picker: it opens as a short,
 * scrollable list next to the field rather than a dialog over the whole screen. `id`, `aria-*`
 * and `class` go to the field. Options are `NativeSelectOption`, groups `NativeSelectOptGroup`.
 */
defineOptions({
  inheritAttrs: false,
})

const props = defineProps<{ disabled?: boolean, placeholder?: string, class?: HTMLAttributes["class"] }>()
const model = defineModel<T>()
</script>

<template>
  <SelectRoot :model-value="model" :disabled="disabled" @update:model-value="(v) => (model = v as T)">
    <SelectTrigger
      v-bind="$attrs"
      data-slot="native-select"
      :class="cn(
        'border-input data-[placeholder]:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50 flex h-9 w-fit min-w-0 items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3',
        'aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive',
        props.class,
      )"
    >
      <SelectValue class="min-w-0 truncate" :placeholder="placeholder" />
      <SelectIcon as-child>
        <ChevronDownIcon class="text-muted-foreground size-4 shrink-0 opacity-50" aria-hidden="true" />
      </SelectIcon>
    </SelectTrigger>
    <SelectContent>
      <slot />
    </SelectContent>
  </SelectRoot>
</template>
