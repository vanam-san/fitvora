<script setup lang="ts">
import { SettingsIcon } from '@lucide/vue'
import { computed, onMounted, useTemplateRef, watch, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import PageHeader from '@/components/shared/PageHeader.vue'
import { findSection, childPath } from '@/config/navigation'
import { useActiveSection } from '@/composables/useActiveSection'
import AboutSettings from './AboutSettings.vue'
import AppearanceSettings from './AppearanceSettings.vue'
import DataSettings from './DataSettings.vue'
import GeneralSettings from './GeneralSettings.vue'
import ProfileSettings from './ProfileSettings.vue'
import RestTimerSettings from './RestTimerSettings.vue'
import UnitSettings from './UnitSettings.vue'

const settings = findSection('settings')!
const { slug } = useActiveSection()
const current = computed(() => settings.children?.find((c) => c.slug === slug.value))

const pages: Record<string, Component> = {
  general: GeneralSettings,
  profile: ProfileSettings,
  units: UnitSettings,
  'rest-timer': RestTimerSettings,
  appearance: AppearanceSettings,
  'your-data': DataSettings,
  about: AboutSettings,
}

// On a phone the tabs are wider than the screen: keep the open one in view.
const tabs = useTemplateRef<HTMLElement>('tabs')
const showTab = () => tabs.value?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
onMounted(showTab)
watch(slug, showTab, { flush: 'post' })
</script>

<template>
  <div class="page space-y-6">
    <PageHeader title="Settings" description="Your preferences are kept on this device." :icon="SettingsIcon" />

    <div class="flex flex-col gap-6 md:flex-row">
      <nav ref="tabs" aria-label="Settings sections" class="md:w-48 md:shrink-0">
        <ul class="scrollbar-thin -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
          <li v-for="item in settings.children" :key="item.slug" class="shrink-0">
            <RouterLink
              :to="childPath(settings, item.slug)"
              class="flex h-9 items-center rounded-md px-3 text-sm whitespace-nowrap transition-colors"
              :class="slug === item.slug ? 'bg-accent text-accent-foreground font-medium' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
              :aria-current="slug === item.slug ? 'page' : undefined"
            >
              {{ item.title }}
            </RouterLink>
          </li>
        </ul>
      </nav>

      <div class="min-w-0 flex-1">
        <component :is="pages[current.slug]" v-if="current && pages[current.slug]" />
      </div>
    </div>
  </div>
</template>
