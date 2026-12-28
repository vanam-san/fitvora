<script setup lang="ts">
import FoodPresetsPage from './FoodPresetsPage.vue'
import MealPresetsPage from './MealPresetsPage.vue'

/** The pages below Nutrition, by their slug in the navigation. */
defineProps<{ slug: string }>()
</script>

<template>
  <MealPresetsPage v-if="slug === 'meal-presets'" />
  <FoodPresetsPage v-else />
</template>
