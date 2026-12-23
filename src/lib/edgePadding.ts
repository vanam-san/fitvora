/**
 * Room a pop-up list keeps from the screen edges. Android draws the app edge to edge, so the
 * status bar and the gesture bar take the safe-area insets (`--safe-top` / `--safe-bottom` in
 * main.css) on top of a small gap.
 */
export function edgePadding(gap = 8): { top: number; bottom: number; left: number; right: number } {
  if (typeof document === 'undefined' || !document.body) return { top: gap, bottom: gap, left: gap, right: gap }
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:var(--safe-top,0px);padding-bottom:var(--safe-bottom,0px)'
  document.body.appendChild(probe)
  const style = getComputedStyle(probe)
  const top = Number.parseFloat(style.paddingTop) || 0
  const bottom = Number.parseFloat(style.paddingBottom) || 0
  probe.remove()
  return { top: gap + top, bottom: gap + bottom, left: gap, right: gap }
}
