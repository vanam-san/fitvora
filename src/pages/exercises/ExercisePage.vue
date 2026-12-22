<script setup lang="ts">
import { StarIcon, Trash2Icon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { useUnsavedGuard } from '@/composables/useUnsavedGuard'
import { EXERCISE_TYPES, typeLabel } from '@/lib/exercises'
import { db } from '@/services/db'
import { useExercisesStore } from '@/stores/exercises'
import type { Exercise, ExerciseInput, ExerciseType } from '@/types/training'

const props = defineProps<{ id: number | null }>()
const store = useExercisesStore()
const confirm = useConfirm()
const { busy, run } = useNativeAction()

const exercise = computed(() => (props.id === null ? undefined : store.byId.get(props.id)))
const missing = computed(() => props.id !== null && !exercise.value)

const toInput = (e?: Exercise): ExerciseInput => ({
  name: e?.name ?? '',
  categoryId: e?.categoryId ?? null,
  exerciseType: e?.exerciseType ?? 'weight_reps',
  primaryMuscle: e?.primaryMuscle ?? '',
  secondaryMuscles: e?.secondaryMuscles ?? '',
  equipment: e?.equipment ?? '',
  instructions: e?.instructions ?? '',
})
const form = ref(toInput())
let saved = JSON.stringify(form.value)

function reset() {
  form.value = toInput(exercise.value)
  saved = JSON.stringify(form.value)
}
async function load() {
  await store.load()
  reset()
}
onMounted(load)

const { leave } = useUnsavedGuard(() => JSON.stringify(form.value) !== saved)

/** Text a built-in exercise shows instead of fields. */
const facts = computed(() =>
  [
    { label: 'Type', value: typeLabel(form.value.exerciseType) },
    { label: 'Main muscle', value: form.value.primaryMuscle },
    { label: 'Other muscles', value: form.value.secondaryMuscles },
    { label: 'Equipment', value: form.value.equipment },
    { label: 'Instructions', value: form.value.instructions },
  ].filter((f) => f.value),
)

async function save() {
  await run('Saving the exercise', async () => {
    await store.save(props.id, form.value)
    toast.success('Exercise saved')
    leave('/exercises')
  })
}

async function remove(e: Exercise) {
  await run('Deleting the exercise', async () => {
    const routines = await db.exerciseUsage(e.id)
    const ok = await confirm({
      title: `Delete “${e.name}”?`,
      description: routines.length ? `It is also removed from: ${routines.join(', ')}.` : 'No routine uses it.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    await store.remove(e.id)
    leave('/exercises')
  })
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <BackLink to="/exercises">Exercises</BackLink>
    <DataState :status="store.status" :error="store.error" @retry="load">
      <p v-if="missing" class="text-muted-foreground text-sm">This exercise no longer exists.</p>
      <form v-else class="space-y-5" @submit.prevent="save">
        <div class="flex items-center justify-between gap-2">
          <h2 class="min-w-0 text-xl font-semibold break-words">{{ exercise?.name ?? 'New exercise' }}</h2>
          <Button
            v-if="exercise"
            type="button"
            variant="ghost"
            size="icon"
            class="size-11 shrink-0"
            aria-label="Favourite"
            :aria-pressed="exercise.favourite"
            @click="run('Changing the favourite', () => store.setFavourite(exercise!.id, !exercise!.favourite))"
          >
            <StarIcon class="size-5" :class="exercise.favourite ? 'fill-current' : 'text-muted-foreground'" />
          </Button>
        </div>

        <div v-if="!exercise?.builtIn" class="space-y-1.5">
          <Label for="name">Name</Label>
          <Input id="name" v-model="form.name" class="h-11" maxlength="120" required />
        </div>

        <div class="space-y-1.5">
          <Label for="category">Category</Label>
          <Select :model-value="String(form.categoryId ?? 'none')" @update:model-value="(v) => (form.categoryId = v === 'none' ? null : Number(v))">
            <SelectTrigger id="category" class="min-h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Uncategorised</SelectItem>
              <SelectItem v-for="c in store.categories" :key="c.id" :value="String(c.id)">{{ c.name }}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <dl v-if="exercise?.builtIn" class="space-y-4 text-sm">
          <div v-for="f in facts" :key="f.label">
            <dt class="text-muted-foreground">{{ f.label }}</dt>
            <dd class="mt-0.5">{{ f.value }}</dd>
          </div>
        </dl>
        <template v-else>
          <div class="space-y-1.5">
            <Label for="type">Type</Label>
            <Select :model-value="form.exerciseType" :disabled="!!exercise" @update:model-value="(v) => (form.exerciseType = v as ExerciseType)">
              <SelectTrigger id="type" class="min-h-11 w-full" aria-describedby="type-hint"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="t in EXERCISE_TYPES" :key="t.value" :value="t.value">{{ t.label }}</SelectItem>
              </SelectContent>
            </Select>
            <p id="type-hint" class="text-muted-foreground text-xs">
              {{ exercise ? 'The type cannot be changed.' : 'Decides what you log for a set. It cannot be changed later.' }}
            </p>
          </div>
          <div class="grid gap-5 sm:grid-cols-2">
            <div class="space-y-1.5">
              <Label for="primary">Main muscle</Label>
              <Input id="primary" v-model="form.primaryMuscle" class="h-11" maxlength="120" />
            </div>
            <div class="space-y-1.5">
              <Label for="secondary">Other muscles</Label>
              <Input id="secondary" v-model="form.secondaryMuscles" class="h-11" maxlength="200" />
            </div>
          </div>
          <div class="space-y-1.5">
            <Label for="equipment">Equipment</Label>
            <Input id="equipment" v-model="form.equipment" class="h-11" maxlength="120" />
          </div>
          <div class="space-y-1.5">
            <Label for="instructions">Instructions</Label>
            <Textarea id="instructions" v-model="form.instructions" rows="4" maxlength="5000" />
          </div>
        </template>

        <div class="flex gap-2">
          <Button type="submit" class="h-11 flex-1 sm:flex-none" :disabled="busy || !form.name.trim()">Save</Button>
          <Button v-if="exercise && !exercise.builtIn" type="button" variant="outline" class="text-destructive h-11" :disabled="busy" @click="remove(exercise)">
            <Trash2Icon /> Delete
          </Button>
        </div>
      </form>
    </DataState>
  </div>
</template>
