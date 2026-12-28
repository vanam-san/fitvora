<script setup lang="ts">
import { NUTRIENTS, formatNutrient } from '@/lib/nutrition'
import type { Nutrients } from '@/types/nutrition'

defineProps<{ total: Nutrients }>()
</script>

<template>
  <dl class="bg-card grid grid-cols-2 gap-x-3 gap-y-4 rounded-lg border p-4 sm:grid-cols-5">
    <div v-for="n in NUTRIENTS" :key="n.key" class="min-w-0 max-sm:first:col-span-2">
      <dt class="text-muted-foreground text-xs">{{ n.label }}</dt>
      <dd class="text-xl font-semibold break-words tabular-nums">
        {{ formatNutrient(n.key, total[n.key]) }} <span class="text-muted-foreground text-sm font-normal">{{ n.unit }}</span>
      </dd>
    </div>
  </dl>
</template>
