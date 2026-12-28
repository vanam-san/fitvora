<script setup lang="ts">
import { EllipsisVerticalIcon, PlusIcon, UtensilsIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import SearchInput from '@/components/forms/SearchInput.vue'
import MealDialog from '@/components/nutrition/MealDialog.vue'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { previousPage } from '@/composables/useParentPage'
import { localDay } from '@/lib/dates'
import { foodNames, nutrientText, searchByName, totalNutrients } from '@/lib/nutrition'
import { db } from '@/services/db'
import { useFoodsStore } from '@/stores/foods'
import { useMealsStore } from '@/stores/meals'
import type { Meal } from '@/types/nutrition'

/** Foods to log together again. Changing a meal leaves the journal as it is. */
const store = useMealsStore()
const foods = useFoodsStore()
const router = useRouter()
const confirm = useConfirm()
const { busy, run } = useNativeAction()
onMounted(() => Promise.all([store.load(), foods.load()]))

/** The journal on the day it was left. */
const from = previousPage()
const parent = from?.startsWith('/nutrition?') ? from : '/nutrition'

const search = ref('')
const shown = computed(() => searchByName(store.meals, search.value))

const open = ref(false)
/** The meal in the dialog; null adds a new one. */
const draft = ref<Meal | null>(null)
function edit(meal: Meal | null) {
  draft.value = meal
  open.value = true
}

const log = (meal: Meal) =>
  run('Adding the meal', async () => {
    await db.mealLog(meal.id, localDay())
    toast.success(`“${meal.name}” added to today`)
    await router.push('/nutrition')
  })

async function remove(meal: Meal) {
  const ok = await confirm({
    title: `Delete “${meal.name}”?`,
    description: 'Days where you logged it stay as they are.',
    confirmLabel: 'Delete',
    destructive: true,
  })
  if (ok) await run('Deleting the meal', () => store.remove(meal.id))
}
</script>

<template>
  <div class="page max-w-3xl">
    <BackLink :to="parent">Nutrition</BackLink>
    <PageHeader title="Meal presets" description="Foods you eat together, added to a day at once. Changing one does not change past days." :icon="UtensilsIcon">
      <template v-if="store.status === 'ready' && store.meals.length" #actions>
        <Button class="h-11" @click="edit(null)"><PlusIcon /> New meal</Button>
      </template>
    </PageHeader>
    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <Empty v-if="!store.meals.length" class="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><UtensilsIcon /></EmptyMedia>
          <EmptyTitle>No meal presets yet</EmptyTitle>
          <EmptyDescription>Build a meal from your food presets, or save foods you logged from the Nutrition page.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button class="h-11" @click="edit(null)"><PlusIcon /> New meal</Button></EmptyContent>
      </Empty>
      <template v-else>
        <SearchInput v-model="search" class="h-11" placeholder="Search meals…" aria-label="Search meal presets" />
        <p v-if="!shown.length" class="text-muted-foreground py-6 text-center text-sm">No meal presets match.</p>
        <ul v-else class="bg-card divide-y rounded-lg border">
          <li v-for="m in shown" :key="m.id" class="flex items-center">
            <button
              type="button"
              class="focus-visible:ring-ring/50 min-h-14 min-w-0 flex-1 rounded-lg py-2 pl-4 text-left text-sm outline-none focus-visible:ring-[3px]"
              @click="edit(m)"
            >
              <span class="block font-medium break-words">{{ m.name }}</span>
              <span class="text-muted-foreground block break-words">{{ foodNames(m.foods) }}</span>
              <span class="text-muted-foreground block">{{ nutrientText(totalNutrients(m.foods)) }}</span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button variant="ghost" size="icon" class="size-12 shrink-0" :aria-label="`Actions for ${m.name}`"><EllipsisVerticalIcon /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
                <DropdownMenuItem :disabled="busy" @select="log(m)">Log today</DropdownMenuItem>
                <DropdownMenuItem @select="edit(m)">Edit</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" :disabled="busy" @select="remove(m)">Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        </ul>
      </template>
    </DataState>
    <MealDialog v-model:open="open" :meal="draft" />
  </div>
</template>
