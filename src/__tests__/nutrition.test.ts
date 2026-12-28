import { clearMocks, mockIPC } from '@tauri-apps/api/mocks'
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import { addDays } from '@/lib/dates'
import { foodDetails, foodForm, mealFood, nutrientText, parseNutrient, parseServings, searchByName, servingsText, totalNutrients } from '@/lib/nutrition'
import { buildRoutes } from '@/router/routes'
import { __resetStorageForTests } from '@/services/storage'
import type { Food, FoodEntry, Meal, MealFood } from '@/types/nutrition'
import { chooseOption } from './selectHelpers'

vi.mock('@/services/native', async (original) => ({ ...(await original<object>()), runtimePlatform: () => 'android', log: async () => {} }))

const TODAY = '2027-01-13'
const oats: Food = { id: 3, name: 'Oats', serving: '50 g', calories: 190.5, protein: 6.5, carbohydrates: 30, fat: 3.5, fibre: 5 }
const milk: Food = { id: 4, name: 'Whole milk', serving: '', calories: 60, protein: 3, carbohydrates: 5, fat: 3, fibre: 0 }
const details = ({ id: _, ...food }: Food) => food
const entry = (id: number, change: Partial<FoodEntry> = {}): FoodEntry => ({
  ...oats, id, foodId: 3, date: TODAY, kind: 'meal', servings: 2, ...change,
})

const inMeal = (food: Food, change: Partial<MealFood> = {}): MealFood => ({ ...details(food), kind: 'meal', servings: 1, ...change })
const breakfast: Meal = { id: 5, name: 'Usual breakfast', foods: [inMeal(oats, { servings: 2 }), inMeal(milk, { kind: 'drink' })] }

describe('nutrition values', () => {
  it('adds up servings without rounding first', () => {
    const third = { calories: 0.4, protein: 0.04, carbohydrates: 0, fat: 0, fibre: 0 }
    const total = totalNutrients([{ ...third, servings: 1 }, { ...third, servings: 1 }, { ...third, servings: 0.5 }])
    expect(total.calories).toBeCloseTo(1)
    expect(total.protein).toBeCloseTo(0.1)
    expect(nutrientText(total)).toBe('1 kcal · 0.1 g protein · 0 g carbs · 0 g fat · 0 g fibre')
    expect(totalNutrients([])).toEqual({ calories: 0, protein: 0, carbohydrates: 0, fat: 0, fibre: 0 })
    expect(nutrientText({ calories: 1234.5, protein: 12.34, carbohydrates: 5, fat: 0, fibre: 0 })).toBe('1,235 kcal · 12.3 g protein · 5 g carbs · 0 g fat · 0 g fibre')
  })

  it('reads numbers with a comma or a point, within the limits', () => {
    expect(parseNutrient('12,5', 5000)).toBe(12.5)
    expect(parseNutrient('0', 5000)).toBe(0)
    expect(parseNutrient('5000', 5000)).toBe(5000)
    for (const bad of ['5000.1', '-1', 'x', '']) expect(parseNutrient(bad, 5000), bad).toBeNull()
    expect(parseServings('0.01')).toBe(0.01)
    expect(parseServings('1000')).toBe(1000)
    for (const bad of ['0', '0.001', '1000.5', '-1']) expect(parseServings(bad), bad).toBeNull()
  })

  it('counts empty nutrients as 0', () => {
    expect(foodDetails({ ...foodForm(), name: 'Water' })).toEqual({ name: 'Water', serving: '', calories: 0, protein: 0, carbohydrates: 0, fat: 0, fibre: 0 })
    expect(foodDetails(foodForm(oats))).toEqual(details(oats))
  })

  it('keeps only the food of an entry for a meal and names its servings', () => {
    expect(mealFood(entry(1))).toEqual({ ...details(oats), kind: 'meal', servings: 2 })
    expect(servingsText({ serving: '50 g', servings: 1.5 }, 'en')).toBe('1.5 × 50 g')
    expect(servingsText({ serving: '', servings: 1 }, 'en')).toBe('1 serving')
  })

  it('finds presets by every word', () => {
    expect(searchByName([oats, milk], ' MILK who').map((f) => f.id)).toEqual([4])
    expect(searchByName([oats, milk], '')).toHaveLength(2)
    expect(searchByName([oats, milk], 'milk oats')).toEqual([])
  })

  it('moves between days across months, years and clock changes', () => {
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    let day = '2027-01-01'
    for (let i = 0; i < 365; i++) day = addDays(day, 1)
    expect(day).toBe('2028-01-01')
  })
})

