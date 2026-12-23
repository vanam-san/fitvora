<script setup lang="ts">
import { computed, onMounted, useId } from 'vue'
import ChoiceGroup from '@/components/forms/ChoiceGroup.vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import HeightField from '@/components/forms/HeightField.vue'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useNativeAction } from '@/composables/useNativeAction'
import { dayToDate, localDay } from '@/lib/dates'
import { ACTIVITIES, SEXES } from '@/lib/energy'
import { useProfileStore } from '@/stores/profile'
import type { Activity, Profile, Sex } from '@/types/profile'

/** Height, sex, date of birth and activity. Every change is saved at once. */
const store = useProfileStore()
const { run } = useNativeAction()
const id = useId()
onMounted(store.load)

const save = (change: Partial<Profile>) => run('Saving the profile', () => store.save(change))
const height = computed({ get: () => store.profile.heightCm, set: (heightCm) => void save({ heightCm }) })
const born = computed(() => (store.profile.bornOn ? dayToDate(store.profile.bornOn) : undefined))
const setBorn = (date: Date | undefined) => date && void save({ bornOn: localDay(date) })
const activity = computed({ get: () => store.profile.activity ?? undefined, set: (value: Activity | undefined) => value && void save({ activity: value }) })
</script>

<template>
  <div class="space-y-5">
    <HeightField v-model="height" />
    <div class="space-y-1.5 [&_button]:h-11">
      <Label :for="`${id}-born`">Date of birth</Label>
      <DatePicker :id="`${id}-born`" :max="new Date()" :model-value="born" @update:model-value="setBorn" />
    </div>
    <div class="space-y-1.5">
      <p class="text-sm font-medium" aria-hidden="true">Sex</p>
      <ChoiceGroup :model-value="(store.profile.sex ?? '') as Sex" label="Sex" :options="SEXES" @update:model-value="(sex) => save({ sex })" />
      <p class="text-muted-foreground text-xs">The calorie formula only knows these two.</p>
    </div>
    <div class="space-y-1.5">
      <Label :for="`${id}-activity`">Activity level</Label>
      <NativeSelect :id="`${id}-activity`" v-model="activity" class="h-auto min-h-11 w-full" placeholder="Choose">
        <NativeSelectOption v-for="a in ACTIVITIES" :key="a.value" :value="a.value">{{ a.label }}: {{ a.hint.toLowerCase() }}</NativeSelectOption>
      </NativeSelect>
    </div>
  </div>
</template>
