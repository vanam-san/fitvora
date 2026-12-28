<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useNativeAction } from '@/composables/useNativeAction'
import { mealFood, nutrientText, servingsText, totalNutrients } from '@/lib/nutrition'
import { useMealsStore } from '@/stores/meals'
import { useSettingsStore } from '@/stores/settings'
import type { FoodEntry } from '@/types/nutrition'

/** Save foods that were logged on a day as one meal preset. */
const props = defineProps<{ entries: FoodEntry[] }>()
const open = defineModel<boolean>('open', { required: true })
const store = useMealsStore()
const prefs = useSettingsStore()
const { busy, run } = useNativeAction()
const id = useId()

const name = ref('')
const picked = ref<number[]>([])
const chosen = computed(() => props.entries.filter((e) => picked.value.includes(e.id)))
watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  picked.value = []
})

function toggle(entry: number) {
  picked.value = picked.value.includes(entry) ? picked.value.filter((p) => p !== entry) : [...picked.value, entry]
}

const save = () =>
  run('Saving the meal', async () => {
    await store.save(null, { name: name.value, foods: chosen.value.map(mealFood) })
    toast.success('Meal preset saved', { description: name.value.trim() })
    open.value = false
  })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>Save as meal preset</DialogTitle>
        <DialogDescription>Tick the foods that belong together.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="save">
        <div class="space-y-1.5">
          <Label :for="`${id}-name`">Name</Label>
          <Input :id="`${id}-name`" v-model="name" class="h-11" maxlength="120" placeholder="Usual breakfast" required autocomplete="off" />
        </div>
        <ul class="divide-y rounded-lg border" aria-label="Foods of this day">
          <li v-for="e in entries" :key="e.id">
            <label class="flex min-h-12 items-center gap-3 px-3 py-2 text-sm">
              <Checkbox :model-value="picked.includes(e.id)" @update:model-value="toggle(e.id)" />
              <span class="min-w-0 flex-1">
                <span class="block break-words">{{ e.name }}</span>
                <span class="text-muted-foreground block break-words">{{ servingsText(e, prefs.locale) }}</span>
              </span>
            </label>
          </li>
        </ul>
        <p class="text-sm" aria-live="polite"><span class="text-muted-foreground">Total:</span> {{ nutrientText(totalNutrients(chosen)) }}</p>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || !name.trim() || !chosen.length">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
