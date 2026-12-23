<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon, LinkIcon, PlusIcon, Trash2Icon, UnlinkIcon, XIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import CountField from '@/components/forms/CountField.vue'
import BackLink from '@/components/shared/BackLink.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import ExercisePicker from '@/components/training/ExercisePicker.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useDeleteRoutine } from '@/composables/useDeleteRoutine'
import { useLoader } from '@/composables/useLoader'
import { useNativeAction } from '@/composables/useNativeAction'
import { useUnsavedGuard } from '@/composables/useUnsavedGuard'
import { hasReps } from '@/lib/exercises'
import { addExercises, fromDraft, toDraft, type RoutineDraft } from '@/lib/routineDraft'
import { linkedToNext, linkedToPrevious, moveItem, removeItem } from '@/lib/superset'
import { db } from '@/services/db'
import { useExercisesStore } from '@/stores/exercises'
import { useRoutinesStore } from '@/stores/routines'
import { useSettingsStore } from '@/stores/settings'
import type { Exercise, RoutineInput } from '@/types/training'
import { formatDuration } from '@/utils/time'

const props = defineProps<{ id: number | null }>()
const library = useExercisesStore()
const routines = useRoutinesStore()
const settings = useSettingsStore()
const { busy, run } = useNativeAction()
const deleteRoutine = useDeleteRoutine()

const name = ref('')
const notes = ref('')
const draft = ref<RoutineDraft>(toDraft([]))
const pickerOpen = ref(false)
const input = computed<RoutineInput>(() => ({ name: name.value, notes: notes.value, exercises: fromDraft(draft.value) }))
let saved = JSON.stringify(input.value)

const { status, error, load } = useLoader(async () => {
  await library.load()
  if (library.error) throw new Error(library.error)
  if (props.id !== null) {
    const routine = await db.routineGet(props.id)
    name.value = routine.name
    notes.value = routine.notes
    draft.value = toDraft(routine.exercises)
  }
  saved = JSON.stringify(input.value)
})
onMounted(load)

const { leave } = useUnsavedGuard(() => JSON.stringify(input.value) !== saved)

const rows = computed(() =>
  draft.value.items.map((item, i) => {
    const exercise = library.byId.get(item.exerciseId)
    return {
      item,
      exercise,
      name: exercise?.name ?? 'Unknown exercise',
      colour: library.categoryById.get(exercise?.categoryId ?? 0)?.colour,
      withPrevious: linkedToPrevious(draft.value, i),
      withNext: linkedToNext(draft.value, i),
    }
  }),
)
const defaultRest = computed(() => formatDuration(settings.settings.restSeconds))
const restHint = (seconds: number | null) => (seconds === null ? `Default, ${defaultRest.value}` : formatDuration(seconds))

const add = (exercises: Exercise[]) => (draft.value = addExercises(draft.value, exercises))
const move = (i: number, by: -1 | 1) => (draft.value = moveItem(draft.value, i, by))
const removeAt = (i: number) => (draft.value = removeItem(draft.value, i))
const toggleLink = (i: number) => (draft.value.links[i] = !draft.value.links[i])

async function save() {
  await run('Saving the routine', async () => {
    await routines.save(props.id, input.value)
    toast.success('Routine saved')
    leave('/routines')
  })
}

async function remove() {
  if (props.id !== null && (await deleteRoutine({ id: props.id, name: name.value }))) leave('/routines')
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <BackLink to="/routines">Routines</BackLink>
    <DataState :status="status" :error="error" @retry="load">
      <form class="space-y-5" @submit.prevent="save">
        <h2 class="text-xl font-semibold">{{ id === null ? 'New routine' : 'Edit routine' }}</h2>
        <div class="space-y-1.5">
          <Label for="routine-name">Name</Label>
          <Input id="routine-name" v-model="name" class="h-11" maxlength="120" placeholder="Push day" required />
        </div>

        <section aria-labelledby="exercises-heading" class="space-y-3">
          <h3 id="exercises-heading" class="text-sm font-medium">Exercises</h3>
          <p v-if="!rows.length" class="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">Add the exercises of this routine.</p>
          <ol class="space-y-2">
            <li v-for="(r, i) in rows" :key="r.item.key" class="space-y-2">
              <div class="bg-card space-y-3 rounded-lg border p-3" :class="(r.withPrevious || r.withNext) && 'border-l-primary border-l-4'">
                <div class="flex items-center gap-2">
                  <ColourDot :colour="r.colour" />
                  <span class="min-w-0 flex-1 text-sm font-medium break-words">{{ r.name }}</span>
                  <Badge v-if="r.withPrevious || r.withNext" variant="secondary">Superset</Badge>
                </div>
                <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <CountField v-model="r.item.plannedSets" label="Sets" :min="1" :max="50" />
                  <CountField v-if="r.exercise && hasReps(r.exercise.exerciseType)" v-model="r.item.plannedReps" label="Reps" :min="1" :max="999" />
                  <CountField
                    v-if="!r.withNext"
                    v-model="r.item.restSeconds"
                    :label="r.withPrevious ? 'Rest after superset (s)' : 'Rest (s)'"
                    :min="0"
                    :max="3600"
                    :step="15"
                    optional
                    placeholder="–"
                    :start="settings.settings.restSeconds"
                    :hint="restHint(r.item.restSeconds)"
                  />
                </div>
                <div class="flex justify-end gap-1">
                  <Button type="button" variant="ghost" size="icon" class="size-11" :aria-label="`Move ${r.name} up`" :disabled="i === 0" @click="move(i, -1)"><ArrowUpIcon /></Button>
                  <Button type="button" variant="ghost" size="icon" class="size-11" :aria-label="`Move ${r.name} down`" :disabled="i === rows.length - 1" @click="move(i, 1)"><ArrowDownIcon /></Button>
                  <Button type="button" variant="ghost" size="icon" class="size-11" :aria-label="`Remove ${r.name}`" @click="removeAt(i)"><XIcon /></Button>
                </div>
              </div>
              <div v-if="i < rows.length - 1" class="flex justify-center">
                <Button type="button" variant="ghost" class="text-muted-foreground h-11" :aria-label="`${r.withNext ? 'Unlink superset' : 'Link as superset'}: ${r.name} and ${rows[i + 1]!.name}`" @click="toggleLink(i)">
                  <component :is="r.withNext ? UnlinkIcon : LinkIcon" /> {{ r.withNext ? 'Unlink superset' : 'Link as superset' }}
                </Button>
              </div>
            </li>
          </ol>
          <Button type="button" variant="outline" class="h-11 w-full" @click="pickerOpen = true"><PlusIcon /> Add exercises</Button>
        </section>

        <div class="space-y-1.5">
          <Label for="routine-notes">Notes</Label>
          <Textarea id="routine-notes" v-model="notes" rows="3" maxlength="5000" />
        </div>
        <div class="flex gap-2">
          <Button type="submit" class="h-11 flex-1 sm:flex-none" :disabled="busy || !name.trim() || !rows.length">Save routine</Button>
          <Button v-if="id !== null" type="button" variant="outline" class="text-destructive h-11" :disabled="busy" @click="remove"><Trash2Icon /> Delete</Button>
        </div>
      </form>
      <ExercisePicker v-model:open="pickerOpen" @add="add" />
    </DataState>
  </div>
</template>