type Args = Record<string, unknown>
let calls: [string, Args][] = []
let replies: Record<string, unknown> = {}

// Reading the pages for the first time can take longer than one test may.
beforeAll(async () => {
  await Promise.all([import('@/pages/nutrition/NutritionPage.vue'), import('@/pages/nutrition/FoodEntryPage.vue'), import('@/pages/nutrition/PresetsPage.vue')])
}, 60_000)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 13, 12) })
  localStorage.clear()
  __resetStorageForTests()
  setActivePinia(createPinia())
  calls = []
  replies = { food_list: [oats, milk], meal_list: [], food_day: [], food_entry_save: 9, food_save: 9 }
  mockIPC(async (cmd, args) => {
    calls.push([cmd, structuredClone(args as Args)])
    const reply = replies[cmd]
    if (reply instanceof Error) throw reply.message
    return typeof reply === 'function' ? await reply(args) : reply
  })
})
enableAutoUnmount(afterEach)
afterEach(async () => {
  settleConfirm(false)
  await flushPromises()
  vi.useRealTimers()
  window.history.replaceState(null, '')
  clearMocks()
  vi.restoreAllMocks()
})

const ran = (name: string) => calls.filter(([cmd]) => cmd === name).map(([, args]) => args)
const body = new DOMWrapper(document.body)

async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await vi.waitFor(() => expect(w.find('[aria-label=Loading]').exists() || w.html().length < 20).toBe(false))
  await flushPromises()
  /** Also finds buttons in dialogs and menus, which are outside the page. */
  const button = (text: string) => body.findAll('button, [role=menuitem]').find((b) => (b.attributes('aria-label') ?? b.text()) === text)!
  const field = (label: string) => {
    const id = body.findAll('label').find((l) => l.text() === label)!.attributes('for')
    return body.find<HTMLInputElement>(`[id="${id}"]`)
  }
  const at = () => router.currentRoute.value.fullPath
  return { w, router, button, field, at }
}

describe('journal', () => {
  it('shows the day with totals for everything and each kind', async () => {
    replies.food_day = [entry(1), entry(2, { name: 'Bread', serving: '', servings: 1, calories: 100, foodId: null }), entry(5, { ...details(milk), kind: 'drink', servings: 0.5 })]
    const { w } = await open('/nutrition')
    expect(ran('food_day')).toEqual([{ date: TODAY }])
    // 2 × 190.5 + 100 + 0.5 × 60
    expect(w.find('dl').text()).toMatch(/Calories\s*511 kcal/)
    expect(w.find('dl').text()).toMatch(/Protein\s*21 g/)
    expect(w.find('dl').text()).toMatch(/Fibre\s*15 g/)
    const section = (kind: string) => w.find(`section[aria-labelledby=${kind}-heading]`)
    expect(section('meal').text()).toContain('481 kcal')
    expect(section('meal').text()).toContain('2 × 50 g')
    expect(section('meal').text()).toContain('1 serving')
    expect(section('drink').text()).toContain('0.5 servings')
    expect(section('snack').text()).toContain('Nothing logged')
    expect(section('meal').findAll('a').map((a) => a.attributes('href'))).toEqual([`/nutrition/new?day=${TODAY}&kind=meal`, '/nutrition/1', '/nutrition/2'])
  })

  it('moves by day and keeps the day in the query', async () => {
    const { button, at } = await open('/nutrition?day=2027-01-01')
    await button('Previous day').trigger('click')
    await flushPromises()
    expect(at()).toBe('/nutrition?day=2026-12-31')
    expect(ran('food_day').at(-1)).toEqual({ date: '2026-12-31' })
    await button('Today').trigger('click')
    await flushPromises()
    expect(at()).toBe('/nutrition')
    expect(button('Today')).toBeUndefined()
    await button('Next day').trigger('click')
    await flushPromises()
    expect(at()).toBe('/nutrition?day=2027-01-14')
  })

  it('ignores a slow answer for a day that was left', async () => {
    let answer!: (entries: FoodEntry[]) => void
    const { w, button } = await open('/nutrition')
    replies.food_day = ({ date }: { date: string }) =>
      date === '2027-01-12' ? new Promise((resolve) => (answer = resolve)) : [entry(1, { name: 'Soup' })]
    await button('Previous day').trigger('click')
    await flushPromises()
    await button('Previous day').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Soup')
    answer([entry(2, { name: 'Late' })])
    await flushPromises()
    expect(w.text()).toContain('Soup')
    expect(w.text()).not.toContain('Late')
  })

  it('shows an error and tries again', async () => {
    replies.food_day = new Error('disk full')
    const { w, button } = await open('/nutrition')
    expect(w.text()).toContain('disk full')
    replies.food_day = [entry(1)]
    await button('Try again').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Oats')
  })
})

