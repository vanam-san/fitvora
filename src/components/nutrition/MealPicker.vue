<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SearchInput from '@/components/forms/SearchInput.vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { foodNames, nutrientText, searchByName, totalNutrients } from '@/lib/nutrition'
import { useMealsStore } from '@/stores/meals'
import type { Meal } from '@/types/nutrition'

/** Choose one meal preset to log. */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [meal: Meal] }>()
const store = useMealsStore()
const search = ref('')
const shown = computed(() => searchByName(store.meals, search.value))
watch(open, (isOpen) => isOpen && (search.value = ''))

function pick(meal: Meal) {
  // Closing takes a moment; a second tap must not log the meal twice.
  if (!open.value) return
  open.value = false
  emit('pick', meal)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[80svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>Add a meal preset</DialogTitle>
        <DialogDescription>All of its foods are added to this day.</DialogDescription>
      </DialogHeader>
      <SearchInput v-model="search" class="h-11" placeholder="Search meals…" aria-label="Search meal presets" />
      <ul class="min-h-0 flex-1 divide-y overflow-y-auto rounded-lg border" aria-label="Meal presets">
        <li v-for="m in shown" :key="m.id">
          <button
            type="button"
            class="hover:bg-accent/40 focus-visible:ring-ring/50 min-h-14 w-full px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
            @click="pick(m)"
          >
            <span class="block font-medium break-words">{{ m.name }}</span>
            <span class="text-muted-foreground block break-words">{{ foodNames(m.foods) }}</span>
            <span class="text-muted-foreground block">{{ nutrientText(totalNutrients(m.foods)) }}</span>
          </button>
        </li>
        <li v-if="!shown.length" class="text-muted-foreground p-6 text-center text-sm">No meal presets match.</li>
      </ul>
    </DialogContent>
  </Dialog>
</template>
