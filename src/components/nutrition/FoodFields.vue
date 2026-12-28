<script setup lang="ts">
import { useId } from 'vue'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { NUTRIENTS, parseNutrient, type FoodForm } from '@/lib/nutrition'
import { formatPlain } from '@/lib/units'
import { useSettingsStore } from '@/stores/settings'

/** Name, serving and the nutrients of one serving. */
const form = defineModel<FoodForm>({ required: true })
const id = useId()
const prefs = useSettingsStore()
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-1.5">
      <Label :for="`${id}-name`">Name</Label>
      <Input :id="`${id}-name`" v-model="form.name" class="h-11" maxlength="120" required autocomplete="off" />
    </div>
    <div class="space-y-1.5">
      <Label :for="`${id}-serving`">One serving is</Label>
      <Input :id="`${id}-serving`" v-model="form.serving" class="h-11" maxlength="120" placeholder="100 g, 1 slice, 250 ml…" autocomplete="off" />
    </div>
    <fieldset>
      <legend class="mb-2 text-sm font-medium">In one serving</legend>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div v-for="n in NUTRIENTS" :key="n.key" class="min-w-0 space-y-1.5 max-sm:first:col-span-2">
          <Label :for="`${id}-${n.key}`" class="text-muted-foreground text-xs">{{ n.label }} ({{ n.unit }})</Label>
          <SetField
            :id="`${id}-${n.key}`"
            v-model="form[n.key]"
            :label="`${n.label} (${n.unit})`"
            :format="(v) => formatPlain(v, prefs.locale)"
            :parse="(t) => parseNutrient(t, n.max)"
            inputmode="decimal"
            placeholder="0"
          />
        </div>
      </div>
    </fieldset>
  </div>
</template>