describe('entry', () => {
  it('logs a typed food on the day and kind it was opened for', async () => {
    const { w, field, at } = await open('/nutrition/new?day=2027-01-10&kind=drink')
    const add = () => w.find('button[type=submit]')
    expect(add().attributes('disabled')).toBeDefined()
    await field('Name').setValue('Juice')
    await field('Calories (kcal)').setValue('45,5')
    await field('Servings').setValue('2')
    expect(w.text()).toContain('91 kcal')
    await field('Servings').setValue('')
    expect(add().attributes('disabled')).toBeDefined()
    await field('Servings').setValue('0.5')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(ran('food_entry_save')).toEqual([
      { id: null, input: { name: 'Juice', serving: '', calories: 45.5, protein: 0, carbohydrates: 0, fat: 0, fibre: 0, foodId: null, date: '2027-01-10', kind: 'drink', servings: 0.5 } },
    ])
    expect(confirmState.open).toBe(false)
    expect(at()).toBe('/nutrition')
  })

  it('fills in a preset that was picked or given', async () => {
    const { w, button, field } = await open('/nutrition/new?food=4')
    expect(field('Name').element.value).toBe('Whole milk')
    await button('Choose a preset').trigger('click')
    await flushPromises()
    await body.findAll('[role=dialog] li button').find((b) => b.text().includes('Oats'))!.trigger('click')
    await flushPromises()
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(ran('food_entry_save')).toEqual([{ id: null, input: { ...details(oats), foodId: 3, date: TODAY, kind: 'meal', servings: 1 } }])
  })

  it('changes an entry and keeps the page when saving fails', async () => {
    replies.food_entry_get = entry(7, { date: '2027-01-02', kind: 'snack' })
    replies.food_entry_save = new Error('This entry no longer exists.')
    const { w, field, at } = await open('/nutrition/7')
    expect(field('Servings').element.value).toBe('2')
    await field('Name').setValue('Porridge')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(ran('food_entry_save')).toEqual([
      { id: 7, input: { ...details(oats), name: 'Porridge', foodId: 3, date: '2027-01-02', kind: 'snack', servings: 2 } },
    ])
    expect(at()).toBe('/nutrition/7')
    expect(field('Name').element.value).toBe('Porridge')
  })

  it('changes an entry when the presets cannot be read', async () => {
    replies.food_entry_get = entry(7)
    replies.food_list = new Error('disk full')
    const { w, button, field } = await open('/nutrition/7')
    expect(button('Save as food preset')).toBeUndefined()
    await field('Fibre (g)').setValue('7,5')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(ran('food_entry_save')).toMatchObject([{ id: 7, input: { fibre: 7.5, calories: 190.5 } }])
  })

  it('keeps a typed entry as a food preset, but not twice', async () => {
    replies.food_entry_get = entry(7, { name: 'Porridge', foodId: null })
    const { button } = await open('/nutrition/7')
    replies.food_list = [oats, { ...oats, id: 8, name: 'Porridge' }]
    await button('Save as food preset').trigger('click')
    await flushPromises()
    expect(ran('food_save')).toEqual([{ id: null, input: { ...details(oats), name: 'Porridge' } }])
    expect(button('Save as food preset')).toBeUndefined()
    expect(ran('food_entry_save')).toEqual([])
  })

  it('deletes only after a confirmation', async () => {
    replies.food_entry_get = entry(7)
    const { button, at } = await open('/nutrition/7')
    await button('Delete').trigger('click')
    settleConfirm(false)
    await flushPromises()
    expect(ran('food_entry_delete')).toEqual([])
    await button('Delete').trigger('click')
    settleConfirm(true)
    await flushPromises()
    expect(ran('food_entry_delete')).toEqual([{ id: 7 }])
    expect(at()).toBe('/nutrition')
  })

  it('asks before changes are lost, but not without changes', async () => {
    const { router, field, at } = await open('/nutrition/new?food=3')
    await router.push('/nutrition')
    expect(at()).toBe('/nutrition')
    await router.push('/nutrition/new')
    await flushPromises()
    await field('Name').setValue('Tea')
    const left = router.push('/nutrition')
    await vi.waitFor(() => expect(confirmState.open).toBe(true))
    settleConfirm(false)
    await left
    expect(at()).toBe('/nutrition/new')
  })

  it('says when the entry is gone', async () => {
    replies.food_entry_get = new Error('This entry no longer exists.')
    const { w } = await open('/nutrition/7')
    expect(w.text()).toContain('This entry no longer exists.')
    expect(w.find('form').exists()).toBe(false)
  })
})

