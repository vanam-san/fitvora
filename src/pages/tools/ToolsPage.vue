<script setup lang="ts">
import { CalculatorIcon, ChevronRightIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import PageHeader from '@/components/shared/PageHeader.vue'
import { childPath, findSection } from '@/config/navigation'
import { TOOL_DESCRIPTIONS } from './descriptions'

const section = findSection('tools')!
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Tools" :description="section.description" :icon="CalculatorIcon" />
    <ul class="space-y-2">
      <li v-for="c in section.children" :key="c.slug">
        <RouterLink
          :to="childPath(section, c.slug)"
          class="bg-card hover:bg-accent/40 focus-visible:ring-ring/50 flex min-h-16 items-center gap-3 rounded-lg border px-4 py-3 outline-none focus-visible:ring-[3px]"
        >
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium">{{ c.title }}</span>
            <span class="text-muted-foreground block text-sm">{{ TOOL_DESCRIPTIONS[c.slug] }}</span>
          </span>
          <ChevronRightIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
