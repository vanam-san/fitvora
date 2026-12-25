<script setup lang="ts">
import { EllipsisVerticalIcon, PlusIcon, TargetIcon } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import EntryDialog from '@/components/body/EntryDialog.vue'
import GoalDialog from '@/components/body/GoalDialog.vue'
import MeasurementChart from '@/components/body/MeasurementChart.vue'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useConfirm } from '@/composables/useConfirm'
import { useLoader } from '@/composables/useLoader'
import { useMeasureText } from '@/composables/useMeasureText'
import { useNativeAction } from '@/composables/useNativeAction'
import { goalText } from '@/lib/body'
import { dayToDate } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { db } from '@/services/db'
import { useBodyStore } from '@/stores/body'
import type { Measurement } from '@/types/body'

/** One measurement: its chart, goal and every value logged. */
const props = defineProps<{ id: number | null }>()
const PAGE = 30

const store = useBodyStore()
const confirm = useConfirm()
const measure = useMeasureText()
const { busy, run } = useNativeAction()

const type = computed(() => store.types.find((t) => t.id === props.id))
const text = computed(() => measure(type.value?.unit ?? ''))
const goal = computed(() => type.value && goalText(type.value, text.value))

const entries = ref<Measurement[]>([])
const shown = ref(PAGE)
const { status, error, load } = useLoader(async () => {
  if (store.error) throw new Error(store.error)
  if (!type.value) throw new Error('This measurement no longer exists.')
  entries.value = await db.measurementList(type.value.id)
})
// Every change reloads the store, also one made in the weight check-in.
watch(() => store.types, load)
const start = async () => {
  await store.load()
  // A failed load leaves the types as they were, so the watcher does not run.
  if (store.error) await load()
}
onMounted(start)

const entryOpen = ref(false)
const goalOpen = ref(false)
const edited = ref<Measurement | null>(null)
function edit(entry: Measurement | null) {
  edited.value = entry
  entryOpen.value = true
}

async function remove(entry: Measurement) {
  const ok = await confirm({
    title: 'Delete this entry?',
    description: `${text.value.text(entry.value)} on ${formatDate(dayToDate(entry.date))}.`,
    confirmLabel: 'Delete',
    destructive: true,
    respectSkipSetting: true,
  })
  if (ok) await run('Deleting the entry', () => store.removeEntry(entry.id))
}
</script>

<template>
  <div class="page">
    <BackLink to="/body">Body</BackLink>
    <DataState :status="status" :error="error" @retry="start">
      <template v-if="type">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <h2 class="text-xl font-semibold break-words">{{ type.name }}</h2>
            <p v-if="goal" class="text-muted-foreground text-sm">{{ goal }}</p>
          </div>
          <div class="flex gap-2">
            <Button variant="outline" class="h-11" @click="goalOpen = true"><TargetIcon /> {{ type.goal ? 'Edit goal' : 'Set a goal' }}</Button>
            <Button class="h-11" @click="edit(null)"><PlusIcon /> Log</Button>
          </div>
        </div>
        <p v-if="!entries.length" class="text-muted-foreground py-6 text-center text-sm">Nothing logged yet.</p>
        <template v-else>
          <div class="page-columns">
            <MeasurementChart :type="type" :entries="entries" />
            <section aria-labelledby="entries-heading" class="space-y-2">
              <h3 id="entries-heading" class="text-sm font-medium">Entries</h3>
              <ul class="bg-card divide-y rounded-lg border">
                <li v-for="e in entries.slice(0, shown)" :key="e.id" class="flex min-h-14 items-center gap-3 pl-4 text-sm">
                  <span class="min-w-0 flex-1 py-2">
                    <span class="block">{{ formatDate(dayToDate(e.date)) }}</span>
                    <span v-if="e.notes" class="text-muted-foreground block break-words">{{ e.notes }}</span>
                  </span>
                  <span class="max-w-2/5 shrink-0 text-right font-medium tabular-nums">{{ text.text(e.value) }}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger as-child>
                      <Button variant="ghost" size="icon" class="size-12 shrink-0" :aria-label="`Actions for ${text.text(e.value)} on ${formatDate(dayToDate(e.date))}`"><EllipsisVerticalIcon /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
                      <DropdownMenuItem @select="edit(e)">Edit</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" :disabled="busy" @select="remove(e)">Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              </ul>
              <Button v-if="entries.length > shown" variant="outline" class="h-11 w-full" @click="shown += PAGE">Show more</Button>
            </section>
          </div>
        </template>
        <EntryDialog v-model:open="entryOpen" :type="type" :entry="edited" />
        <GoalDialog v-model:open="goalOpen" :type="type" />
      </template>
    </DataState>
  </div>
</template>
