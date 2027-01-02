import { runtimePlatform } from './native'

/**
 * Closing the window on a computer ends the app at once, also when a change still waits to be
 * saved. Whatever saves with a delay registers here and is saved first. Android hides the app
 * before it ends it, which the savers notice by themselves.
 */
const savers = new Set<() => Promise<unknown>>()
/** A save that hangs must not keep the window open. */
const TIME_LIMIT_MS = 3000

/** Call `save` before the window closes. Returns a function that stops this. */
export function beforeClose(save: () => Promise<unknown>): () => void {
  savers.add(save)
  return () => savers.delete(save)
}

export async function saveAll(): Promise<void> {
  const saves = [...savers].map(async (save) => save())
  await Promise.race([Promise.allSettled(saves), new Promise((done) => setTimeout(done, TIME_LIMIT_MS))])
}

/** Does nothing on Android and in a browser. */
export async function watchClose(): Promise<void> {
  if (!['windows', 'linux'].includes(runtimePlatform())) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  // The window closes when the handler is done.
  await getCurrentWindow().onCloseRequested(saveAll)
}
