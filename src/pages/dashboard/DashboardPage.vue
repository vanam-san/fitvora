<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EllipsisVerticalIcon, LayoutDashboardIcon, PencilIcon, PlusIcon, SlidersHorizontalIcon, Trash2Icon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CardDialog from '@/components/dashboard/CardDialog.vue'
import DashboardCardView from '@/components/dashboard/DashboardCard.vue'
import NameDialog from '@/components/dashboard/NameDialog.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { useStepSession } from '@/composables/useStepSession'
import { moved, type DashboardCard } from '@/lib/dashboard'
import { useDashboardsStore } from '@/stores/dashboards'

/** The dashboards. The open one is kept in the query; changes are saved at once. */
const route = useRoute()
const router = useRouter()
const store = useDashboardsStore()
const confirm = useConfirm()
const { busy, run } = useNativeAction()
useStepSession({ live: true })
onMounted(store.load)

const chosen = computed({
  get: () => (store.dashboards.find((d) => d.id === Number(route.query.id)) ?? store.dashboards[0])?.id,
  set: (id) => void router.replace({ path: route.path, query: id === store.dashboards[0]?.id ? {} : { id } }),
})
const current = computed(() => store.dashboards.find((d) => d.id === chosen.value))
const position = computed(() => store.dashboards.findIndex((d) => d.id === chosen.value))

const editing = ref(false)
const cardOpen = ref(false)
const edited = ref<DashboardCard | null>(null)
function openCard(card: DashboardCard | null) {
  edited.value = card
  cardOpen.value = true
}
const saveCards = (cards: DashboardCard[]) => run('Saving the dashboard', async () => current.value && store.save(current.value.id, current.value.name, cards))
function saveCard(card: DashboardCard) {
  const cards = current.value?.cards ?? []
  void saveCards(cards.some((c) => c.id === card.id) ? cards.map((c) => (c.id === card.id ? card : c)) : [...cards, card])
}

const nameOpen = ref(false)
const renaming = ref(false)
function openName(rename: boolean) {
  renaming.value = rename
  nameOpen.value = true
}
const saveName = (name: string) =>
  run('Saving the dashboard', async () => {
    if (renaming.value && current.value) return void (await store.save(current.value.id, name, current.value.cards))
    chosen.value = await store.save(null, name, [])
    editing.value = true
  })
const move = (by: 1 | -1) => run('Moving the dashboard', () => store.reorder(moved(store.dashboards, position.value, by).map((d) => d.id)))
async function remove() {
  const gone = current.value
  if (!gone) return
  const ok = await confirm({ title: `Delete “${gone.name}”?`, description: 'Its cards go with it. What you have logged stays.', confirmLabel: 'Delete', destructive: true, respectSkipSetting: true })
  if (ok) await run('Deleting the dashboard', () => store.remove(gone.id))
}
</script>

<template>
  <div class="page">
    <PageHeader title="Dashboard" :icon="LayoutDashboardIcon" />
    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <template v-if="current">
        <div class="flex items-center gap-2">
          <NativeSelect v-model="chosen" class="h-11 min-w-0 flex-1 text-base font-medium sm:max-w-xs" aria-label="Dashboard">
            <NativeSelectOption v-for="d in store.dashboards" :key="d.id" :value="d.id">{{ d.name }}</NativeSelectOption>
          </NativeSelect>
          <Button :variant="editing ? 'default' : 'outline'" class="ml-auto h-11" @click="editing = !editing">
            <template v-if="editing"><CheckIcon /> Done</template><template v-else><PencilIcon /> Edit</template>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger as-child><Button variant="ghost" size="icon" class="size-11 shrink-0" aria-label="Dashboard actions"><EllipsisVerticalIcon /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
              <DropdownMenuItem @select="openCard(null)">Add a card</DropdownMenuItem>
              <DropdownMenuItem @select="openName(false)">New dashboard</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="openName(true)">Rename</DropdownMenuItem>
              <DropdownMenuItem v-if="position > 0" @select="move(-1)">Move up in the list</DropdownMenuItem>
              <DropdownMenuItem v-if="position < store.dashboards.length - 1" @select="move(1)">Move down in the list</DropdownMenuItem>
              <DropdownMenuItem v-if="store.dashboards.length > 1" variant="destructive" @select="remove">Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Empty v-if="!current.cards.length" class="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No cards yet</EmptyTitle>
            <EmptyDescription>Add charts, totals and goals from every part of the app.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button class="h-11" @click="openCard(null)"><PlusIcon /> Add a card</Button></EmptyContent>
        </Empty>
        <div v-else class="page-columns">
          <DashboardCardView v-for="(card, i) in current.cards" :key="`${current.id}-${card.id}`" :card="card" :class="card.size === 'wide' && 'md:col-span-2'">
            <template v-if="editing" #actions>
              <!-- A row of its own, so that a long title keeps its width. -->
              <div class="-mr-2 flex basis-full justify-end">
                <Button variant="ghost" size="icon" class="size-11" :disabled="busy || i === 0" aria-label="Move card up" @click="saveCards(moved(current.cards, i, -1))"><ArrowUpIcon /></Button>
                <Button variant="ghost" size="icon" class="size-11" :disabled="busy || i === current.cards.length - 1" aria-label="Move card down" @click="saveCards(moved(current.cards, i, 1))"><ArrowDownIcon /></Button>
                <Button variant="ghost" size="icon" class="size-11" aria-label="Change card" @click="openCard(card)"><SlidersHorizontalIcon /></Button>
                <Button variant="ghost" size="icon" class="size-11" :disabled="busy" aria-label="Remove card" @click="saveCards(current.cards.filter((c) => c.id !== card.id))"><Trash2Icon /></Button>
              </div>
            </template>
          </DashboardCardView>
        </div>
        <Button v-if="current.cards.length" variant="outline" class="h-11 w-full" @click="openCard(null)"><PlusIcon /> Add a card</Button>
        <CardDialog v-model:open="cardOpen" :card="edited" :cards="current.cards" @save="saveCard" />
        <NameDialog v-model:open="nameOpen" :name="renaming ? current.name : null" @save="saveName" />
      </template>
    </DataState>
  </div>
</template>
