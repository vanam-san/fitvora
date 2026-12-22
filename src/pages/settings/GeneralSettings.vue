<script setup lang="ts">
import { toast } from 'vue-sonner'
import FormulaSelect from '@/components/forms/FormulaSelect.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { START_PAGES, type MotionPreference } from '@/config/settings'
import { useConfirm } from '@/composables/useConfirm'
import { useSettingsStore } from '@/stores/settings'

const store = useSettingsStore()
const confirm = useConfirm()

async function resetSettings() {
  if (!(await confirm({ title: 'Reset settings?', description: 'General, unit, rest timer, training reminder and calculator settings return to their defaults. Appearance is kept.', confirmLabel: 'Reset' }))) return
  store.reset()
  toast.success('Settings reset')
}
</script>
<template>
  <div class="space-y-6">
    <Card>
      <CardHeader>
        <CardTitle class="text-base">Startup</CardTitle>
        <CardDescription>Choose the page shown when the app opens.</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="flex items-center justify-between gap-4">
          <Label for="start-page">Start page</Label>
          <Select v-model="store.settings.startPage">
            <SelectTrigger id="start-page" class="w-48"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem v-for="p in START_PAGES" :key="p.path" :value="p.path">{{ p.label }}</SelectItem></SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">Behaviour</CardTitle>
      </CardHeader>
      <CardContent class="space-y-5">
        <div class="flex items-center justify-between gap-4">
          <div>
            <Label for="confirm-deletes">Confirm before deleting</Label>
            <p class="text-muted-foreground text-sm">Ask before removing workouts, sets and entries.</p>
          </div>
          <Switch id="confirm-deletes" v-model="store.settings.confirmDeletes" />
        </div>
        <div class="flex items-center justify-between gap-4">
          <div>
            <Label for="week-start">Week starts on</Label>
            <p class="text-muted-foreground text-sm">First day of the week in calendars.</p>
          </div>
          <Select :model-value="String(store.settings.weekStartsOn)" @update:model-value="(v) => (store.settings.weekStartsOn = v === '0' ? 0 : 1)">
            <SelectTrigger id="week-start" class="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Monday</SelectItem>
              <SelectItem value="0">Sunday</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="flex items-center justify-between gap-4">
          <div>
            <Label for="formula">1RM formula</Label>
            <p class="text-muted-foreground text-sm">Used to estimate your one-rep max.</p>
          </div>
          <FormulaSelect id="formula" class="w-40" />
        </div>
        <div class="flex items-center justify-between gap-4">
          <div>
            <Label for="motion">Motion</Label>
            <p class="text-muted-foreground text-sm">Reduce animations and transitions.</p>
          </div>
          <Select :model-value="store.settings.motion" @update:model-value="(v) => (store.settings.motion = v as MotionPreference)">
            <SelectTrigger id="motion" class="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="system">Follow system</SelectItem>
              <SelectItem value="reduce">Reduce</SelectItem>
              <SelectItem value="full">Full</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>

    <Card class="border-destructive/40">
      <CardHeader>
        <CardTitle class="text-base">Reset</CardTitle>
        <CardDescription>Your data is stored only on this phone.</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-wrap gap-2">
        <Button variant="outline" @click="resetSettings">Reset settings</Button>
      </CardContent>
    </Card>
  </div>
</template>
