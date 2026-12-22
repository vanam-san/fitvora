import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { WEEKDAYS, dayToDate, localDay } from '@/lib/dates'
import { formatDay } from '@/lib/format'
import { db } from '@/services/db'
import { useRoutinesStore } from '@/stores/routines'

/** Delete a routine after showing where the weekly plan uses it. Resolves to true when deleted. */
export function useDeleteRoutine() {
  const store = useRoutinesStore()
  const confirm = useConfirm()
  const { run } = useNativeAction()

  return (routine: { id: number; name: string }) =>
    run('Deleting the routine', async () => {
      const { weekdays, swapDates } = await db.routineUsage(routine.id, localDay())
      const uses = [
        ...WEEKDAYS.filter((d) => weekdays.includes(d.value)).map((d) => `every ${d.label}`),
        ...swapDates.map((d) => formatDay(dayToDate(d))),
      ]
      const ok = await confirm({
        title: `Delete “${routine.name}”?`,
        description: uses.length ? `The weekly plan uses it: ${uses.join(', ')}. Those days lose this routine.` : 'The weekly plan does not use it.',
        confirmLabel: 'Delete',
        destructive: true,
      })
      if (ok) await store.remove(routine.id)
      return ok
    })
}
