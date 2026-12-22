<script setup lang="ts">
import RestDurationField from '@/components/forms/RestDurationField.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useSettingsStore } from '@/stores/settings'

const store = useSettingsStore()
const alerts = [
  { key: 'restVibrate', label: 'Vibrate' },
  { key: 'restSound', label: 'Play a sound' },
  { key: 'restNotify', label: 'Show a notification' },
] as const
</script>

<template>
  <div class="space-y-6">
    <p role="note" class="text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-sm">
      The rest timer arrives with workout logging. Your choices here are saved and will apply to it.
    </p>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">Rest between sets</CardTitle>
        <CardDescription>Used when a routine does not set its own rest.</CardDescription>
      </CardHeader>
      <CardContent class="space-y-5">
        <RestDurationField />
        <div class="flex items-center justify-between gap-4">
          <Label for="restAutoStart">Start when a set is marked done</Label>
          <Switch id="restAutoStart" v-model="store.settings.restAutoStart" />
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">When rest is over</CardTitle>
      </CardHeader>
      <CardContent class="space-y-5">
        <div v-for="a in alerts" :key="a.key" class="flex items-center justify-between gap-4">
          <Label :for="a.key">{{ a.label }}</Label>
          <Switch :id="a.key" v-model="store.settings[a.key]" />
        </div>
      </CardContent>
    </Card>
  </div>
</template>
