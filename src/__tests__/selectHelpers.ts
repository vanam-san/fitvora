import { flushPromises } from '@vue/test-utils'

/** The option labels of an open drop-down list. */
export const openOptions = () => [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]

/** Open a drop-down, found by a selector, and pick the option with this text as a keyboard user would. */
export async function chooseOption(selector: string, label: string): Promise<void> {
  const field = document.querySelector<HTMLElement>(selector)
  if (!field) throw new Error(`no field ${selector}`)
  field.focus()
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await flushPromises()
  const option = openOptions().find((o) => o.textContent?.trim() === label)
  if (!option) throw new Error(`no option “${label}”: ${openOptions().map((o) => o.textContent?.trim()).join(', ')}`)
  option.focus()
  option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await flushPromises()
}
