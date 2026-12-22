<script setup lang="ts">
import { ArrowLeftIcon } from '@lucide/vue'
import { useRouter } from 'vue-router'

/** Link to the page above. Goes back when that page is the previous one, so the history stays short. */
const props = defineProps<{ to: string }>()
const router = useRouter()

function go() {
  if (window.history.state?.back === props.to) router.back()
  else void router.replace(props.to)
}
</script>

<template>
  <a
    :href="to"
    class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm outline-none focus-visible:ring-[3px]"
    @click.prevent="go"
  >
    <ArrowLeftIcon class="size-4" aria-hidden="true" /> <slot />
  </a>
</template>
