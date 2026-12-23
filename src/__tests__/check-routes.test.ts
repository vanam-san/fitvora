import { describe, expect, it } from 'vitest'
import { buildRoutes } from '@/router/routes'
import { allRoutes, pickRoutes } from '../../scripts/lib/check-routes'
import { createMemoryHistory, createRouter } from 'vue-router'

const ids = { history: 1, exercises: 1, routines: 1, progress: 1, body: 1, nutrition: 1 }

describe('routes of the emulator check', () => {
  it('open every kind of page of the router', () => {
    const router = createRouter({ history: createMemoryHistory(), routes: buildRoutes() })
    const opened = new Set(allRoutes(ids).map((path) => router.resolve(path).name))
    const all = router.getRoutes().filter((r) => !r.redirect).map((r) => r.name)
    expect([...opened].sort()).toEqual([...all].sort())
  })

  it('need a record for each section that has record pages', () => {
    expect(() => allRoutes({})).toThrow('needs a record')
  })

  it('can be limited to named pages and the pages below them', () => {
    const routes = ['/', '/steps', '/tools', '/tools/bmi-calculator', '/statistics']
    expect(pickRoutes(routes, '/tools, /')).toEqual(['/', '/tools', '/tools/bmi-calculator'])
    expect(pickRoutes(routes, '/tools/bmi-calculator')).toEqual(['/tools/bmi-calculator'])
    expect(() => pickRoutes(routes, '/steps,/tool')).toThrow('no page /tool')
    expect(() => pickRoutes(routes, '')).toThrow('no page')
  })
})
