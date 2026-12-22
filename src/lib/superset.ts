import { moved } from '@/lib/order'

/**
 * A list of exercises being edited. Supersets are kept as links between neighbours: `links[i]`
 * joins item `i` with the next one, so moving an exercise never tears a superset apart.
 */
export interface Linked<T> {
  items: T[]
  /** One entry for each pair of neighbours. */
  links: boolean[]
}

export const linksOf = (exercises: { supersetGroup: number | null }[]): boolean[] =>
  exercises.slice(1).map((e, i) => e.supersetGroup !== null && e.supersetGroup === exercises[i]!.supersetGroup)

/** The group number of each item, counted from 1; null outside a superset. */
export function groupsOf({ items, links }: Linked<unknown>): (number | null)[] {
  let group = 0
  return items.map((_, i) => {
    const before = i > 0 && links[i - 1]
    const after = i < items.length - 1 && links[i]
    if (after && !before) group++
    return before || after ? group : null
  })
}

/** Add items at the end, not linked. */
export function appendItems<T>(list: Linked<T>, added: T[]): Linked<T> {
  const items = [...list.items, ...added]
  return { items, links: Array.from({ length: Math.max(0, items.length - 1) }, (_, i) => list.links[i] ?? false) }
}

export const moveItem = <T>(list: Linked<T>, index: number, by: -1 | 1): Linked<T> => ({ ...list, items: moved(list.items, index, by) })

export function removeItem<T>({ items, links }: Linked<T>, index: number): Linked<T> {
  // The neighbours stay linked only when the removed exercise linked them.
  const joined = !!links[index - 1] && !!links[index]
  const rest = links.filter((_, i) => i !== index - 1 && i !== index)
  if (index > 0 && index < items.length - 1) rest.splice(index - 1, 0, joined)
  return { items: items.filter((_, i) => i !== index), links: rest }
}

/** The exercise is part of a superset and another one of it follows. */
export const linkedToNext = (list: Linked<unknown>, index: number) => !!list.links[index]
export const linkedToPrevious = (list: Linked<unknown>, index: number) => index > 0 && !!list.links[index - 1]

/** First and last index of the superset around `index`; both are `index` outside a superset. */
export function supersetRange(list: Linked<unknown>, index: number): [number, number] {
  let first = index
  let last = index
  while (linkedToPrevious(list, first)) first--
  while (linkedToNext(list, last)) last++
  return [first, last]
}
