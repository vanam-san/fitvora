<script setup lang="ts">
/** The values of a chart as text, for screen readers and exact numbers. */
defineProps<{ caption: string; rows: { name: string; value: string }[] }>()
</script>

<template>
  <details class="text-sm">
    <summary class="text-muted-foreground focus-visible:ring-ring/50 flex min-h-11 cursor-pointer items-center rounded-md outline-none focus-visible:ring-[3px]">Show as a table</summary>
    <table class="w-full">
      <caption class="sr-only">{{ caption }}</caption>
      <tbody>
        <tr v-for="r in rows" :key="r.name" class="border-b last:border-0">
          <th scope="row" class="py-2 pr-3 text-left font-normal">{{ r.name }}</th>
          <td class="py-2 text-right tabular-nums">{{ r.value }}</td>
        </tr>
      </tbody>
    </table>
  </details>
</template>
