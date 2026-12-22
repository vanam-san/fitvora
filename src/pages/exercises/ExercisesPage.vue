<script setup lang="ts">
import { ListIcon, PlusIcon, StarIcon, TagsIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import CategoriesDialog from '@/components/training/CategoriesDialog.vue'
import ExerciseFilterBar from '@/components/training/ExerciseFilterBar.vue'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { useNativeAction } from '@/composables/useNativeAction'
import { filterExercises, groupByCategory, typeLabel, type ExerciseFilter } from '@/lib/exercises'
import { useExercisesStore } from '@/stores/exercises'

const store = useExercisesStore()
const { run } = useNativeAction()
onMounted(store.load)

const search = ref('')
const filter = ref<ExerciseFilter>('all')
const categoriesOpen = ref(false)
const shown = computed(() => filterExercises(store.exercises, filter.value, search.value))
const groups = computed(() => groupByCategory(shown.value, store.categories))
</script>

<template>
  <div class="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Exercises" :icon="ListIcon">
      <template v-if="store.status === 'ready'" #actions>
        <Button class="h-11" as-child><RouterLink to="/exercises/new"><PlusIcon /> New exercise</RouterLink></Button>
        <Button variant="outline" class="h-11" @click="categoriesOpen = true"><TagsIcon /> Categories</Button>
      </template>
    </PageHeader>

    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <ExerciseFilterBar v-model:search="search" v-model:filter="filter" />
      <p class="sr-only" role="status">{{ shown.length }} exercises</p>

      <Empty v-if="!shown.length" class="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>No exercises found</EmptyTitle>
          <EmptyDescription>
            {{ filter === 'favourites' && !search ? 'Tap the star of an exercise to keep it here.' : 'Try another search, or add your own exercise.' }}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>

      <section v-for="g in groups" :key="g.category?.id ?? 0" class="space-y-2">
        <h2 class="text-muted-foreground text-sm font-medium">{{ g.category?.name ?? 'Uncategorised' }}</h2>
        <ul class="bg-card divide-y rounded-lg border">
          <li v-for="e in g.exercises" :key="e.id" class="flex items-center">
            <RouterLink
              :to="`/exercises/${e.id}`"
              class="focus-visible:ring-ring/50 flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-4 text-sm outline-none focus-visible:ring-[3px]"
            >
              <ColourDot :colour="g.category?.colour" />
              <span class="min-w-0">
                {{ e.name }}
                <span v-if="e.exerciseType !== 'weight_reps'" class="text-muted-foreground"> · {{ typeLabel(e.exerciseType).toLowerCase() }}</span>
              </span>
            </RouterLink>
            <Button
              variant="ghost"
              size="icon"
              class="size-12 shrink-0"
              :aria-label="`Favourite ${e.name}`"
              :aria-pressed="e.favourite"
              @click="run('Changing the favourite', () => store.setFavourite(e.id, !e.favourite))"
            >
              <StarIcon :class="e.favourite ? 'fill-current' : 'text-muted-foreground'" />
            </Button>
          </li>
        </ul>
      </section>
      <CategoriesDialog v-model:open="categoriesOpen" />
    </DataState>
  </div>
</template>
