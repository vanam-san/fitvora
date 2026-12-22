<script setup lang="ts">
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ONE_REP_MAX_FORMULAS, type OneRepMaxFormula } from '@/lib/oneRepMax'
import { useSettingsStore } from '@/stores/settings'

/** The 1RM formula setting. */
defineOptions({ inheritAttrs: false })
defineProps<{ id: string }>()
const store = useSettingsStore()
</script>

<template>
  <Select :model-value="store.settings.oneRepMaxFormula" @update:model-value="(v) => (store.settings.oneRepMaxFormula = v as OneRepMaxFormula)">
    <SelectTrigger :id="id" v-bind="$attrs"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem v-for="f in ONE_REP_MAX_FORMULAS" :key="f.id" :value="f.id">{{ f.label }}</SelectItem></SelectContent>
  </Select>
</template>
