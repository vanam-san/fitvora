<script setup lang="ts">
import { ChevronRightIcon } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import ExerciseChooser from '@/components/training/ExerciseChooser.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { CARD_KINDS, CARD_PERIODS, CARD_SIZES, TRAINING_MEASURES, kindOf, newCard, type CardKind, type DashboardCard } from '@/lib/dashboard'
import { NUTRIENTS } from '@/lib/nutrition'
import { METRIC_LABEL, TYPE_METRICS } from '@/lib/progress'
import { useBodyStore } from '@/stores/body'
import { useExercisesStore } from '@/stores/exercises'
import type { Exercise } from '@/types/training'

/** Choose a card from everything there is, or change one. */
const props = defineProps<{ card: DashboardCard | null; cards: DashboardCard[] }>()
const emit = defineEmits<{ save: [card: DashboardCard] }>()
const open = defineModel<boolean>('open', { required: true })
const body = useBodyStore()
const library = useExercisesStore()

const form = ref<DashboardCard | null>(null)
watch(open, (now) => {
  if (!now) return
  form.value = props.card && { ...props.card }
  void body.load()
  void library.load()
})
const kind = computed(() => form.value && kindOf(form.value.kind))
const choose = (chosen: CardKind) => (form.value = newCard(chosen, props.cards))

const exercise = computed(() => library.byId.get(form.value?.exerciseId ?? 0))
const measures = computed<{ value: string; label: string }[]>(() => {
  switch (kind.value?.needs) {
    case 'training':
      return [...TRAINING_MEASURES]
    case 'nutrient':
      return NUTRIENTS.map((n) => ({ value: n.key, label: n.label }))
    case 'exercise':
      return exercise.value ? TYPE_METRICS[exercise.value.exerciseType].map((m) => ({ value: m, label: METRIC_LABEL[m] })) : []
    default:
      return []
  }
})
const typeId = computed({ get: () => form.value?.typeId ?? body.weight?.id, set: (id) => form.value && (form.value.typeId = id) })

const chooserOpen = ref(false)
function pickExercise(picked: Exercise) {
  if (!form.value) return
  form.value.exerciseId = picked.id
  form.value.measure = TYPE_METRICS[picked.exerciseType][0]
}
const complete = computed(() => kind.value?.needs !== 'exercise' || !!exercise.value)
function save() {
  if (!form.value || !complete.value) return
  emit('save', { ...form.value })
  open.value = false
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[85svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>{{ kind ? kind.title : 'Add a card' }}</DialogTitle>
        <DialogDescription>{{ kind ? `${kind.text}.` : 'You can add the same one more than once.' }}</DialogDescription>
      </DialogHeader>
      <ul v-if="!form" class="-mx-1 min-h-0 flex-1 divide-y overflow-y-auto px-1">
        <li v-for="k in CARD_KINDS" :key="k.kind">
          <button type="button" class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm outline-none focus-visible:ring-[3px]" @click="choose(k.kind)">
            <span class="min-w-0 flex-1"><span class="block font-medium">{{ k.title }}</span><span class="text-muted-foreground">{{ k.text }}</span></span>
            <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <form v-else class="min-h-0 space-y-5 overflow-y-auto p-1" @submit.prevent="save">
        <Button v-if="kind?.needs === 'exercise'" type="button" variant="outline" class="h-11 w-full justify-between" @click="chooserOpen = true">
          <span class="truncate">{{ exercise?.name ?? 'Choose an exercise' }}</span> <ChevronRightIcon />
        </Button>
        <div v-if="kind?.needs === 'measurement'" class="space-y-1.5">
          <Label for="card-type">Measurement</Label>
          <NativeSelect id="card-type" v-model="typeId" class="h-11 w-full">
            <NativeSelectOption v-for="t in body.types" :key="t.id" :value="t.id">{{ t.name }}</NativeSelectOption>
          </NativeSelect>
        </div>
        <div v-if="measures.length > 1" class="space-y-1.5">
          <Label for="card-measure">Show</Label>
          <NativeSelect id="card-measure" v-model="form.measure" class="h-11 w-full">
            <NativeSelectOption v-for="m in measures" :key="m.value" :value="m.value">{{ m.label }}</NativeSelectOption>
          </NativeSelect>
        </div>
        <div v-if="kind?.period" class="space-y-1.5">
          <p class="text-sm font-medium" aria-hidden="true">Period</p>
          <ChoiceGroup v-model="form.period" label="Period" :options="CARD_PERIODS" class="[&_button]:px-1" />
        </div>
        <div class="space-y-1.5">
          <p class="text-sm font-medium" aria-hidden="true">Width on a tablet</p>
          <ChoiceGroup v-model="form.size" label="Width on a tablet" :options="CARD_SIZES" />
        </div>
        <div class="flex justify-end gap-2">
          <Button v-if="!card" type="button" variant="ghost" class="mr-auto h-11" @click="form = null">Back</Button>
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="!complete">{{ card ? 'Save' : 'Add' }}</Button>
        </div>
      </form>
      <ExerciseChooser v-model:open="chooserOpen" title="Choose an exercise" description="Its progress is shown on the card." @pick="pickExercise" />
    </DialogContent>
  </Dialog>
</template>
