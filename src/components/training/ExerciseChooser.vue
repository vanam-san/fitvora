<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SearchInput from '@/components/forms/SearchInput.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { filterExercises } from '@/lib/exercises'
import { useExercisesStore } from '@/stores/exercises'
import type { Exercise } from '@/types/training'

/** Choose one exercise. */
defineProps<{ title: string; description: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [exercise: Exercise] }>()
const store = useExercisesStore()

const search = ref('')
watch(open, (now) => now && (search.value = ''))
const shown = computed(() => filterExercises(store.exercises, 'all', search.value))
function pick(exercise: Exercise) {
  open.value = false
  emit('pick', exercise)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[80svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description }}</DialogDescription>
      </DialogHeader>
      <SearchInput v-model="search" class="h-11" placeholder="Search" aria-label="Search exercises" />
      <ul class="min-h-0 flex-1 divide-y overflow-y-auto rounded-lg border" aria-label="Exercises">
        <li v-for="e in shown" :key="e.id">
          <button type="button" class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset" @click="pick(e)">
            <ColourDot :colour="store.categoryById.get(e.categoryId ?? 0)?.colour" /> <span class="min-w-0 break-words">{{ e.name }}</span>
          </button>
        </li>
        <li v-if="!shown.length" class="text-muted-foreground p-6 text-center text-sm">No exercises match.</li>
      </ul>
    </DialogContent>
  </Dialog>
</template>
