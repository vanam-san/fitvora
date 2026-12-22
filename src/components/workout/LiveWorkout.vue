<script setup lang="ts">
import { PauseIcon, PlayIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useClock } from '@/composables/useClock'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { elapsedAt } from '@/lib/workout'
import { useWorkoutStore } from '@/stores/workout'
import { formatDuration } from '@/utils/time'
import RestBar from './RestBar.vue'
import WorkoutEditor from './WorkoutEditor.vue'

/** The workout in progress: clock, logging and rest timer. */
const store = useWorkoutStore()
const { meta, list } = store.editor
const router = useRouter()
const confirm = useConfirm()
const { busy, run } = useNativeAction()

const now = useClock()
const paused = computed(() => meta.value?.status === 'paused')
const elapsed = computed(() => (meta.value ? formatDuration(Math.floor(elapsedAt(meta.value, now.value) / 1000)) : ''))
const sets = computed(() => list.value.items.flatMap((e) => e.sets))
const done = computed(() => sets.value.filter((s) => s.done).length)

async function finish() {
  const open = sets.value.length - done.value
  if (open) {
    const ok = await confirm({
      title: 'Finish this workout?',
      description: `${open} ${open === 1 ? 'set is' : 'sets are'} not done and will be removed.`,
      confirmLabel: 'Finish',
      cancelLabel: 'Keep going',
    })
    if (!ok) return
  }
  const id = await run('Finishing the workout', store.finish)
  if (id !== undefined) await router.push(`/history/${id}`)
}

async function discard() {
  const ok = await confirm({
    title: 'Discard this workout?',
    description: 'Everything logged in it is deleted. This cannot be undone.',
    confirmLabel: 'Discard',
    cancelLabel: 'Keep it',
    destructive: true,
  })
  if (ok) await run('Discarding the workout', store.discard)
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <div class="min-w-0 flex-1">
        <p class="text-2xl font-semibold tabular-nums" role="timer" aria-label="Workout time">{{ elapsed }}</p>
        <p class="text-muted-foreground text-sm">{{ done }} of {{ sets.length }} sets done</p>
      </div>
      <Badge v-if="paused" variant="secondary">Paused</Badge>
      <Button type="button" variant="outline" size="icon" class="size-11" :disabled="busy" :aria-label="paused ? 'Resume workout' : 'Pause workout'" @click="run('Changing the clock', () => store.setPaused(!paused))">
        <component :is="paused ? PlayIcon : PauseIcon" />
      </Button>
      <Button type="button" class="h-11" :disabled="busy || !done" @click="finish">Finish</Button>
    </div>
    <WorkoutEditor :editor="store.editor" @done="store.onSetDone" />
    <Button type="button" variant="ghost" class="text-destructive h-11 w-full" :disabled="busy" @click="discard">Discard workout</Button>
    <RestBar v-if="!paused" />
  </div>
</template>
