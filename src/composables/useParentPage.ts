import type { Router } from 'vue-router'

/** The page this one was opened from, with its query; null when the app opened here. */
export function previousPage(): string | null {
  const back: unknown = window.history.state?.back
  return typeof back === 'string' ? back : null
}

/** Go to the page above. Goes back when that is the previous page, so the history stays short. */
export async function goUp(router: Router, to: string): Promise<void> {
  if (previousPage() === to) router.back()
  else await router.replace(to)
}

/** The first of `pages` (path → title) this page was opened from, with its query, else `fallback`. */
export function openedFrom(pages: Record<string, string>, fallback: string): { to: string; title: string } {
  const from = previousPage()
  const page = from?.split('?')[0] ?? ''
  const section = page.replace(/^(\/[^/]+)\/\d+$/, '$1')
  const title = pages[section]
  // Another record of the fallback's own section is a neighbour, not the page above.
  return from && title && (section === page || section !== fallback) ? { to: from, title } : { to: fallback, title: pages[fallback]! }
}
