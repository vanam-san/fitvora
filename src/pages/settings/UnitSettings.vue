<script setup lang="ts">
import UnitFields from '@/components/forms/UnitFields.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle class="text-base">Weight and distance</CardTitle>
      <CardDescription>You can switch at any time. What you have logged stays the same and is shown in the new units.</CardDescription>
    </CardHeader>
    <CardContent><UnitFields /></CardContent>
  </Card>
</template>
