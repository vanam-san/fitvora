<script setup lang="ts">
import { SmartphoneIcon } from '@lucide/vue'
import LoadErrorState from '@/components/shared/LoadErrorState.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { isTauri } from '@/composables/usePlatform'
import type { LoadStatus } from '@/composables/useLoader'

/** Shows the page content once its data is loaded; until then a placeholder or the error. */
defineProps<{ status: LoadStatus; error: string | null }>()
defineEmits<{ retry: [] }>()
const inApp = isTauri()
</script>

<template>
  <Empty v-if="!inApp" class="border border-dashed">
    <EmptyHeader>
      <EmptyMedia variant="icon"><SmartphoneIcon /></EmptyMedia>
      <EmptyTitle>Open this in the Fitvora app</EmptyTitle>
      <EmptyDescription>Your training data is kept on the phone, so the browser preview cannot show it.</EmptyDescription>
    </EmptyHeader>
  </Empty>
  <LoadErrorState v-else-if="status === 'error'" :message="error" @retry="$emit('retry')" />
  <div v-else-if="status !== 'ready'" class="space-y-3" role="status" aria-label="Loading">
    <Skeleton v-for="i in 4" :key="i" class="h-14 w-full" />
  </div>
  <slot v-else />
</template>
