<script setup lang="ts">
import { BookmarkIcon, EllipsisVerticalIcon, PlusIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import SearchInput from '@/components/forms/SearchInput.vue'
import FoodFields from '@/components/nutrition/FoodFields.vue'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { previousPage } from '@/composables/useParentPage'
import { foodDetails, foodForm, nutrientText, searchFoods, type FoodForm } from '@/lib/nutrition'
import { useFoodsStore } from '@/stores/foods'
import type { Food } from '@/types/nutrition'

/** Foods to log again. Changing one leaves the journal as it is. */
// The route passes its slug; this is the only page below Nutrition.
defineOptions({ inheritAttrs: false })
const store = useFoodsStore()
const router = useRouter()
const confirm = useConfirm()
const { busy, run } = useNativeAction()
onMounted(store.load)

/** The journal on the day it was left. */
const from = previousPage()
const parent = from?.startsWith('/nutrition?') ? from : '/nutrition'

const search = ref('')
const shown = computed(() => searchFoods(store.foods, search.value))

const open = ref(false)
/** The preset in the dialog; `id` null adds a new one. */
const draft = ref<{ id: number | null; food: FoodForm }>({ id: null, food: foodForm() })
function edit(food?: Food) {
  draft.value = { id: food?.id ?? null, food: foodForm(food) }
  open.value = true
}

const save = () =>
  run('Saving the preset', async () => {
    await store.save(draft.value.id, foodDetails(draft.value.food))
    open.value = false
  })

async function remove(food: Food) {
  const ok = await confirm({
    title: `Delete “${food.name}”?`,
    description: 'Days where you logged it stay as they are.',
    confirmLabel: 'Delete',
    destructive: true,
  })
  if (ok) await run('Deleting the preset', () => store.remove(food.id))
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <BackLink :to="parent">Nutrition</BackLink>
    <PageHeader title="Food presets" description="Foods you log often. Changing one does not change past days." :icon="BookmarkIcon">
      <template v-if="store.status === 'ready' && store.foods.length" #actions>
        <Button class="h-11" @click="edit()"><PlusIcon /> New preset</Button>
      </template>
    </PageHeader>
    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <Empty v-if="!store.foods.length" class="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><BookmarkIcon /></EmptyMedia>
          <EmptyTitle>No presets yet</EmptyTitle>
          <EmptyDescription>Save a food once and add it to any day in two taps.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button class="h-11" @click="edit()"><PlusIcon /> New preset</Button></EmptyContent>
      </Empty>
      <template v-else>
        <SearchInput v-model="search" class="h-11" placeholder="Search presets…" aria-label="Search presets" />
        <p v-if="!shown.length" class="text-muted-foreground py-6 text-center text-sm">No presets match.</p>
        <ul v-else class="bg-card divide-y rounded-lg border">
          <li v-for="f in shown" :key="f.id" class="flex items-center">
            <button
              type="button"
              class="focus-visible:ring-ring/50 min-h-14 min-w-0 flex-1 rounded-lg py-2 pl-4 text-left text-sm outline-none focus-visible:ring-[3px]"
              @click="edit(f)"
            >
              <span class="block font-medium break-words">{{ f.name }}<span v-if="f.serving" class="text-muted-foreground font-normal"> · {{ f.serving }}</span></span>
              <span class="text-muted-foreground block">{{ nutrientText(f) }}</span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button variant="ghost" size="icon" class="size-12 shrink-0" :aria-label="`Actions for ${f.name}`"><EllipsisVerticalIcon /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
                <DropdownMenuItem @select="router.push({ path: '/nutrition/new', query: { food: f.id } })">Log today</DropdownMenuItem>
                <DropdownMenuItem @select="edit(f)">Edit</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" :disabled="busy" @select="remove(f)">Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        </ul>
      </template>
    </DataState>
    <Dialog v-model:open="open">
      <!-- A tap beside the form must not throw away what was typed. -->
      <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
        <DialogHeader class="text-left">
          <DialogTitle>{{ draft.id === null ? 'New preset' : 'Edit preset' }}</DialogTitle>
          <DialogDescription>Days you already logged do not change.</DialogDescription>
        </DialogHeader>
        <form class="space-y-4" @submit.prevent="save">
          <FoodFields v-model="draft.food" />
          <div class="flex justify-end gap-2">
            <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
            <Button type="submit" class="h-11" :disabled="busy || !draft.food.name.trim()">Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
