<script setup lang="ts">
/** Category colour; an outline when there is none. */
defineProps<{ colour?: string | null }>()
</script>

<template>
  <span
    class="size-2.5 shrink-0 rounded-full"
    :class="!colour && 'border-muted-foreground/60 border'"
    :style="colour ? { backgroundColor: colour } : undefined"
    aria-hidden="true"
  />
</template>
