<script setup lang="ts">
import { CalendarIcon, ClipboardIcon, CopyIcon, PencilIcon, PlayIcon, Share2Icon, Trash2Icon, TrophyIcon } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import StatCard from '@/components/shared/StatCard.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import WorkoutDateDialog from '@/components/workout/WorkoutDateDialog.vue'
import WorkoutEditor from '@/components/workout/WorkoutEditor.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useLoader } from '@/composables/useLoader'
import { useNativeAction } from '@/composables/useNativeAction'
import { goUp, openedFrom } from '@/composables/useParentPage'
import { useWorkoutEditor } from '@/composables/useWorkoutEditor'
import { dayToDate, localDay } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { formatDistance, formatWeight } from '@/lib/units'
import { RECORD_LABEL, formatRecord, formatSet, shareText, workoutTotals } from '@/lib/workout'
import { db } from '@/services/db'
import { runtimePlatform } from '@/services/native'
import { useSettingsStore } from '@/stores/settings'
import { useWorkoutStore } from '@/stores/workout'
import type { WorkoutRecord } from '@/types/training'
import { formatDuration } from '@/utils/time'

/** One finished or planned workout: summary, editing, and doing it again. */
const props = defineProps<{ id: number | null }>()
const router = useRouter()
const session = useWorkoutStore()
const prefs = useSettingsStore()
const confirm = useConfirm()
const { busy, run } = useNativeAction()
const editor = useWorkoutEditor()
const { meta, name, notes, list } = editor

/** The page it was opened from as it was left, else History. */
const parent = openedFrom({ '/': 'Today', '/history': 'History', '/progress': 'Progress', '/records': 'Personal records', '/statistics': 'Statistics' }, '/history')

const editing = ref(false)
const records = ref<WorkoutRecord[]>([])

const { status, error, load } = useLoader(async () => {
  // `/history/new` has no page, and the workout in progress is on Today.
  if (props.id === null) return void router.replace('/')
  const workout = await db.workoutGet(props.id)
  if (workout.status === 'active' || workout.status === 'paused') return void router.replace('/')
  editor.set(workout)
  records.value = workout.status === 'completed' ? await db.workoutRecords(workout.id) : []
})
watch(() => props.id, load, { immediate: true })

const planned = computed(() => meta.value?.status === 'planned')
const totals = computed(() => workoutTotals(list.value.items))
const units = computed(() => prefs.settings)

/** Save what is still open; stops the action when that fails, with the reason on the page. */
async function settled() {
  if (!(await editor.flush())) throw new Error(editor.saveError.value ?? 'The workout could not be saved.')
}
onBeforeRouteLeave(async () => {
  if (await editor.flush()) return true
  return confirm({
    title: 'Leave without saving?',
    description: `The last changes could not be saved: ${editor.saveError.value}`,
    confirmLabel: 'Leave',
    cancelLabel: 'Stay',
    destructive: true,
  })
})
onBeforeUnmount(() => editor.set(null))

const closeEditing = () =>
  run('Saving the workout', async () => {
    await settled()
    editing.value = false
    if (props.id !== null && !planned.value) records.value = await db.workoutRecords(props.id)
  })

const start = () =>
  run('Starting the workout', async () => {
    await settled()
    await session.startPlanned(props.id!)
    await router.push('/')
  })

/** A computer has no share menu: the text goes to the clipboard, to paste anywhere. */
const canShare = runtimePlatform() === 'android'
const share = () =>
  run(canShare ? 'Sharing the workout' : 'Copying the text', async () => {
    await settled()
    const text = shareText(editor.current()!, prefs.settings)
    if (canShare) return db.shareText(text)
    await navigator.clipboard.writeText(text)
    toast.success('Workout copied as text')
  })

const dialog = ref<'copy' | 'move' | null>(null)
const moveHint = computed(() => (planned.value ? 'Today or a later day.' : 'Today or an earlier day.'))
const pick = (date: Date) =>
  run(dialog.value === 'copy' ? 'Copying the workout' : 'Moving the workout', async () => {
    await settled()
    const day = localDay(date)
    if (dialog.value === 'copy') {
      await db.workoutCopy(props.id!, day, localDay())
      toast.success(`Planned for ${formatDay(date)}`, { description: 'Start it from Today.' })
    } else {
      await db.workoutMove(props.id!, day, localDay())
      await load()
      toast.success(`Moved to ${formatDay(date)}`)
    }
    dialog.value = null
  })

async function remove() {
  const ok = await confirm({
    title: `Delete “${name.value}”?`,
    description: 'The workout and its sets are deleted. This cannot be undone.',
    confirmLabel: 'Delete',
    destructive: true,
    respectSkipSetting: true,
  })
  if (!ok) return
  await run('Deleting the workout', async () => {
    await editor.flush()
    await db.workoutDelete(props.id!)
    editor.set(null)
    await goUp(router, parent.to)
  })
}
</script>

