<script setup lang="ts">
import { PlusIcon, XIcon } from '@lucide/vue'
import { computed, ref, useId, watch } from 'vue'
import FoodPicker from '@/components/nutrition/FoodPicker.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import SetField from '@/components/workout/SetField.vue'
import { useNativeAction } from '@/composables/useNativeAction'
import { FOOD_KINDS, mealFood, nutrientText, parseServings, totalNutrients } from '@/lib/nutrition'
import { formatPlain } from '@/lib/units'
import { useFoodsStore } from '@/stores/foods'
import { useMealsStore } from '@/stores/meals'
import { useSettingsStore } from '@/stores/settings'
import type { Food, Meal, MealFood } from '@/types/nutrition'

/** Add a meal preset from food presets, or change one. */
const props = defineProps<{ meal: Meal | null }>()
const open = defineModel<boolean>('open', { required: true })
const store = useMealsStore()
const foods = useFoodsStore()
const prefs = useSettingsStore()
const { busy, run } = useNativeAction()
const id = useId()

/** A food while its servings are typed; the key keeps fields with their row. */
type Row = { key: number; food: Omit<MealFood, 'servings'> & { servings: number | null } }
const name = ref('')
const rows = ref<Row[]>([])
const pickerOpen = ref(false)
let nextKey = 0
const row = (food: MealFood): Row => ({ key: nextKey++, food: { ...food } })

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = props.meal?.name ?? ''
  rows.value = (props.meal?.foods ?? []).map(row)
})
const add = (food: Food) => rows.value.push(row(mealFood({ ...food, kind: 'meal', servings: 1 })))

/** Null while a field for servings is empty. */
const complete = computed(() => {
  const list = rows.value.flatMap(({ food }) => (food.servings === null ? [] : [{ ...food, servings: food.servings }]))
  return list.length === rows.value.length ? list : null
})
const total = computed(() => totalNutrients(rows.value.map(({ food }) => ({ ...food, servings: food.servings ?? 0 }))))

const save = () =>
  run('Saving the meal', async () => {
    if (!complete.value) return
    await store.save(props.meal?.id ?? null, { name: name.value, foods: complete.value })
    open.value = false
  })
</script>

<template>
  <Dialog v-model:open="open">
    <!-- A tap beside the form must not throw away what was typed. -->
    <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
      <DialogHeader class="text-left">
        <DialogTitle>{{ meal ? 'Edit meal preset' : 'New meal preset' }}</DialogTitle>
        <DialogDescription>Days you already logged do not change.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="save">
        <div class="space-y-1.5">
          <Label :for="`${id}-name`">Name</Label>
          <Input :id="`${id}-name`" v-model="name" class="h-11" maxlength="120" placeholder="Usual breakfast" required autocomplete="off" />
        </div>
        <ul v-if="rows.length" class="divide-y rounded-lg border" aria-label="Foods of this meal">
          <li v-for="(r, i) in rows" :key="r.key" class="space-y-2 p-3">
            <div class="flex items-center gap-2 text-sm">
              <span class="min-w-0 flex-1 font-medium break-words">{{ r.food.name }}<span v-if="r.food.serving" class="text-muted-foreground font-normal"> · {{ r.food.serving }}</span></span>
              <Button type="button" variant="ghost" size="icon" class="size-11 shrink-0" :aria-label="`Remove ${r.food.name}`" @click="rows.splice(i, 1)"><XIcon /></Button>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div class="min-w-0 space-y-1.5">
                <Label :for="`${id}-servings-${r.key}`" class="text-muted-foreground text-xs">Servings</Label>
                <SetField
                  :id="`${id}-servings-${r.key}`"
                  v-model="r.food.servings"
                  :label="`Servings of ${r.food.name}`"
                  :format="(v) => formatPlain(v, prefs.locale)"
                  :parse="parseServings"
                  inputmode="decimal"
                />
              </div>
              <div class="min-w-0 space-y-1.5">
                <Label :for="`${id}-kind-${r.key}`" class="text-muted-foreground text-xs">Kind</Label>
                <NativeSelect :id="`${id}-kind-${r.key}`" v-model="r.food.kind" :aria-label="`Kind of ${r.food.name}`" class="h-11 w-full">
                  <NativeSelectOption v-for="k in FOOD_KINDS" :key="k.value" :value="k.value">{{ k.label }}</NativeSelectOption>
                </NativeSelect>
              </div>
            </div>
          </li>
        </ul>
        <Button v-if="foods.foods.length" type="button" variant="outline" class="h-11 w-full" @click="pickerOpen = true"><PlusIcon /> Add a food preset</Button>
        <p v-else-if="!rows.length" class="text-muted-foreground text-sm">Save a food preset first, or save foods of a day as a meal from the Nutrition page.</p>
        <p v-if="rows.length" class="text-sm" aria-live="polite"><span class="text-muted-foreground">Total:</span> {{ nutrientText(total) }}</p>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || !name.trim() || !rows.length || !complete">Save</Button>
        </div>
      </form>
      <FoodPicker v-model:open="pickerOpen" @pick="add" />
    </DialogContent>
  </Dialog>
</template>
