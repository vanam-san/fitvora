<script setup lang="ts">
import { ArrowLeftIcon } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { goUp } from '@/composables/useParentPage'

/** Link to the page above. */
defineProps<{ to: string }>()
const router = useRouter()
</script>

<template>
  <a
    :href="to"
    class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm outline-none focus-visible:ring-[3px]"
    @click.prevent="goUp(router, to)"
  >
    <ArrowLeftIcon class="size-4" aria-hidden="true" /> <slot />
  </a>
</template>
