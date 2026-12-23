import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useLoader } from '@/composables/useLoader'
import { sanitizeCards, type Dashboard, type DashboardCard } from '@/lib/dashboard'
import { db } from '@/services/db'

export const useDashboardsStore = defineStore('dashboards', () => {
  const dashboards = ref<Dashboard[]>([])
  const { status, error, load } = useLoader(async () => {
    dashboards.value = (await db.dashboardList()).map((d) => ({ id: d.id, name: d.name, cards: sanitizeCards(d.cards) }))
  })

  async function change<T>(action: Promise<T>): Promise<T> {
    const result = await action
    await load()
    return result
  }

  return {
    dashboards,
    status,
    error,
    load,
    save: (id: number | null, name: string, cards: DashboardCard[]) => change(db.dashboardSave(id, name, cards)),
    reorder: (ids: number[]) => change(db.dashboardReorder(ids)),
    remove: (id: number) => change(db.dashboardDelete(id)),
  }
})
