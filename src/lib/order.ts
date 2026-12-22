/** A copy with the item at `index` moved one place up (-1) or down (1). */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const copy = [...items]
  const target = index + by
  if (index < 0 || index >= copy.length || target < 0 || target >= copy.length) return copy
  ;[copy[index], copy[target]] = [copy[target]!, copy[index]!]
  return copy
}
