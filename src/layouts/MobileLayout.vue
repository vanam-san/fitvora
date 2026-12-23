<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { RouterView } from 'vue-router'
import MobileBottomNav from '@/components/layout/MobileBottomNav.vue'
import MobileDrawer from '@/components/layout/MobileDrawer.vue'
import MobileTopBar from '@/components/layout/MobileTopBar.vue'
import SkipLink from '@/components/layout/SkipLink.vue'
import ErrorBoundary from '@/components/shared/ErrorBoundary.vue'
import { useDrawerSwipe } from '@/composables/useDrawerSwipe'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
useDrawerSwipe(useTemplateRef<HTMLElement>('content'), 'open', () => (ui.mobileDrawerOpen = true))
</script>

<template>
  <div class="flex h-svh flex-col overflow-hidden">
    <SkipLink />
    <MobileTopBar />
    <!-- Bottom padding keeps content clear of the fixed bottom navigation. -->
    <main
      id="main-content"
      ref="content"
      class="min-h-0 flex-1 touch-pan-y touch-pinch-zoom overflow-x-hidden overflow-y-auto pb-[calc(4rem+var(--safe-bottom))] outline-none"
      tabindex="-1"
    >
      <ErrorBoundary>
        <RouterView />
      </ErrorBoundary>
    </main>
    <MobileBottomNav />
    <MobileDrawer />
  </div>
</template>
