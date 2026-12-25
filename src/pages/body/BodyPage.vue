<script setup lang="ts">
import { ChevronRightIcon, ListIcon, PlusIcon, RulerIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import CheckInCard from '@/components/body/CheckInCard.vue'
import EnergyCard from '@/components/body/EnergyCard.vue'
import EntryDialog from '@/components/body/EntryDialog.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { useMeasureText } from '@/composables/useMeasureText'
import { goalText } from '@/lib/body'
import { dayToDate } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { useBodyStore } from '@/stores/body'
import type { MeasurementType } from '@/types/body'

/** The measurements someone keeps, with their newest values and goals. */
const store = useBodyStore()
const measure = useMeasureText()
onMounted(store.load)

const rows = computed(() =>
  store.types
    .filter((t) => t.visible)
    .map((type) => {
      const m = measure(type.unit)
      const { latest, previous } = type
      return {
        type,
        value: latest && m.text(latest.value),
        when: latest
          ? [formatDay(dayToDate(latest.date)), previous && `${m.change(previous.value, latest.value)} since ${formatDay(dayToDate(previous.date))}`].filter(Boolean).join(' · ')
          : 'Nothing logged',
        goal: goalText(type, m),
      }
    }),
)

const open = ref(false)
const logged = ref<MeasurementType | null>(null)
function log(type: MeasurementType) {
  logged.value = type
  open.value = true
}
</script>

<template>
  <div class="page">
    <PageHeader title="Body" description="Weight, body fat and your own measurements." :icon="RulerIcon">
      <template #actions>
        <Button v-if="store.weight" class="h-11" @click="log(store.weight)"><PlusIcon /> Log weight</Button>
        <Button variant="outline" class="h-11" as-child><RouterLink to="/body/measurements"><ListIcon /> Measurements</RouterLink></Button>
      </template>
    </PageHeader>
    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <div class="page-columns md:grid-rows-[auto_1fr]">
        <ul v-if="rows.length" class="bg-card divide-y rounded-lg border md:row-span-2">
          <li v-for="r in rows" :key="r.type.id" class="flex items-center">
            <RouterLink
              :to="`/body/${r.type.id}`"
              class="hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-4 text-sm outline-none focus-visible:ring-[3px]"
            >
              <span class="min-w-0 flex-1">
                <span class="block font-medium break-words">{{ r.type.name }}</span>
                <span class="text-muted-foreground block">{{ r.when }}</span>
                <span v-if="r.goal" class="text-muted-foreground block">{{ r.goal }}</span>
              </span>
              <span v-if="r.value" class="max-w-2/5 shrink-0 text-right font-medium tabular-nums">{{ r.value }}</span>
              <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
            </RouterLink>
            <Button variant="ghost" size="icon" class="size-12 shrink-0" :aria-label="`Log ${r.type.name}`" @click="log(r.type)"><PlusIcon /></Button>
          </li>
        </ul>
        <p v-else class="text-muted-foreground text-sm md:row-span-2">Every measurement is hidden. Choose what to show under Measurements.</p>
        <!-- Above the long list on a phone; next to it on a tablet. -->
        <EnergyCard class="max-md:order-first" />
        <CheckInCard />
      </div>
      <EntryDialog v-model:open="open" :type="logged" />
    </DataState>
  </div>
</template>
