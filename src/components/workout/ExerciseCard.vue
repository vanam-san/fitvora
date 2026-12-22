<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon, EllipsisVerticalIcon, LinkIcon, PlusIcon, StickyNoteIcon, UnlinkIcon, XIcon } from '@lucide/vue'
import { computed, ref } from 'vue'
import CountField from '@/components/forms/CountField.vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import type { ExerciseItem, WorkoutEditor } from '@/composables/useWorkoutEditor'
import { dayToDate } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { moved } from '@/lib/order'
import { linkedToNext, linkedToPrevious } from '@/lib/superset'
import { formatSet } from '@/lib/workout'
import { useExercisesStore } from '@/stores/exercises'
import { useSettingsStore } from '@/stores/settings'
import { formatDuration } from '@/utils/time'
import SetRow from './SetRow.vue'

const props = defineProps<{ editor: WorkoutEditor; index: number }>()
const emit = defineEmits<{ done: [set: number] }>()
const item = defineModel<ExerciseItem>({ required: true })
const library = useExercisesStore()
const prefs = useSettingsStore()

const list = computed(() => props.editor.list.value)
const withPrevious = computed(() => linkedToPrevious(list.value, props.index))
const withNext = computed(() => linkedToNext(list.value, props.index))
const following = computed(() => list.value.items[props.index + 1])
const colour = computed(() => library.categoryById.get(library.byId.get(item.value.exerciseId ?? 0)?.categoryId ?? 0)?.colour)
const last = computed(() => {
  const found = props.editor.last.value.get(item.value.exerciseId ?? 0)
  return found && `${formatDay(dayToDate(found.date))}: ${found.sets.map((s) => formatSet(s, prefs.settings)).join(', ')}`
})
const headings = computed(() => {
  const { weightUnit, distanceUnit } = prefs.settings
  switch (item.value.exerciseType) {
    case 'weight_reps':
      return [weightUnit, 'Reps']
    case 'reps':
      return ['Reps']
    case 'distance_time':
      return [distanceUnit, 'Time']
    default:
      return ['Time']
  }
})
const details = ref(false)
const restHint = computed(() =>
  item.value.restSeconds === null ? `Default, ${formatDuration(prefs.settings.restSeconds)}` : formatDuration(item.value.restSeconds),
)
</script>

<template>
  <section class="bg-card space-y-3 rounded-lg border p-3" :class="(withPrevious || withNext) && 'border-l-primary border-l-4'" :aria-label="item.name">
    <div class="flex items-center gap-2">
      <ColourDot :colour="colour" />
      <h3 class="min-w-0 flex-1 text-sm font-medium break-words">{{ item.name }}</h3>
      <Badge v-if="withPrevious || withNext" variant="secondary">Superset</Badge>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button type="button" variant="ghost" size="icon" class="-mr-2 size-11 shrink-0" :aria-label="`More for ${item.name}`"><EllipsisVerticalIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="max-w-72 [&_[role=menuitem]]:min-h-11">
          <DropdownMenuItem @select="details = !details"><StickyNoteIcon /> {{ details ? 'Hide notes and rest' : 'Notes and rest' }}</DropdownMenuItem>
          <DropdownMenuItem v-if="following" @select="editor.toggleLink(index)">
            <component :is="withNext ? UnlinkIcon : LinkIcon" /> {{ withNext ? 'Unlink from' : 'Superset with' }} {{ following.name }}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem :disabled="index === 0" @select="editor.move(index, -1)"><ArrowUpIcon /> Move up</DropdownMenuItem>
          <DropdownMenuItem :disabled="!following" @select="editor.move(index, 1)"><ArrowDownIcon /> Move down</DropdownMenuItem>
          <DropdownMenuItem @select="editor.remove(index)"><XIcon /> Remove exercise</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <p v-if="last" class="text-muted-foreground text-xs break-words">Last time, {{ last }}</p>
    <p v-if="item.notes && !details" class="text-sm break-words whitespace-pre-line">{{ item.notes }}</p>
    <div v-if="details" class="space-y-3">
      <Textarea v-model="item.notes" rows="2" maxlength="1000" placeholder="Notes" :aria-label="`Notes for ${item.name}`" />
      <CountField
        v-if="!withNext"
        v-model="item.restSeconds"
        :label="withPrevious ? 'Rest after superset (s)' : 'Rest (s)'"
        :min="0"
        :max="3600"
        :step="15"
        optional
        placeholder="–"
        :start="prefs.settings.restSeconds"
        :hint="restHint"
      />
    </div>

    <div v-if="item.sets.length" class="space-y-1.5">
      <div class="text-muted-foreground flex gap-1.5 text-center text-xs" aria-hidden="true">
        <span class="w-5 shrink-0" />
        <span v-for="h in headings" :key="h" class="min-w-0 flex-1">{{ h }}</span>
        <span class="w-11 shrink-0">Done</span>
        <span class="-mr-2 w-9 shrink-0" />
      </div>
      <ol class="space-y-1.5">
        <SetRow
          v-for="(s, i) in item.sets"
          :key="s.key"
          v-model="item.sets[i]!"
          :index="i"
          :count="item.sets.length"
          :exercise-name="item.name"
          :type="item.exerciseType"
          @settle="editor.settle(item.sets[i]!)"
          @done="emit('done', i)"
          @move="(by) => (item.sets = moved(item.sets, i, by))"
          @remove="item.sets.splice(i, 1)"
        />
      </ol>
    </div>
    <Button type="button" variant="ghost" class="h-11 w-full" :aria-label="`Add a set to ${item.name}`" :disabled="item.sets.length >= 100" @click="editor.addSet(item)"><PlusIcon /> Add set</Button>
  </section>
</template>
