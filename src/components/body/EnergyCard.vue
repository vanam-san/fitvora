<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useEnergy } from '@/composables/useEnergy'
import { useMeasureText } from '@/composables/useMeasureText'
import { useNativeAction } from '@/composables/useNativeAction'
import { ACTIVITIES, AIMS } from '@/lib/energy'
import { formatNumber } from '@/lib/format'
import { useGoalsStore } from '@/stores/goals'
import { useProfileStore } from '@/stores/profile'

/** BMI and the calories for a day, from the profile and the last weigh-in. */
const profile = useProfileStore()
const goals = useGoalsStore()
const measure = useMeasureText()
const { busy, run } = useNativeAction()
const { result } = useEnergy()
onMounted(() => Promise.all([profile.load(), goals.load()]))

const list = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`)
const energy = computed(() => (result.value.status === 'ready' ? result.value.energy : null))
const missing = computed(() => (result.value.status === 'missing' ? result.value.missing : []))
const healthy = computed(() => {
  const m = measure('kg')
  const whole = (kg: number) => formatNumber(Math.round(m.shown(kg)))
  return energy.value ? `${whole(energy.value.healthy[0])} to ${whole(energy.value.healthy[1])} ${m.unit}` : ''
})
const activity = computed(() => ACTIVITIES.find((a) => a.value === profile.profile.activity)?.label.toLowerCase())
const aim = computed({ get: () => profile.profile.aim, set: (value) => void run('Saving your aim', () => profile.save({ aim: value })) })
const kcal = (value: number) => `${formatNumber(value)} kcal`
const useAsGoal = (calories: number) => run('Saving the goal', () => goals.setTargets({ ...goals.targets, calories }))
</script>

<template>
  <Card v-if="profile.status === 'ready'">
    <CardHeader>
      <CardTitle class="text-base">BMI and daily calories</CardTitle>
      <CardDescription v-if="energy">Estimates for adults, not medical advice.</CardDescription>
    </CardHeader>
    <CardContent class="space-y-5 text-sm">
      <p v-if="result.status === 'minor'">These estimates are for adults, so they are not shown for people under 18.</p>
      <template v-else-if="!energy">
        <p>Add your {{ list(missing) }} to see them.</p>
        <Button v-if="missing.some((m) => m !== 'weight')" class="h-11" as-child><RouterLink to="/settings/profile">Open your profile</RouterLink></Button>
      </template>
      <template v-else>
        <div>
          <p><span class="text-2xl font-semibold tabular-nums">{{ formatNumber(energy.bmi) }}</span> <span class="ml-1">{{ energy.bmiLabel }}</span></p>
          <p class="text-muted-foreground">Healthy weight for your height: {{ healthy }}. BMI does not tell muscle from fat.</p>
        </div>
        <dl class="divide-y border-y">
          <div class="flex justify-between gap-3 py-2"><dt>At rest</dt><dd class="font-medium tabular-nums">{{ kcal(energy.rest) }}</dd></div>
          <div class="flex justify-between gap-3 py-2"><dt>With your activity ({{ activity }})</dt><dd class="shrink-0 font-medium tabular-nums">{{ kcal(energy.daily) }}</dd></div>
        </dl>
        <div class="space-y-1.5">
          <p class="text-muted-foreground text-xs font-medium" aria-hidden="true">Your weight should</p>
          <ChoiceGroup v-model="aim" label="Your weight should" :options="AIMS" />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite">
            <span class="text-2xl font-semibold tabular-nums">{{ kcal(energy.goal) }}</span> a day
            <span v-if="energy.limited" class="text-muted-foreground block">Not set below your calories at rest.</span>
          </p>
          <p v-if="goals.targets.calories === energy.goal" class="text-muted-foreground">This is your calorie goal.</p>
          <Button v-else variant="outline" class="h-11" :disabled="busy || goals.status !== 'ready'" @click="useAsGoal(energy.goal)">Use as my calorie goal</Button>
        </div>
        <Button variant="link" class="h-11 px-0" as-child><RouterLink to="/settings/profile">Change your profile</RouterLink></Button>
      </template>
    </CardContent>
  </Card>
</template>
