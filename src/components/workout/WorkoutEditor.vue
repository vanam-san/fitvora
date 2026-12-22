<script setup lang="ts">
import { PlusIcon } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import ExercisePicker from '@/components/training/ExercisePicker.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { WorkoutEditor } from '@/composables/useWorkoutEditor'
import { useExercisesStore } from '@/stores/exercises'
import ExerciseCard from './ExerciseCard.vue'

/** Edits any workout; changes are saved on their own. */
const props = defineProps<{ editor: WorkoutEditor }>()
const emit = defineEmits<{ done: [exercise: number, set: number] }>()
const { name, notes, list, saveError } = props.editor
const library = useExercisesStore()
const pickerOpen = ref(false)
onMounted(library.load)
</script>

<template>
  <div class="space-y-4">
    <div v-if="saveError" role="alert" class="border-destructive/50 text-destructive flex items-center gap-3 rounded-lg border p-3 text-sm">
      <span class="min-w-0 flex-1">Not saved: {{ saveError }}</span>
      <Button type="button" variant="outline" class="h-11" @click="editor.flush()">Try again</Button>
    </div>
    <div class="space-y-1.5">
      <Label for="workout-name">Name</Label>
      <Input id="workout-name" v-model="name" class="h-11" maxlength="120" required />
    </div>
    <p v-if="!list.items.length" class="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">Add the first exercise of this workout.</p>
    <ExerciseCard v-for="(e, i) in list.items" :key="e.key" v-model="list.items[i]!" :editor="editor" :index="i" @done="(set) => emit('done', i, set)" />
    <Button type="button" variant="outline" class="h-11 w-full" :disabled="list.items.length >= 100" @click="pickerOpen = true"><PlusIcon /> Add exercises</Button>
    <div class="space-y-1.5">
      <Label for="workout-notes">Notes</Label>
      <Textarea id="workout-notes" v-model="notes" rows="3" maxlength="5000" />
    </div>
    <ExercisePicker v-model:open="pickerOpen" @add="editor.add" />
  </div>
</template>
