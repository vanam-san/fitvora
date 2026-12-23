/**
 * The routes the emulator check opens (`scripts/emulator-check.ts`). Kept apart from the script so
 * a unit test can compare the list with the router without loading the adb helpers.
 */
import { NAV_SECTIONS } from '../../src/config/navigation'

/** Sections with a page for one record, `/<section>/<id>`. */
const WITH_RECORDS = ['history', 'exercises', 'routines', 'progress', 'body', 'nutrition']
/** Sections whose record pages open with `new`, for a record that does not exist yet. */
const WITH_NEW = ['exercises', 'routines', 'nutrition']
const MISSING_ID = 999_999

/** The routes named in a comma-separated list, each with the pages below it; `/` is only the start page. */
export function pickRoutes(routes: string[], list: string): string[] {
  const named = list.split(',').map((path) => path.trim()).filter(Boolean)
  const under = (route: string, path: string) => route === path || (path !== '/' && route.startsWith(`${path}/`))
  const unknown = named.length ? named.find((path) => !routes.some((route) => under(route, path))) : list
  if (unknown !== undefined) throw new Error(`no page ${unknown || '(empty)'} to check`)
  return routes.filter((route) => named.some((path) => under(route, path)))
}

/** Every section, child page and record page. `ids` has a real record for each section with one. */
export function allRoutes(ids: Record<string, number>): string[] {
  const routes: string[] = []
  for (const section of NAV_SECTIONS) {
    const base = section.path === '/' ? '' : section.path
    // /settings only redirects to a child page.
    if (section.id !== 'settings') routes.push(section.path)
    for (const child of section.children ?? []) routes.push(`${base}/${child.slug}`)
    if (!WITH_RECORDS.includes(section.id)) continue
    const id = ids[section.id]
    if (id === undefined) throw new Error(`the check needs a record for ${section.path}`)
    routes.push(`${base}/${id}`)
    if (WITH_NEW.includes(section.id)) routes.push(`${base}/new`)
  }
  routes.push(`/history/${MISSING_ID}`, '/this-page-does-not-exist')
  return routes
}
