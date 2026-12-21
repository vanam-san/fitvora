<script setup lang="ts">
defineProps<{ size?: number }>()
</script>

<template>
  <!-- The app icon (src-tauri/app-icon.svg): a white dumbbell on near-black. -->
  <svg :width="size ?? 28" :height="size ?? 28" viewBox="0 0 1024 1024" aria-hidden="true" class="shrink-0">
    <rect x="64" y="64" width="896" height="896" rx="208" fill="#18181b" />
    <g fill="#ffffff">
      <rect x="300" y="484" width="424" height="56" rx="28" />
      <rect x="272" y="332" width="84" height="360" rx="36" />
      <rect x="668" y="332" width="84" height="360" rx="36" />
      <rect x="196" y="412" width="64" height="200" rx="28" />
      <rect x="764" y="412" width="64" height="200" rx="28" />
    </g>
  </svg>
</template>
