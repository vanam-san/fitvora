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
