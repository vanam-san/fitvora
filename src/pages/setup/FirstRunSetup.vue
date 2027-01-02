<script setup lang="ts">
import { MonitorIcon, MoonIcon, SunIcon } from '@lucide/vue'
import { useEventListener } from '@vueuse/core'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import RestDurationField from '@/components/forms/RestDurationField.vue'
import UnitFields from '@/components/forms/UnitFields.vue'
import ProfileFields from '@/components/profile/ProfileFields.vue'
import AppLogo from '@/components/shared/AppLogo.vue'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { isTauri } from '@/composables/usePlatform'
import { restoreBackup } from '@/services/userData'
import { useAppearanceStore } from '@/stores/appearance'
import { useSetupStore } from '@/stores/setup'

const setup = useSetupStore()
const appearance = useAppearanceStore()
const confirm = useConfirm()
const { busy, run } = useNativeAction()

const STEPS = [
  { title: 'Welcome to Fitvora', text: 'Your training log stays on this device. First, choose your units.' },
  { title: 'Choose a theme', text: 'System follows your device.' },
  { title: 'Rest between sets', text: 'How long do you usually rest? Each routine can set its own.' },
  // The profile is in the database, which the browser preview does not have.
  ...(isTauri() ? [{ title: 'About you', text: 'Optional: for your BMI, daily calories and walking distance.' }] : []),
]

const themes = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'system', label: 'System', icon: MonitorIcon },
] as const
const mode = computed({ get: () => appearance.mode, set: (value) => appearance.setMode(value) })

const step = ref(0)
const heading = useTemplateRef<HTMLHeadingElement>('heading')

async function go(next: number) {
  if (next >= STEPS.length) return setup.finish()
  step.value = Math.max(0, next)
  await nextTick()
  heading.value?.focus()
}

// The Android back button sends Escape while `data-state` is "open" (useBackDismiss):
// from the second step on it goes back one step instead of leaving the app.
useEventListener(document, 'keydown', (e: KeyboardEvent) => {
  if (e.key === 'Escape' && step.value > 0) void go(step.value - 1)
})
</script>

<template>
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="setup-title"
    :data-state="step > 0 ? 'open' : 'closed'"
    class="flex h-svh flex-col overflow-y-auto pt-[var(--safe-top)] pb-[var(--safe-bottom)]"
  >
    <div class="m-auto w-full max-w-md space-y-8 p-6">
      <div class="space-y-3">
        <AppLogo :size="56" />
        <p class="text-muted-foreground text-sm">Step {{ step + 1 }} of {{ STEPS.length }}</p>
        <h1 id="setup-title" ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ STEPS[step]?.title }}</h1>
        <p class="text-muted-foreground text-sm">{{ STEPS[step]?.text }}</p>
      </div>

      <UnitFields v-if="step === 0" />
      <ChoiceGroup v-else-if="step === 1" v-model="mode" label="Theme" :options="themes" />
      <RestDurationField v-else-if="step === 2" />
      <ProfileFields v-else />

      <div class="flex items-center gap-2">
        <Button v-if="step > 0" variant="outline" class="h-11" @click="go(step - 1)">Back</Button>
        <Button v-else variant="ghost" class="h-11" @click="setup.finish()">Skip</Button>
        <Button class="ml-auto h-11 min-w-28" @click="go(step + 1)">
          {{ step === STEPS.length - 1 ? 'Start' : 'Next' }}
        </Button>
      </div>
      <Button v-if="step === 0 && isTauri()" variant="outline" class="h-11 w-full" :disabled="busy" @click="run('Restore', () => restoreBackup(confirm, true))">
        Restore a backup
      </Button>
      <p class="text-muted-foreground text-xs">You can change all of this later in Settings.</p>
    </div>
  </div>
</template>
