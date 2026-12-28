<script setup lang="ts">
import { BookmarkIcon, Trash2Icon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import FoodFields from '@/components/nutrition/FoodFields.vue'
import FoodPicker from '@/components/nutrition/FoodPicker.vue'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import SetField from '@/components/workout/SetField.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useLoader } from '@/composables/useLoader'
import { useNativeAction } from '@/composables/useNativeAction'
import { previousPage } from '@/composables/useParentPage'
import { useUnsavedGuard } from '@/composables/useUnsavedGuard'
import { dayToDate, localDay } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { parseDay } from '@/lib/history'
import { FOOD_KINDS, foodDetails, foodForm, nutrientText, parseServings, totalNutrients, type FoodForm } from '@/lib/nutrition'
import { formatPlain } from '@/lib/units'
import { db } from '@/services/db'
import { useFoodsStore } from '@/stores/foods'
import { useSettingsStore } from '@/stores/settings'
import type { Food, FoodDetails, FoodKind } from '@/types/nutrition'

/** Log a food, or change one that was logged. `?day`, `?kind` and `?food` (a preset) fill in a new one. */
const props = defineProps<{ id: number | null }>()
const route = useRoute()
const foods = useFoodsStore()
const prefs = useSettingsStore()
const confirm = useConfirm()
const { busy, run } = useNativeAction()

/** The journal day or the presets, as they were left. */
const parent = (() => {
  const from = previousPage()
  return from && /^\/nutrition(\?|$|\/food-presets)/.test(from) ? from : '/nutrition'
})()

const food = ref<FoodForm>(foodForm())
const foodId = ref<number | null>(null)
const day = ref(localDay())
const kind = ref<FoodKind>('meal')
const servings = ref<number | null>(1)
const snapshot = () => JSON.stringify([food.value, day.value, kind.value, servings.value])
let saved = snapshot()

function fill(from: FoodDetails, preset: number | null) {
  food.value = foodForm(from)
  foodId.value = preset
}
const pickerOpen = ref(false)
const pick = (preset: Food) => fill(preset, preset.id)

const { status, error, load } = useLoader(async () => {
  if (props.id === null) {
    await foods.load()
    if (foods.error) throw new Error(foods.error)
    day.value = parseDay(route.query.day) ?? localDay()
    kind.value = FOOD_KINDS.find((k) => k.value === route.query.kind)?.value ?? 'meal'
    const preset = foods.foods.find((f) => String(f.id) === route.query.food)
    if (preset) pick(preset)
  } else {
    // Without the presets the entry can still be changed.
    const [entry] = await Promise.all([db.foodEntryGet(props.id), foods.load()])
    fill(entry, entry.foodId)
    day.value = entry.date
    kind.value = entry.kind
    servings.value = entry.servings
  }
  saved = snapshot()
})
onMounted(load)
const { leave } = useUnsavedGuard(() => snapshot() !== saved)

const total = computed(() => totalNutrients([{ ...foodDetails(food.value), servings: servings.value ?? 0 }]))

/** An entry that was typed in can become a preset, unless there is an equal one. */
const canKeep = computed(() => {
  if (props.id === null || foods.status !== 'ready' || !food.value.name.trim()) return false
  const same = (f: FoodDetails) => JSON.stringify(foodDetails(foodForm(f)))
  const mine = same({ ...foodDetails(food.value), name: food.value.name.trim(), serving: food.value.serving.trim() })
  return !foods.foods.some((f) => same(f) === mine)
})
const keep = () =>
  run('Saving the preset', async () => {
    await foods.save(null, foodDetails(food.value))
    toast.success('Food preset saved', { description: food.value.name.trim() })
  })

const save = () =>
  run('Saving the entry', async () => {
    if (servings.value === null) return
    await db.foodEntrySave(props.id, {
      ...foodDetails(food.value),
      foodId: foodId.value,
      date: day.value,
      kind: kind.value,
      servings: servings.value,
    })
    toast.success(props.id === null ? 'Added to the journal' : 'Entry saved', { description: formatDay(dayToDate(day.value)) })
    leave(parent)
  })

async function remove(id: number) {
  const ok = await confirm({
    title: `Delete “${food.value.name}”?`,
    description: 'It is removed from this day and its totals.',
    confirmLabel: 'Delete',
    destructive: true,
    respectSkipSetting: true,
  })
  if (!ok) return
  await run('Deleting the entry', async () => {
    await db.foodEntryDelete(id)
    leave(parent)
  })
}
</script>

<template>
  <div class="page max-w-3xl">
    <BackLink :to="parent">{{ parent.startsWith('/nutrition/food-presets') ? 'Food presets' : 'Nutrition' }}</BackLink>
    <DataState :status="status" :error="error" @retry="load">
      <form class="space-y-5" @submit.prevent="save">
        <h2 class="text-xl font-semibold">{{ id === null ? 'Add food or drink' : 'Edit entry' }}</h2>
        <Button v-if="id === null && foods.foods.length" type="button" variant="outline" class="h-11 w-full" @click="pickerOpen = true">
          <BookmarkIcon /> Choose a preset
        </Button>
        <FoodFields v-model="food" />
        <ChoiceGroup v-model="kind" label="Kind" :options="FOOD_KINDS" />
        <div class="grid grid-cols-2 gap-3">
          <div class="min-w-0 space-y-1.5">
            <Label for="servings">Servings</Label>
            <SetField
              id="servings"
              v-model="servings"
              label="Servings"
              :format="(v) => formatPlain(v, prefs.locale)"
              :parse="parseServings"
              inputmode="decimal"
            />
          </div>
          <div class="min-w-0 space-y-1.5 [&_button]:h-11">
            <Label for="entry-day">Date</Label>
            <DatePicker id="entry-day" :model-value="dayToDate(day)" @update:model-value="(d) => d && (day = localDay(d))" />
          </div>
        </div>
        <p class="text-sm" aria-live="polite"><span class="text-muted-foreground">Total:</span> {{ nutrientText(total) }}</p>
        <Button v-if="canKeep" type="button" variant="outline" class="h-11 w-full" :disabled="busy" @click="keep"><BookmarkIcon /> Save as food preset</Button>
        <div class="flex gap-2">
          <Button type="submit" class="h-11 flex-1 sm:flex-none" :disabled="busy || !food.name.trim() || servings === null">
            {{ id === null ? 'Add' : 'Save' }}
          </Button>
          <Button v-if="id !== null" type="button" variant="outline" class="text-destructive h-11" :disabled="busy" @click="remove(id)">
            <Trash2Icon /> Delete
          </Button>
        </div>
      </form>
      <FoodPicker v-model:open="pickerOpen" @pick="pick" />
    </DataState>
  </div>
</template>
