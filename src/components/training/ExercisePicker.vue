<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import ExerciseFilterBar from '@/components/training/ExerciseFilterBar.vue'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { filterExercises, typeLabel, type ExerciseFilter } from '@/lib/exercises'
import { useExercisesStore } from '@/stores/exercises'
import type { Exercise } from '@/types/training'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ add: [exercises: Exercise[]] }>()
const store = useExercisesStore()

const search = ref('')
const filter = ref<ExerciseFilter>('all')
/** Ids in the order they were ticked, which is the order they are added in. */
const picked = ref<number[]>([])
const shown = computed(() => filterExercises(store.exercises, filter.value, search.value))

watch(open, (isOpen) => {
  if (!isOpen) return
  search.value = ''
  filter.value = 'all'
  picked.value = []
})

function toggle(id: number) {
  picked.value = picked.value.includes(id) ? picked.value.filter((p) => p !== id) : [...picked.value, id]
}

function add() {
  emit('add', picked.value.flatMap((id) => store.byId.get(id) ?? []))
  open.value = false
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[80svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>Add exercises</DialogTitle>
        <DialogDescription>Tick them in the order you do them.</DialogDescription>
      </DialogHeader>
      <ExerciseFilterBar v-model:search="search" v-model:filter="filter" />
      <ul class="min-h-0 flex-1 divide-y overflow-y-auto rounded-lg border" aria-label="Exercises">
        <li v-for="e in shown" :key="e.id">
          <label class="flex min-h-12 items-center gap-3 px-3 py-2 text-sm">
            <Checkbox :model-value="picked.includes(e.id)" @update:model-value="toggle(e.id)" />
            <ColourDot :colour="store.categoryById.get(e.categoryId ?? 0)?.colour" />
            <span class="min-w-0 flex-1">{{ e.name }}</span>
            <span v-if="e.exerciseType !== 'weight_reps'" class="text-muted-foreground text-xs">{{ typeLabel(e.exerciseType) }}</span>
          </label>
        </li>
        <li v-if="!shown.length" class="text-muted-foreground p-6 text-center text-sm">No exercises match.</li>
      </ul>
      <DialogFooter>
        <Button class="h-11" :disabled="!picked.length" @click="add">
          {{ picked.length ? `Add ${picked.length}` : 'Add' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
