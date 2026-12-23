<script setup lang="ts">
import { type Component, defineAsyncComponent, defineComponent, h, onMounted } from 'vue'
import 'vue-sonner/style.css'
import CheckInDialog from '@/components/body/CheckInDialog.vue'
import CommandPalette from '@/components/layout/CommandPalette.vue'
import ConfirmDialog from '@/components/shared/ConfirmDialog.vue'
import LoadErrorState from '@/components/shared/LoadErrorState.vue'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useBackDismiss } from '@/composables/useBackDismiss'
import { useAdaptiveLayout } from '@/composables/usePlatform'
import { useReminderSync } from '@/composables/useReminderSync'
import { useStepSession } from '@/composables/useStepSession'
import { useWorkoutSession } from '@/composables/useWorkoutSession'
import { errorMessage } from '@/services/db'
import { isChunkLoadError, reloadOnceForChunkError, reportError } from '@/services/errors'
import { showDataNotice } from '@/services/userData'
import FirstRunSetup from '@/pages/setup/FirstRunSetup.vue'
import { useAppearanceStore } from '@/stores/appearance'
import { useSetupStore } from '@/stores/setup'

// Instantiating the store applies the persisted theme immediately.
const appearance = useAppearanceStore()
const setup = useSetupStore()
const { layout } = useAdaptiveLayout()
// Android back button: close overlays, then go back, then leave the app.
useBackDismiss()
useReminderSync()
useWorkoutSession()
useStepSession()
onMounted(showDataNotice)

// If a layout chunk cannot be loaded: retry once, then reload once per version
// (stale files after an update), then show a fallback with a Reload button.
const LayoutLoadError = defineComponent({
  props: { error: { type: null, default: null } },
  setup: (props) => () =>
    h(LoadErrorState, {
      title: 'The app layout failed to load',
      message: props.error ? errorMessage(props.error) : null,
      retryLabel: 'Reload',
      homeLink: false,
      onRetry: () => location.reload(),
    }),
})

function asyncLayout(loader: () => Promise<Component>) {
  return defineAsyncComponent({
    loader,
    errorComponent: LayoutLoadError,
    onError(error, retry, fail, attempts) {
      if (attempts <= 1) return retry()
      if (isChunkLoadError(error) && reloadOnceForChunkError()) return
      reportError(error, 'Loading the app layout failed')
      fail()
    },
  })
}

const DesktopLayout = asyncLayout(() => import('@/layouts/DesktopLayout.vue'))
const MobileLayout = asyncLayout(() => import('@/layouts/MobileLayout.vue'))
</script>

<template>
  <TooltipProvider :delay-duration="300">
    <FirstRunSetup v-if="!setup.done" />
    <template v-else>
      <MobileLayout v-if="layout === 'mobile'" />
      <DesktopLayout v-else />
      <CommandPalette />
      <CheckInDialog />
    </template>
    <ConfirmDialog />
    <Toaster
      :theme="appearance.isDark ? 'dark' : 'light'"
      :position="layout === 'mobile' ? 'top-center' : 'bottom-right'"
      rich-colors
      close-button
    />
  </TooltipProvider>
</template>
