import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { NAV_SECTIONS, childPath } from '@/config/navigation'
import { START_PAGES } from '@/config/settings'
import { breadcrumbsFor } from '@/composables/useBreadcrumbs'
import { buildRoutes } from '@/router/routes'

const router = () => createRouter({ history: createMemoryHistory(), routes: buildRoutes() })

describe('navigation config', () => {
  it('has unique section ids, paths and child slugs', () => {
    expect(new Set(NAV_SECTIONS.map((s) => s.id)).size).toBe(NAV_SECTIONS.length)
    expect(new Set(NAV_SECTIONS.map((s) => s.path)).size).toBe(NAV_SECTIONS.length)
    for (const s of NAV_SECTIONS) {
      const slugs = s.children?.map((c) => c.slug) ?? []
      expect(new Set(slugs).size).toBe(slugs.length)
      slugs.forEach((slug) => expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/))
    }
  })

  it('puts Today, History, Progress and Body in the bottom bar', () => {
    expect(NAV_SECTIONS.filter((s) => s.mobilePrimary).map((s) => s.title)).toEqual(['Today', 'History', 'Progress', 'Body'])
  })

  it('offers only start pages that exist', () => {
    const paths = new Set(NAV_SECTIONS.map((s) => s.path))
    for (const page of START_PAGES) expect(paths.has(page.path), page.path).toBe(true)
  })

  it('lists the calculators under Tools', () => {
    expect(NAV_SECTIONS.find((s) => s.id === 'tools')?.children?.map((c) => c.slug)).toEqual([
      '1rm-calculator',
      'set-calculator',
      'plate-calculator',
      'pace-calculator',
      'bmi-calculator',
      'calorie-calculator',
      'body-fat-calculator',
      'macro-calculator',
    ])
  })
})

describe('router', () => {
  it('resolves every section and child page to its section', async () => {
    const r = router()
    for (const section of NAV_SECTIONS) {
      const paths = [section.path, ...(section.children ?? []).map((c) => childPath(section, c.slug))]
      for (const path of paths) {
        await r.push(path)
        expect(r.currentRoute.value.meta.sectionId, path).toBe(section.id)
      }
    }
  }, 60_000)

  it('redirects /settings to the appearance page', async () => {
    const r = router()
    await r.push('/settings')
    expect(r.currentRoute.value.fullPath).toBe('/settings/appearance')
  })

  it('sends unknown child slugs and paths to not-found', async () => {
    const r = router()
    await r.push('/tools/not-a-tool')
    expect(r.currentRoute.value.name).toBe('not-found')
    await r.push('/definitely/missing')
    expect(r.currentRoute.value.name).toBe('not-found')
  })
})

describe('breadcrumbs', () => {
  it('builds group › section › page crumbs', async () => {
    const r = router()
    await r.push('/tools/plate-calculator')
    expect(breadcrumbsFor(r.currentRoute.value)).toEqual([
      { title: 'Tools and insights' },
      { title: 'Tools', to: '/tools' },
      { title: 'Plate calculator' },
    ])
  })

  it('ends with the section for a section root', async () => {
    const r = router()
    await r.push('/nutrition')
    expect(breadcrumbsFor(r.currentRoute.value)).toEqual([{ title: 'Plan' }, { title: 'Nutrition' }])
  })
})
