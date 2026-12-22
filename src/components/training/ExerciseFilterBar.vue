<script setup lang="ts">
import { StarIcon } from '@lucide/vue'
import SearchInput from '@/components/forms/SearchInput.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import type { ExerciseFilter } from '@/lib/exercises'
import { useExercisesStore } from '@/stores/exercises'

/** Search box and category chips, shared by the library and the exercise picker. */
const search = defineModel<string>('search', { required: true })
const filter = defineModel<ExerciseFilter>('filter', { required: true })
const store = useExercisesStore()
const chip = 'flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
const on = 'bg-primary text-primary-foreground border-primary'
</script>

<template>
  <div class="min-w-0 space-y-3">
    <SearchInput v-model="search" class="h-11" placeholder="Search exercises" aria-label="Search exercises" />
    <div class="scrollbar-thin flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter exercises">
      <button type="button" :class="[chip, filter === 'all' && on]" :aria-pressed="filter === 'all'" @click="filter = 'all'">All</button>
      <button type="button" :class="[chip, filter === 'favourites' && on]" :aria-pressed="filter === 'favourites'" @click="filter = 'favourites'">
        <StarIcon class="size-4" aria-hidden="true" /> Favourites
      </button>
      <button
        v-for="c in store.categories"
        :key="c.id"
        type="button"
        :class="[chip, filter === c.id && on]"
        :aria-pressed="filter === c.id"
        @click="filter = c.id"
      >
        <ColourDot :colour="c.colour" /> {{ c.name }}
      </button>
    </div>
  </div>
</template>