<template>
  <div class="page max-w-3xl">
    <BackLink :to="parent.to">{{ parent.title }}</BackLink>
    <DataState :status="status" :error="error" @retry="load">
      <template v-if="meta">
        <div v-if="editing" class="space-y-4">
          <WorkoutEditor :editor="editor" />
          <Button class="h-11 w-full" :disabled="busy" @click="closeEditing">Done editing</Button>
        </div>
        <div v-else class="space-y-5">
          <header class="space-y-1">
            <div class="flex items-start gap-2">
              <h2 class="min-w-0 flex-1 text-xl font-semibold break-words">{{ name }}</h2>
              <Badge v-if="planned" variant="secondary">Planned</Badge>
            </div>
            <p class="text-muted-foreground text-sm">{{ formatDay(dayToDate(meta.date)) }}</p>
          </header>

          <Button v-if="planned" class="h-11 w-full" :disabled="busy" @click="start"><PlayIcon /> Start now</Button>
          <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard title="Time" :value="formatDuration(meta.elapsedMs / 1000)" />
            <StatCard title="Sets" :value="String(totals.sets)" />
            <StatCard v-if="totals.volumeKg" title="Volume" :value="formatWeight(totals.volumeKg, units.weightUnit, units.locale)" />
            <StatCard v-if="totals.distanceM" title="Distance" :value="formatDistance(totals.distanceM, units.distanceUnit, units.locale)" />
          </div>

          <section v-if="records.length" aria-labelledby="records-heading" class="space-y-2">
            <h3 id="records-heading" class="text-sm font-medium">New records</h3>
            <ul class="divide-y rounded-lg border">
              <li v-for="r in records" :key="`${r.exerciseName}-${r.exerciseType}`" class="flex min-h-12 items-center gap-3 px-3 py-2 text-sm">
                <TrophyIcon class="text-primary size-4 shrink-0" aria-hidden="true" />
                <span class="min-w-0 flex-1"><span class="block font-medium break-words">{{ r.exerciseName }}</span><span class="text-muted-foreground">{{ RECORD_LABEL[r.exerciseType] }}</span></span>
                <span class="font-medium tabular-nums">{{ formatRecord(r, units) }}</span>
              </li>
            </ul>
          </section>

          <section aria-labelledby="sets-heading" class="space-y-2">
            <h3 id="sets-heading" class="text-sm font-medium">Exercises</h3>
            <p v-if="!list.items.length" class="text-muted-foreground text-sm">No exercises.</p>
            <div v-for="e in list.items" :key="e.key" class="bg-card space-y-1 rounded-lg border p-3 text-sm">
              <p class="font-medium break-words">{{ e.name }}</p>
              <p v-if="e.notes" class="text-muted-foreground break-words whitespace-pre-line">{{ e.notes }}</p>
              <ol>
                <li v-for="(s, i) in e.sets" :key="s.key" class="flex gap-3 tabular-nums">
                  <span class="text-muted-foreground w-5 shrink-0">{{ i + 1 }}</span>
                  <span class="min-w-0 break-words">
                    {{ formatSet(s, units) }}
                    <span v-if="!planned && !s.done" class="text-muted-foreground">(not done)</span>
                    <span v-if="s.notes" class="text-muted-foreground block">{{ s.notes }}</span>
                  </span>
                </li>
              </ol>
            </div>
          </section>

          <section v-if="notes" aria-labelledby="notes-heading" class="space-y-1">
            <h3 id="notes-heading" class="text-sm font-medium">Notes</h3>
            <p class="text-sm break-words whitespace-pre-line">{{ notes }}</p>
          </section>

          <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>button]:h-11">
            <Button variant="outline" :disabled="busy" @click="editing = true"><PencilIcon /> Edit</Button>
            <Button variant="outline" :disabled="busy" @click="share"><component :is="canShare ? Share2Icon : ClipboardIcon" /> {{ canShare ? 'Share' : 'Copy as text' }}</Button>
            <Button variant="outline" :disabled="busy" @click="dialog = 'copy'"><CopyIcon /> Do again</Button>
            <Button variant="outline" :disabled="busy" @click="dialog = 'move'"><CalendarIcon /> Move</Button>
            <Button variant="outline" class="text-destructive col-span-2" :disabled="busy" @click="remove"><Trash2Icon /> Delete</Button>
          </div>
        </div>
        <WorkoutDateDialog
          :open="dialog !== null"
          :title="dialog === 'copy' ? 'Do it again' : 'Move to another day'"
          :description="dialog === 'copy' ? 'Plans a copy for today or a later day.' : moveHint"
          :confirm-label="dialog === 'copy' ? 'Plan copy' : 'Move'"
          :start="dialog === 'copy' ? new Date() : dayToDate(meta.date)"
          :busy="busy"
          @update:open="(o) => !o && (dialog = null)"
          @pick="pick"
        />
      </template>
    </DataState>
  </div>
</template>
