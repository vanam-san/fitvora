<script setup lang="ts">
import { TimerIcon, XIcon } from '@lucide/vue'
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useClock } from '@/composables/useClock'
import { useSettingsStore } from '@/stores/settings'
import { useWorkoutStore } from '@/stores/workout'
import { formatDuration } from '@/utils/time'

const store = useWorkoutStore()
const prefs = useSettingsStore()
const now = useClock(250)
const left = computed(() => (store.restEndsAt === null ? 0 : Math.max(0, Math.ceil((store.restEndsAt - now.value) / 1000))))
const percent = computed(() => (store.restLength ? Math.min(100, (left.value / store.restLength) * 100) : 0))
</script>

<template>
  <div class="bg-background sticky bottom-0 z-10 -mx-4 border-t px-4 py-2 sm:mx-0 sm:rounded-t-lg sm:border-x">
    <div v-if="store.restEndsAt !== null" role="group" aria-label="Rest timer" class="space-y-2">
      <Progress :model-value="percent" class="h-1" aria-label="Rest left" />
      <div class="flex items-center gap-2">
        <p class="min-w-0 flex-1 text-sm">Rest <span role="timer" class="ml-1 text-xl font-semibold tabular-nums">{{ formatDuration(left) }}</span></p>
        <Button type="button" variant="outline" class="h-11 px-3" aria-label="15 seconds less rest" @click="store.adjustRest(-15)">−15</Button>
        <Button type="button" variant="outline" class="h-11 px-3" aria-label="15 seconds more rest" @click="store.adjustRest(15)">+15</Button>
        <Button type="button" variant="ghost" class="h-11 px-3" aria-label="Skip rest" @click="store.skipRest()"><XIcon /> Skip</Button>
      </div>
    </div>
    <Button v-else type="button" variant="ghost" class="h-11 w-full" @click="store.startRest(prefs.settings.restSeconds)">
      <TimerIcon /> Start rest, {{ formatDuration(prefs.settings.restSeconds) }}
    </Button>
  </div>
</template>
