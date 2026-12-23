import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'
import TimeField from '@/components/forms/TimeField.vue'
import { useSettingsStore } from '@/stores/settings'
import { chooseOption } from './selectHelpers'

enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})

async function setup(start: string) {
  const time = ref(start)
  mount(defineComponent({ components: { TimeField }, setup: () => ({ time }), template: '<TimeField id="at" v-model="time" label="Time" />' }), { attachTo: document.body })
  await flushPromises()
  return time
}

describe('TimeField', () => {
  it('is chosen from lists in the app, not from a system dialog', async () => {
    const time = await setup('07:05')
    expect(document.querySelector('input[type=time], select:not([aria-hidden])')).toBeNull()
    await chooseOption('#at', '18')
    expect(time.value).toBe('18:05')
    await chooseOption('[aria-label="Time, minutes"]', '30')
    expect(time.value).toBe('18:30')
  })

  it('names the hours like the chosen time format', async () => {
    useSettingsStore().settings.timeFormat = '12h'
    const time = await setup('07:00')
    expect(document.querySelector('#at')?.textContent).toContain('AM')
    await chooseOption('#at', new Date(2024, 0, 1, 13).toLocaleTimeString('en-US', { hour: 'numeric' }))
    expect(time.value).toBe('13:00')
  })
})
