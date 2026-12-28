<script setup lang="ts">
import { BookmarkIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, SaladIcon, UtensilsIcon } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import DatePicker from '@/components/forms/DatePicker.vue'
import MealFromDayDialog from '@/components/nutrition/MealFromDayDialog.vue'
import MealPicker from '@/components/nutrition/MealPicker.vue'
import NutrientTotals from '@/components/nutrition/NutrientTotals.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { useLoader } from '@/composables/useLoader'
import { useNativeAction } from '@/composables/useNativeAction'
import { addDays, dayToDate, localDay } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { parseDay } from '@/lib/history'
import { FOOD_KINDS, nutrientText, servingsText, totalNutrients } from '@/lib/nutrition'
import { db } from '@/services/db'
import { useMealsStore } from '@/stores/meals'
import { useSettingsStore } from '@/stores/settings'
import type { FoodEntry, Meal } from '@/types/nutrition'

/** The food journal of one day. The day is kept in the query, so going back restores it. */
const route = useRoute()
const router = useRouter()
const prefs = useSettingsStore()

const today = ref(localDay())
const day = computed<string>({
  get: () => parseDay(route.query.day) ?? today.value,
  set: (d) => void router.replace({ path: route.path, query: { ...route.query, day: d === today.value ? undefined : d } }),
})

const journal = ref<{ day: string; entries: FoodEntry[] } | null>(null)
const { status, error, load } = useLoader(async () => {
  const asked = day.value
  try {
    const entries = await db.foodDay(asked)
    // A slower answer for an earlier day must not replace a newer one.
    if (asked === day.value) journal.value = { day: asked, entries }
  } catch (e) {
    if (asked === day.value) throw e
  }
})
watch(day, load, { immediate: true })
// The day may have changed while the app was in the background.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') today.value = localDay()
})

const entries = computed(() => (journal.value?.day === day.value ? journal.value.entries : null))
const total = computed(() => totalNutrients(entries.value ?? []))
const groups = computed(() =>
  FOOD_KINDS.map((k) => {
    const items = entries.value?.filter((e) => e.kind === k.value) ?? []
    return { ...k, items, total: totalNutrients(items) }
  }),
)

const meals = useMealsStore()
onMounted(meals.load)
const { busy, run } = useNativeAction()
const pickerOpen = ref(false)
const keepOpen = ref(false)
const addMeal = (meal: Meal) =>
  run('Adding the meal', async () => {
    await db.mealLog(meal.id, day.value)
    toast.success(`“${meal.name}” added`)
    await load()
  })
</script>

<template>
  <div class="page">
    <PageHeader title="Nutrition" description="Meals, snacks and drinks by day." :icon="SaladIcon">
      <template #actions>
        <Button variant="outline" class="h-11" as-child><RouterLink to="/nutrition/food-presets"><BookmarkIcon /> Food presets</RouterLink></Button>
        <Button variant="outline" class="h-11" as-child><RouterLink to="/nutrition/meal-presets"><UtensilsIcon /> Meal presets</RouterLink></Button>
      </template>
    </PageHeader>
    <DataState :status="status" :error="error" @retry="load">
      <div class="flex items-center gap-2">
        <Button variant="outline" size="icon" class="size-11 shrink-0" aria-label="Previous day" @click="day = addDays(day, -1)"><ChevronLeftIcon /></Button>
        <div class="min-w-0 flex-1 [&_button]:h-11">
          <DatePicker :model-value="dayToDate(day)" @update:model-value="(d) => d && (day = localDay(d))" />
        </div>
        <Button variant="outline" size="icon" class="size-11 shrink-0" aria-label="Next day" @click="day = addDays(day, 1)"><ChevronRightIcon /></Button>
        <Button v-if="day !== today" variant="ghost" class="h-11 shrink-0" @click="day = today">Today</Button>
      </div>

      <template v-if="entries">
        <section aria-labelledby="day-heading" class="space-y-2">
          <h2 id="day-heading" class="text-sm font-medium" aria-live="polite">{{ formatDate(dayToDate(day), { dateStyle: 'full' }) }}</h2>
          <NutrientTotals :total="total" />
          <div v-if="meals.meals.length || entries.length" class="flex flex-wrap gap-2">
            <Button v-if="meals.meals.length" variant="outline" class="h-11" :disabled="busy" @click="pickerOpen = true"><PlusIcon /> Add meal preset</Button>
            <Button v-if="entries.length" variant="outline" class="h-11" @click="keepOpen = true"><UtensilsIcon /> Save as meal preset</Button>
          </div>
        </section>

        <p v-if="meals.status === 'error'" class="text-destructive text-sm" role="alert">Your meal presets could not be read: {{ meals.error }}</p>

        <section v-for="g in groups" :key="g.value" :aria-labelledby="`${g.value}-heading`" class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <h2 :id="`${g.value}-heading`" class="text-sm font-medium">{{ g.plural }}</h2>
              <p v-if="g.items.length > 1" class="text-muted-foreground text-sm">{{ nutrientText(g.total) }}</p>
            </div>
            <Button variant="outline" class="h-11 shrink-0" as-child>
              <RouterLink :to="{ path: '/nutrition/new', query: { day, kind: g.value } }"><PlusIcon /> Add {{ g.value }}</RouterLink>
            </Button>
          </div>
          <ul v-if="g.items.length" class="bg-card divide-y rounded-lg border">
            <li v-for="e in g.items" :key="e.id">
              <RouterLink
                :to="`/nutrition/${e.id}`"
                class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 rounded-lg px-4 py-2 text-sm outline-none focus-visible:ring-[3px]"
              >
                <span class="min-w-0 flex-1">
                  <span class="block font-medium break-words">{{ e.name }}</span>
                  <span class="text-muted-foreground block break-words">{{ servingsText(e, prefs.locale) }}</span>
                  <span class="text-muted-foreground block">{{ nutrientText(totalNutrients([e])) }}</span>
                </span>
                <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="text-muted-foreground text-sm">Nothing logged.</p>
        </section>
        <MealPicker v-model:open="pickerOpen" @pick="addMeal" />
        <MealFromDayDialog v-model:open="keepOpen" :entries="entries" />
      </template>
    </DataState>
  </div>
</template>
