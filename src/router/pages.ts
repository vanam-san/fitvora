import type { RouteComponent } from 'vue-router'

type Loader = () => Promise<RouteComponent | { default: RouteComponent }>

export interface SectionPages {
  /** Page for the section root, e.g. `/history`. Defaults to SectionPage. */
  index?: Loader
  /** Page for `/<section>/:slug`; receives `slug` as a prop. Defaults to `index`. */
  child?: Loader
  /** Page for one record, `/<section>/<number>` or `/<section>/new`; receives `id` (null for new). */
  detail?: Loader
}

const SectionPage: Loader = () => import('@/pages/SectionPage.vue')

/**
 * Section id → page components. Sections without an entry use the generic
 * SectionPage, which shows the build phase their screens land in.
 */
export const SECTION_PAGES: Record<string, SectionPages> = {
  today: { index: () => import('@/pages/today/TodayPage.vue') },
  dashboard: { index: () => import('@/pages/dashboard/DashboardPage.vue') },
  steps: { index: () => import('@/pages/steps/StepsPage.vue') },
  history: {
    index: () => import('@/pages/history/HistoryPage.vue'),
    detail: () => import('@/pages/history/WorkoutPage.vue'),
  },
  exercises: {
    index: () => import('@/pages/exercises/ExercisesPage.vue'),
    detail: () => import('@/pages/exercises/ExercisePage.vue'),
  },
  routines: {
    index: () => import('@/pages/routines/RoutinesPage.vue'),
    detail: () => import('@/pages/routines/RoutinePage.vue'),
  },
  progress: {
    index: () => import('@/pages/progress/ProgressPage.vue'),
    detail: () => import('@/pages/progress/ExerciseProgressPage.vue'),
  },
  goals: { index: () => import('@/pages/goals/GoalsPage.vue') },
  statistics: { index: () => import('@/pages/statistics/StatisticsPage.vue') },
  records: { index: () => import('@/pages/records/RecordsPage.vue') },
  body: {
    index: () => import('@/pages/body/BodyPage.vue'),
    child: () => import('@/pages/body/MeasurementsPage.vue'),
    detail: () => import('@/pages/body/MeasurementPage.vue'),
  },
  plan: { index: () => import('@/pages/plan/WeeklyPlanPage.vue') },
  nutrition: {
    index: () => import('@/pages/nutrition/NutritionPage.vue'),
    child: () => import('@/pages/nutrition/FoodPresetsPage.vue'),
    detail: () => import('@/pages/nutrition/FoodEntryPage.vue'),
  },
  tools: {
    index: () => import('@/pages/tools/ToolsPage.vue'),
    child: () => import('@/pages/tools/ToolPage.vue'),
  },
  settings: { index: () => import('@/pages/settings/SettingsPage.vue') },
}

export function pagesFor(sectionId: string): Required<Omit<SectionPages, 'detail'>> & Pick<SectionPages, 'detail'> {
  const pages = SECTION_PAGES[sectionId]
  return { index: pages?.index ?? SectionPage, child: pages?.child ?? pages?.index ?? SectionPage, detail: pages?.detail }
}