describe('food presets', () => {
  it('adds and changes a preset', async () => {
    replies.food_list = []
    const { w, button, field } = await open('/nutrition/food-presets')
    expect(w.text()).toContain('No presets yet')
    await button('New preset').trigger('click')
    await flushPromises()
    await field('Name').setValue('Egg')
    await field('Protein (g)').setValue('6.3')
    replies.food_list = [oats]
    await body.find('[role=dialog] form').trigger('submit')
    await flushPromises()
    expect(ran('food_save')).toEqual([{ id: null, input: { name: 'Egg', serving: '', calories: 0, protein: 6.3, carbohydrates: 0, fat: 0, fibre: 0 } }])
    expect(body.find('[role=dialog]').exists()).toBe(false)

    await w.find('li button').trigger('click')
    await flushPromises()
    await field('Fat (g)').setValue('4')
    await body.find('[role=dialog] form').trigger('submit')
    await flushPromises()
    expect(ran('food_save').at(-1)).toEqual({ id: 3, input: { ...details(oats), fat: 4 } })
  })

  it('searches, logs and deletes from the menu', async () => {
    const { w, button, at } = await open('/nutrition/food-presets')
    await w.find('input[type=search]').setValue('milk')
    expect(w.findAll('li')).toHaveLength(1)
    await w.find('input[type=search]').setValue('')

    const menu = async (item: string) => {
      await button('Actions for Oats').trigger('keydown', { key: 'Enter' })
      await vi.waitFor(() => expect(button(item)).toBeDefined())
      await button(item).trigger('click')
      await flushPromises()
    }
    await menu('Delete')
    await vi.waitFor(() => expect(confirmState.open).toBe(true))
    settleConfirm(true)
    await flushPromises()
    expect(ran('food_delete')).toEqual([{ id: 3 }])
    await menu('Log today')
    await vi.waitFor(() => expect(at()).toBe('/nutrition/new?food=3'))
  })
})

