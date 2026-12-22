import { createRouter, createWebHistory } from 'vue-router'
import { useSettingsStore } from '@/stores/settings'
import { buildRoutes } from './routes'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: buildRoutes(),
})

router.afterEach((to, from) => {
  document.title = to.meta.title ? `${to.meta.title} · Fitvora` : 'Fitvora'
  // A page that only changes its own query, like History, keeps its place.
  if (to.path === from.path) return
  // Layouts scroll an inner <main> element rather than the window.
  document.getElementById('main-content')?.scrollTo({ top: 0 })
})

// Honour Settings → General → Start page on the first navigation only.
let firstNavigation = true
router.beforeEach((to) => {
  if (!firstNavigation) return
  firstNavigation = false
  if (to.path !== '/') return
  const start = useSettingsStore().settings.startPage
  if (start && start !== '/') return start
})
