<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SearchInput from '@/components/forms/SearchInput.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { filterExercises } from '@/lib/exercises'
import { useExercisesStore } from '@/stores/exercises'
import type { HistoryFilter } from '@/types/training'

/** Choose one category or one exercise to show in the history. */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [filter: HistoryFilter] }>()
const store = useExercisesStore()

const search = ref('')
watch(open, (isOpen) => isOpen && (search.value = ''))
const categories = computed(() => {
  const text = search.value.trim().toLowerCase()
  return store.categories.filter((c) => c.name.toLowerCase().includes(text))
})
const exercises = computed(() => filterExercises(store.exercises, 'all', search.value))

function pick(filter: HistoryFilter) {
  emit('pick', filter)
  open.value = false
}
const row = 'hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px]'
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[80svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>Filter workouts</DialogTitle>
        <DialogDescription>Show only workouts with this category or exercise.</DialogDescription>
      </DialogHeader>
      <SearchInput v-model="search" class="h-11" placeholder="Search" aria-label="Search categories and exercises" />
      <div class="min-h-0 flex-1 space-y-4 overflow-y-auto">
        <section v-if="categories.length" aria-labelledby="filter-categories" class="space-y-2">
          <h3 id="filter-categories" class="text-muted-foreground text-sm font-medium">Categories</h3>
          <ul class="divide-y rounded-lg border">
            <li v-for="c in categories" :key="c.id">
              <button type="button" :class="row" @click="pick({ categoryId: c.id, exerciseId: null })"><ColourDot :colour="c.colour" /> {{ c.name }}</button>
            </li>
          </ul>
        </section>
        <section v-if="exercises.length" aria-labelledby="filter-exercises" class="space-y-2">
          <h3 id="filter-exercises" class="text-muted-foreground text-sm font-medium">Exercises</h3>
          <ul class="divide-y rounded-lg border">
            <li v-for="e in exercises" :key="e.id">
              <button type="button" :class="row" @click="pick({ categoryId: null, exerciseId: e.id })">
                <ColourDot :colour="store.categoryById.get(e.categoryId ?? 0)?.colour" /> <span class="min-w-0 break-words">{{ e.name }}</span>
              </button>
            </li>
          </ul>
        </section>
        <p v-if="!categories.length && !exercises.length" class="text-muted-foreground p-6 text-center text-sm">Nothing matches.</p>
      </div>
    </DialogContent>
  </Dialog>
</template>
