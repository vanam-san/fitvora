<script setup lang="ts">
import ProfileFields from '@/components/profile/ProfileFields.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle class="text-base">Profile</CardTitle>
      <CardDescription>For your BMI, daily calories and walking distance. Your weight comes from Body. Kept on this device only.</CardDescription>
    </CardHeader>
    <CardContent><ProfileFields /></CardContent>
  </Card>
</template>
