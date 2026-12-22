import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import MobileTopBar from '@/components/layout/MobileTopBar.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { buildRoutes } from '@/router/routes'

let narrow = true
beforeEach(() => {
  narrow = true
  vi.stubGlobal('matchMedia', (media: string) => ({
    media, matches: narrow, addEventListener() {}, removeEventListener() {},
  }))
})

async function topBar(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
  await router.push(path)
  const w = mount(MobileTopBar, { global: { plugins: [router, createPinia()], stubs: { ThemeSwitcher: true } } })
  return w.find('header').text()
}

describe('page titles on phones', () => {
  it('shows only the section in the top bar for settings, which has tabs', async () => {
    expect(await topBar('/settings/rest-timer')).toBe('Settings')
  })

  it('shows section and page elsewhere', async () => {
    expect(await topBar('/tools/plate-calculator')).toBe('ToolsPlate calculator')
  })

  it('leaves the title to the top bar on phones and shows it on wide screens', async () => {
    const props = { title: 'History', description: 'Past workouts' }
    const phone = mount(PageHeader, { props })
    expect(phone.find('h1').exists()).toBe(false)
    expect(phone.text()).toBe('Past workouts')
    narrow = false
    expect(mount(PageHeader, { props }).find('h1').text()).toBe('History')
  })
})
