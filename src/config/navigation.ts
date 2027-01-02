import {
  CalculatorIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ChartColumnIcon,
  ChartLineIcon,
  ClipboardListIcon,
  DumbbellIcon,
  FootprintsIcon,
  LayoutDashboardIcon,
  ListIcon,
  RulerIcon,
  SaladIcon,
  SettingsIcon,
  TargetIcon,
  TrophyIcon,
} from '@lucide/vue'
import type { NavGroup, NavSection } from '@/types/navigation'

const leaves = (titles: string[]) =>
  titles.map((title) => ({
    title,
    slug: title
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
  }))

/**
 * Single source of truth for navigation. The router, sidebar, mobile drawer,
 * bottom bar, breadcrumbs and command palette are all derived from this list.
 * `phase` is the build phase (PROJECT_SHEET) in which a section's screens land.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'training',
    title: 'Training',
    sections: [
      {
        id: 'today',
        title: 'Today',
        path: '/',
        icon: DumbbellIcon,
        phase: 4,
        mobilePrimary: true,
        description: "Today's planned workout, live logging and the rest timer.",
        features: [
          'Start the workout planned for today, or swap or skip it',
          'Log sets for weight and reps, reps, distance and time, or time',
          'Mark sets done, notes on sets and exercises, supersets',
          'Rest timer that starts after a set, with vibration, sound and a notification',
          'Workout summary with new records',
        ],
      },
      {
        id: 'dashboard',
        title: 'Dashboard',
        path: '/dashboard',
        icon: LayoutDashboardIcon,
        phase: 11,
        description: 'Your own choice of charts, goals and totals.',
        features: ['Several dashboards, each with its own cards', 'Charts for training, food, body, steps and goals', 'A period and a size for each card'],
      },
      {
        id: 'history',
        title: 'History',
        path: '/history',
        icon: CalendarDaysIcon,
        phase: 5,
        mobilePrimary: true,
        description: 'Past and planned workouts by month or as a list.',
        features: [
          'Month and list views',
          'Filter by category or exercise',
          'Copy, move, reorder and share a workout',
          'Planned days from the weekly plan',
        ],
      },
      {
        id: 'progress',
        title: 'Progress',
        path: '/progress',
        icon: ChartLineIcon,
        phase: 9,
        mobilePrimary: true,
        description: 'Graphs, history and records for each exercise.',
        features: [
          'Estimated 1RM, heaviest weight, volume, reps, distance, time, speed and pace',
          'Trend line and an option to start the y-axis at 0',
          'Records for each rep count',
          'A goal for each exercise',
        ],
      },
      {
        id: 'body',
        title: 'Body',
        path: '/body',
        icon: RulerIcon,
        phase: 8,
        mobilePrimary: true,
        description: 'Weight, body fat and your own measurements.',
        features: [
          'Weight and body fat',
          'Common and custom measurements with units',
          'Goals to go up, go down or reach a value',
          'Charts with a goal line',
          'BMI and daily calories for your activity level',
          'Weight check-in every few days, as a notification or a pop-up',
        ],
        children: leaves(['Measurements']),
      },
    ],
  },
  {
    id: 'plan',
    title: 'Plan',
    sections: [
      {
        id: 'steps',
        title: 'Steps',
        path: '/steps',
        icon: FootprintsIcon,
        phase: 11,
        description: 'The step counter, with a daily goal and streaks.',
        features: ['Pedometer that counts in the background', 'Daily goal, streaks and milestones', 'Steps by hour, day, week, month and year', 'Distance and walking calories'],
      },
      {
        id: 'exercises',
        title: 'Exercises',
        path: '/exercises',
        icon: ListIcon,
        phase: 3,
        description: 'The exercise library.',
        features: ['Categories with colours and their own order', 'Favourites and search', 'Exercise types', 'Custom exercises'],
      },
      {
        id: 'routines',
        title: 'Routines',
        path: '/routines',
        icon: ClipboardListIcon,
        phase: 3,
        description: 'Saved workouts with planned sets, reps and rest.',
        features: ['Exercise order, sets, reps and rest', 'Supersets', 'Duplicate a routine'],
      },
      {
        id: 'plan',
        title: 'Weekly plan',
        path: '/plan',
        icon: CalendarRangeIcon,
        phase: 3,
        description: 'A routine or a rest day for each weekday, repeating every week.',
        features: ['A routine or rest day for each weekday', 'Start date', 'Swap or skip one day', 'Reminder on training days'],
      },
      {
        id: 'nutrition',
        title: 'Nutrition',
        path: '/nutrition',
        icon: SaladIcon,
        phase: 7,
        description: 'A daily journal of meals, snacks and drinks.',
        features: ['Meals, snacks and drinks', 'Servings and daily totals', 'Food and meal presets'],
        children: leaves(['Food presets', 'Meal presets']),
      },
      {
        id: 'goals',
        title: 'Goals',
        path: '/goals',
        icon: TargetIcon,
        phase: 9,
        description: 'Exercise, body and training goals with progress.',
        features: ['Exercise goals', 'Body goals', 'Workouts per week', 'Calories, protein, carbs, fat and fibre for each day'],
      },
    ],
  },
  {
    id: 'insights',
    title: 'Tools and insights',
    sections: [
      {
        id: 'tools',
        title: 'Tools',
        path: '/tools',
        icon: CalculatorIcon,
        phase: 6,
        description: 'Calculators for training, running, body and food.',
        features: ['1RM and 2RM to 15RM estimates', 'Percentage sets rounded to plates', 'Plates for each side of the bar', 'BMI, calories and body fat', 'Protein, carbs and fat for a day', 'Running pace and race times'],
        children: leaves(['1RM calculator', 'Set calculator', 'Plate calculator', 'Pace calculator', 'BMI calculator', 'Calorie calculator', 'Body fat calculator', 'Macro calculator']),
      },
      {
        id: 'statistics',
        title: 'Statistics',
        path: '/statistics',
        icon: ChartColumnIcon,
        phase: 9,
        description: 'Totals by workout, week, month, year or your own dates.',
        features: ['Workouts, time, volume and sets', 'Sets by category', 'Nutrition and body weight over time'],
      },
      {
        id: 'records',
        title: 'Personal records',
        path: '/records',
        icon: TrophyIcon,
        phase: 9,
        description: 'Your best lifts, reps and times.',
        features: ['Best result for each exercise', 'Newest records'],
      },
    ],
  },
  {
    id: 'app',
    title: 'App',
    sections: [
      {
        id: 'settings',
        title: 'Settings',
        path: '/settings',
        icon: SettingsIcon,
        phase: 2,
        description: 'Preferences, kept on this device.',
        features: ['Profile: height, age, sex and activity', 'General', 'Units', 'Rest timer', 'Appearance', 'Your data', 'About'],
        children: leaves(['General', 'Profile', 'Units', 'Rest timer', 'Appearance', 'Your data', 'About']),
      },
    ],
  },
]

export const NAV_SECTIONS: NavSection[] = NAV_GROUPS.flatMap((g) => g.sections)

export function findSection(id: string): NavSection | undefined {
  return NAV_SECTIONS.find((s) => s.id === id)
}

export function sectionGroup(sectionId: string): NavGroup | undefined {
  return NAV_GROUPS.find((g) => g.sections.some((s) => s.id === sectionId))
}

/** Absolute path of a child page, e.g. `/tools/plate-calculator`. */
export function childPath(section: NavSection, slug: string): string {
  return `${section.path === '/' ? '' : section.path}/${slug}`
}
