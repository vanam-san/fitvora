<script setup lang="ts">
import { ClipboardListIcon, EllipsisVerticalIcon, PlusIcon } from '@lucide/vue'
import { onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import ColourDot from '@/components/shared/ColourDot.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useNativeAction } from '@/composables/useNativeAction'
import { useDeleteRoutine } from '@/composables/useDeleteRoutine'
import { moved } from '@/lib/order'
import { useRoutinesStore } from '@/stores/routines'

const store = useRoutinesStore()
const { busy, run } = useNativeAction()
const deleteRoutine = useDeleteRoutine()
onMounted(store.load)

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const move = (index: number, by: -1 | 1) =>
  run('Moving the routine', () => store.reorder(moved(store.routines, index, by).map((r) => r.id)))
</script>

<template>
  <div class="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Routines" description="Saved workouts with planned sets, reps and rest." :icon="ClipboardListIcon">
      <template v-if="store.status === 'ready' && store.routines.length" #actions>
        <Button class="h-11" as-child><RouterLink to="/routines/new"><PlusIcon /> New routine</RouterLink></Button>
      </template>
    </PageHeader>

    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <Empty v-if="!store.routines.length" class="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><ClipboardListIcon /></EmptyMedia>
          <EmptyTitle>No routines yet</EmptyTitle>
          <EmptyDescription>A routine is a workout you repeat, such as a push day.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button class="h-11" as-child><RouterLink to="/routines/new"><PlusIcon /> New routine</RouterLink></Button>
        </EmptyContent>
      </Empty>

      <ul v-else class="bg-card divide-y rounded-lg border">
        <li v-for="(r, i) in store.routines" :key="r.id" class="flex items-center">
          <RouterLink
            :to="`/routines/${r.id}`"
            class="focus-visible:ring-ring/50 flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 pl-4 outline-none focus-visible:ring-[3px]"
          >
            <ColourDot :colour="r.colour" />
            <span class="min-w-0">
              <span class="block font-medium break-words">{{ r.name }}</span>
              <span class="text-muted-foreground block text-sm">{{ count(r.exerciseCount, 'exercise') }} · {{ count(r.setCount, 'set') }}</span>
            </span>
          </RouterLink>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="ghost" size="icon" class="size-12 shrink-0" :aria-label="`Actions for ${r.name}`"><EllipsisVerticalIcon /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
              <DropdownMenuItem :disabled="busy" @select="run('Duplicating the routine', () => store.duplicate(r.id))">Duplicate</DropdownMenuItem>
              <DropdownMenuItem :disabled="busy || i === 0" @select="move(i, -1)">Move up</DropdownMenuItem>
              <DropdownMenuItem :disabled="busy || i === store.routines.length - 1" @select="move(i, 1)">Move down</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" :disabled="busy" @select="deleteRoutine(r)">Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </DataState>
  </div>
</template>
