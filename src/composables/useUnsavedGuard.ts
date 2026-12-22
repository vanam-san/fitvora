import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useConfirm } from '@/composables/useConfirm'

/** Ask before leaving a page with unsaved changes. `leave` goes back without asking. */
export function useUnsavedGuard(dirty: () => boolean) {
  const confirm = useConfirm()
  const router = useRouter()
  let leaving = false

  onBeforeRouteLeave(async () => {
    if (leaving || !dirty()) return true
    return confirm({
      title: 'Discard changes?',
      description: 'What you changed on this page is not saved.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      destructive: true,
    })
  })

  /** Return to the page before this one, or to `fallback` when the app opened here. */
  function leave(fallback: string) {
    leaving = true
    if (window.history.state?.back) router.back()
    else void router.replace(fallback)
  }

  return { leave }
}