describe('meal presets', () => {
  const dialogForm = () => body.find('[role=dialog] form')
  const save = () => dialogForm().find('button[type=submit]')

  it('adds a whole meal to the day that is open', async () => {
    replies.meal_list = [breakfast]
    const { w, button } = await open('/nutrition?day=2027-01-10')
    await button('Add meal preset').trigger('click')
    await flushPromises()
    const choice = body.find('[role=dialog] li button')
    // 2 × 190.5 + 60
    expect(choice.text()).toContain('441 kcal')
    expect(choice.text()).toContain('Oats, Whole milk')
    replies.food_day = [entry(1, { date: '2027-01-10' })]
    await choice.trigger('click')
    await choice.trigger('click')
    await flushPromises()
    expect(ran('meal_log')).toEqual([{ id: 5, date: '2027-01-10' }])
    expect(ran('food_day').at(-1)).toEqual({ date: '2027-01-10' })
    expect(w.text()).toContain('2 × 50 g')
  })

  it('saves chosen foods of a day as a meal', async () => {
    replies.food_day = [entry(1), entry(2, { ...details(milk), kind: 'drink', servings: 0.5 }), entry(3, { name: 'Soup' })]
    const { button, field } = await open('/nutrition')
    expect(button('Add meal preset')).toBeUndefined()
    await button('Save as meal preset').trigger('click')
    await flushPromises()
    await field('Name').setValue('Breakfast')
    expect(save().attributes('disabled')).toBeDefined()
    const boxes = body.findAll('[role=dialog] [role=checkbox]')
    await boxes[1]!.trigger('click')
    await boxes[0]!.trigger('click')
    await dialogForm().trigger('submit')
    await flushPromises()
    expect(ran('meal_save')).toEqual([
      { id: null, input: { name: 'Breakfast', foods: [inMeal(oats, { servings: 2 }), inMeal(milk, { kind: 'drink', servings: 0.5 })] } },
    ])
    expect(body.find('[role=dialog]').exists()).toBe(false)
    expect(button('Add meal preset')).toBeUndefined()
  })

  it('offers nothing to save on an empty day and keeps the dialog when saving fails', async () => {
    const { button, field } = await open('/nutrition')
    expect(button('Save as meal preset')).toBeUndefined()
    replies.food_day = [entry(1)]
    replies.meal_save = new Error('disk full')
    await button('Next day').trigger('click')
    await flushPromises()
    await button('Save as meal preset').trigger('click')
    await flushPromises()
    await field('Name').setValue('Lunch')
    await body.find('[role=dialog] [role=checkbox]').trigger('click')
    await dialogForm().trigger('submit')
    await flushPromises()
    expect(field('Name').element.value).toBe('Lunch')
  })

  it('forgets what was ticked before it was cancelled', async () => {
    replies.food_day = [entry(1)]
    const { button, field } = await open('/nutrition')
    await button('Save as meal preset').trigger('click')
    await flushPromises()
    await body.find('[role=dialog] [role=checkbox]').trigger('click')
    await button('Cancel').trigger('click')
    await flushPromises()
    await button('Save as meal preset').trigger('click')
    await flushPromises()
    await field('Name').setValue('Lunch')
    expect(body.find('[role=dialog] [role=checkbox]').attributes('aria-checked')).toBe('false')
    expect(save().attributes('disabled')).toBeDefined()
  })

  it('shows the day when the meals cannot be read', async () => {
    replies.meal_list = new Error('disk full')
    replies.food_day = [entry(1)]
    const { w } = await open('/nutrition')
    expect(w.text()).toContain('Oats')
    expect(w.find('[role=alert]').text()).toContain('disk full')
  })

  it('adds a food to a saved meal and changes its kind', async () => {
    const drink = inMeal(milk, { kind: 'drink' })
    replies.meal_list = [{ ...breakfast, foods: [drink] }]
    const { w, button } = await open('/nutrition/meal-presets')
    await w.find('li button').trigger('click')
    await flushPromises()
    await button('Add a food preset').trigger('click')
    await flushPromises()
    await body.findAll('[role=dialog] li button').find((b) => b.text().includes('Oats'))!.trigger('click')
    await flushPromises()
    await chooseOption('[aria-label="Kind of Oats"]', 'Snack')
    await dialogForm().trigger('submit')
    await flushPromises()
    expect(ran('meal_save')).toEqual([{ id: 5, input: { name: 'Usual breakfast', foods: [drink, inMeal(oats, { kind: 'snack' })] } }])
  })

  it('builds a meal from food presets', async () => {
    const { w, button, field } = await open('/nutrition/meal-presets')
    expect(w.text()).toContain('No meal presets yet')
    await button('New meal').trigger('click')
    await flushPromises()
    await field('Name').setValue('Snack')
    expect(save().attributes('disabled')).toBeDefined()
    await button('Add a food preset').trigger('click')
    await flushPromises()
    await body.findAll('[role=dialog] li button').find((b) => b.text().includes('Oats'))!.trigger('click')
    await flushPromises()
    await field('Servings').setValue('')
    expect(save().attributes('disabled')).toBeDefined()
    await field('Servings').setValue('1,5')
    await dialogForm().trigger('submit')
    await flushPromises()
    expect(ran('meal_save')).toEqual([{ id: null, input: { name: 'Snack', foods: [inMeal(oats, { servings: 1.5 })] } }])
  })

  it('changes a meal, and forgets changes that were cancelled', async () => {
    replies.meal_list = [breakfast]
    const { w, button, field } = await open('/nutrition/meal-presets')
    await w.find('li button').trigger('click')
    await flushPromises()
    await button('Remove Oats').trigger('click')
    await button('Cancel').trigger('click')
    await flushPromises()
    await w.find('li button').trigger('click')
    await flushPromises()
    await field('Name').setValue('Brunch')
    await button('Remove Whole milk').trigger('click')
    await field('Servings').setValue('3')
    await dialogForm().trigger('submit')
    await flushPromises()
    expect(ran('meal_save')).toEqual([{ id: 5, input: { name: 'Brunch', foods: [inMeal(oats, { servings: 3 })] } }])
  })

  it('logs today and deletes from the menu', async () => {
    replies.meal_list = [breakfast]
    const { button, at } = await open('/nutrition/meal-presets')
    const menu = async (item: string) => {
      await button('Actions for Usual breakfast').trigger('keydown', { key: 'Enter' })
      await vi.waitFor(() => expect(button(item)).toBeDefined())
      await button(item).trigger('click')
      await flushPromises()
    }
    await menu('Delete')
    await vi.waitFor(() => expect(confirmState.open).toBe(true))
    settleConfirm(true)
    await flushPromises()
    expect(ran('meal_delete')).toEqual([{ id: 5 }])
    await menu('Log today')
    expect(ran('meal_log')).toEqual([{ id: 5, date: TODAY }])
    await vi.waitFor(() => expect(at()).toBe('/nutrition'))
  })
})
