import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it } from 'vitest'
import ConfirmDialog from '@/components/shared/ConfirmDialog.vue'
import { useConfirm } from '@/composables/useConfirm'

beforeEach(() => setActivePinia(createPinia()))
enableAutoUnmount(afterEach)

async function answer(act: (dialog: Element) => void): Promise<boolean> {
  mount(ConfirmDialog, { attachTo: document.body })
  const result = useConfirm()({ title: 'Delete it?', confirmLabel: 'Delete', destructive: true })
  await flushPromises()
  act(document.querySelector('[role=alertdialog]')!)
  return result
}
const press = (text: string) => (dialog: Element) => [...dialog.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!.click()

it('resolves to true from the confirm button', async () => {
  expect(await answer(press('Delete'))).toBe(true)
})

it('resolves to false from the cancel button and from Escape', async () => {
  expect(await answer(press('Cancel'))).toBe(false)
  expect(await answer((d) => d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))).toBe(false)
})
