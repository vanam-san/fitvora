/**
 * Check of the real Android app on the emulator (`bun run emulator:check`):
 *
 *   ./scripts/docker.ps1 -Android bun run build:android:debug
 *   ./scripts/docker.ps1 -Emulator bun run emulator:check
 *
 * It starts the emulator if none is running, installs the debug APK of this
 * VERSION from dist-artifacts/ (or `--apk <file>`), clears the app's data and goes through first-run setup. Then, in parts that can
 * run alone, for example `--only files` or `--only pages,axe --size tablet`:
 *
 * `--routes /tools,/steps` is the quick check while working: `pages` and `axe` for only those pages and
 * the ones below them, with a screenshot of each. Run everything before a release.
 *
 * - `pages`: every route at phone and tablet size renders, has no horizontal overflow and logs no
 *   errors.
 * - `axe`: axe-core (WCAG 2.1 A and AA) on every route at both sizes, light and dark. Serious and
 *   critical findings fail, others are warnings. scripts/a11y-allowlist.json lists exceptions.
 * - `touch`: the menu opens and closes with a swipe, drop-down lists open inside the app, tablets have
 *   two columns, dashboard cards keep their names readable while editing, the status bar icons follow
 *   the app's theme, and the step counter turns on, pauses and goes on after the app is stopped.
 * - `files`: backup, restore over existing data (with its warning) and on an empty app, export, import
 *   and undo through Android's own file picker.
 *
 * It clears the debug app and its files in Download, so it refuses to run on anything but an
 * emulator. Report, screenshots and the emulator's log: test-results/emulator-check/. If the check
 * stops with an error, Android's log is there too.
 */
import { $ } from 'bun'
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { App, screenshot, sh, sleep, waitForBoot } from './lib/android-devtools'
import { allRoutes, pickRoutes } from './lib/check-routes'
import { pickDebugApk } from './lib/debug-apk'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(ROOT, 'test-results', 'emulator-check')
const PKG = 'dev.vanam.fitvora.debug'
const PARTS = ['pages', 'axe', 'touch', 'files'] as const
type Part = (typeof PARTS)[number]

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const BLOCKING = ['serious', 'critical']
/** The emulator's own phone screen, and a 10-inch tablet. */
const SIZES = [
  { name: 'phone', size: null, density: null },
  { name: 'tablet', size: '1600x2560', density: '320' },
] as const

interface Violation {
  id: string
  impact: string | null
  help: string
  nodes: { target: string[]; summary: string }[]
}
interface Finding extends Violation {
  route: string
  size: string
  theme: 'light' | 'dark'
}

const checks: { step: string; ok: boolean; detail?: unknown }[] = []
function check(step: string, ok: boolean, detail?: unknown): boolean {
  checks.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${ok || detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`)
  return ok
}

// ------------------------------------------------------------ device and app

async function startEmulator(): Promise<void> {
  const devices = await $`adb devices`.text()
  if (/\tdevice\b/.test(devices)) return
  const avd = (await $`emulator -list-avds`.text()).trim().split('\n').at(-1)
  if (!avd) throw new Error('no emulator image; run this in the android-emulator container')
  console.log(`starting the emulator (${avd})`)
  mkdirSync(OUT, { recursive: true })
  const log = openSync(join(OUT, 'emulator.log'), 'w')
  Bun.spawn(['emulator', '-avd', avd, '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-gpu', 'swiftshader_indirect'], {
    stdout: log,
    stderr: log,
  }).unref()
}

function findApk(): string {
  const dir = join(ROOT, 'dist-artifacts')
  const version = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim()
  return join(dir, pickDebugApk(existsSync(dir) ? readdirSync(dir) : [], version))
}

/** Click the button with exactly this text, once it is there and enabled. */
async function press(app: App, text: string): Promise<void> {
  const button = `[...document.querySelectorAll('button')].findLast((b) => b.innerText.trim() === ${JSON.stringify(text)} && !b.disabled)`
  if (!(await app.waitFor(`!!${button}`))) throw new Error(`no button “${text}” on ${await app.path()}`)
  await app.js(`setTimeout(() => ${button}.click(), 0), true`)
}

/** Android's own “isn't responding” dialog, about System UI on a busy computer, takes the touches meant for the app. */
async function closeSystemDialog(): Promise<void> {
  if (/Application Not Responding/.test(await sh('dumpsys window windows'))) await tapNative(/^Wait$/)
}

async function startFresh(app: App): Promise<void> {
  await sh(`pm clear ${PKG}`)
  for (const permission of ['POST_NOTIFICATIONS', 'ACTIVITY_RECOGNITION']) await sh(`pm grant ${PKG} android.permission.${permission}`)
  await app.launch()
}

/** Wait until the page has content and nothing in it changed for a moment. */
async function open(app: App, route: string): Promise<boolean> {
  await app.go(route)
  return app.js<boolean>(
    `new Promise((resolve) => {
      const end = performance.now() + 15000
      let last = '', since = performance.now()
      const look = () => {
        const main = document.getElementById('main-content')
        const now = main ? main.innerHTML : ''
        if (now !== last) { last = now; since = performance.now() }
        const ready = main && main.innerText.trim() && !main.querySelector('[data-slot=skeleton]') && location.pathname === ${JSON.stringify(route)}
        if (ready && performance.now() - since > 400) return resolve(true)
        if (performance.now() > end) return resolve(false)
        setTimeout(look, 50)
      }
      look()
    })`,
  )
}

/** One record of each kind, made with the app's own commands. */
async function addRecords(app: App): Promise<Record<string, number>> {
  const today = await app.js<string>(`(() => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) })()`)
  const library = await app.ok<{ exercises: { id: number; name: string; exerciseType: string }[] }>('exercise_library')
  const lift = library.exercises.find((e) => e.exerciseType === 'weight_reps')!.id
  const run = library.exercises.find((e) => e.exerciseType === 'distance_time')!.id
  const part = { supersetGroup: null, restSeconds: null, notes: '' }
  const routine = await app.ok<number>('routine_save', {
    id: null,
    input: { name: 'Check routine', notes: '', exercises: [{ exerciseId: lift, plannedSets: 3, plannedReps: 5, ...part }, { exerciseId: run, plannedSets: 1, plannedReps: null, ...part }] },
  })
  await app.ok('plan_save', { plan: { startsOn: today, days: [1, 3, 5].map((weekday) => ({ weekday, routineId: routine })) } })
  let workout = 0
  for (const kg of [60, 62.5]) {
    workout = await app.ok<number>('workout_start', { routineId: null, today })
    const set = { weightKg: null, reps: null, distanceM: null, durationSeconds: null, done: true, notes: '' }
    const exercises = [
      { id: null, exerciseId: lift, ...part, sets: [{ ...set, weightKg: kg, reps: 5 }, { ...set, weightKg: kg, reps: 4 }] },
      { id: null, exerciseId: run, ...part, sets: [{ ...set, distanceM: 5000, durationSeconds: 1500 }] },
    ]
    await app.ok('workout_save', { id: workout, input: { name: `Check ${kg}`, notes: 'Größe 💪', exercises } })
    await app.ok('workout_finish', { id: workout })
  }
  const food = { name: 'Rice', serving: '100 g', calories: 130, protein: 2.7, carbohydrates: 28, fat: 0.3, fibre: 0.4 }
  await app.ok('food_save', { id: null, input: food })
  const entry = await app.ok<number>('food_entry_save', { id: null, input: { foodId: null, date: today, kind: 'meal', servings: 2, ...food } })
  const meal = await app.ok<number>('meal_save', { id: null, input: { name: 'Check meal', foods: [{ kind: 'meal', servings: 1.5, ...food }, { kind: 'drink', servings: 1, ...food, name: 'Tea' }] } })
  await app.ok('meal_log', { id: meal, date: today })
  const meals = await app.ok<{ id: number; foods: { fibre: number }[] }[]>('meal_list')
  check('a meal preset keeps its foods and is logged whole', meals[0]?.id === meal && meals[0].foods.length === 2 && (await app.ok<unknown[]>('food_day', { date: today })).length === 3, meals)
  const types = await app.ok<{ id: number; key: string | null }[]>('measurement_types')
  const weight = types.find((t) => t.key === 'weight')!.id
  await app.ok('measurement_add', { typeId: weight, input: { date: today, value: 80.5, notes: '' } })
  await app.ok('measurement_goal_set', { id: weight, goal: { direction: 'reach', target: 78 }, today })
  await app.ok('exercise_goal_set', { exerciseId: lift, metric: 'weight', target: 100, today })
  await app.ok('targets_set', { targets: { workoutsPerWeek: 3, calories: 2500, protein: 140, carbohydrates: null, fat: null, fibre: 30, stepsPerDay: 8000 } })
  await app.ok('profile_set', { profile: { heightCm: 180, sex: 'male', bornOn: '1990-05-01', activity: 'moderate', aim: 'maintain' } })
  await app.ok('steps_correct', { day: today, steps: 6543, today })
  // Every kind in src/lib/dashboard.ts; the app fills in what is left out.
  const kinds = ['steps', 'step-hours', 'training', 'categories', 'exercise', 'totals', 'measurement', 'bmi', 'energy', 'food', 'goals', 'records']
  const cards = kinds.map((kind, i) => ({ id: i + 1, kind, ...(kind === 'exercise' ? { exerciseId: lift } : {}) }))
  await app.ok('dashboard_save', { id: 1, name: 'Everything', cards })
  return { history: workout, exercises: lift, routines: routine, progress: lift, body: weight, nutrition: entry }
}

// ------------------------------------------------------------ pages and axe

async function setSize(app: App, size: { size: string | null; density: string | null }): Promise<void> {
  await sh(size.size ? `wm size ${size.size}` : 'wm size reset')
  await sh(size.density ? `wm density ${size.density}` : 'wm density reset')
  await sleep(2500)
  await closeSystemDialog()
  // A new size may load the page again.
  await app.connect()
  await app.ready()
  await app.js(`(() => {
    const style = document.createElement('style')
    style.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'
    document.head.append(style)
    return true })()`)
}

async function runAxe(app: App, route: string, size: string, allow: { rule: string; target: string }[]): Promise<Finding[]> {
  const findings: Finding[] = []
  for (const theme of ['light', 'dark'] as const) {
    const found = await app.js<Violation[]>(
      `(document.documentElement.classList.toggle('dark', ${theme === 'dark'}),
        window.axe.run(document, { runOnly: { type: 'tag', values: ${JSON.stringify(TAGS)} }, resultTypes: ['violations'] })
          .then((r) => r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help,
            nodes: v.nodes.map((n) => ({ target: n.target.map(String), summary: n.failureSummary || '' })) }))))`,
      120_000,
    )
    for (const v of found) {
      const nodes = v.nodes.filter((n) => !allow.some((a) => a.rule === v.id && n.target.join(' ').includes(a.target)))
      if (nodes.length) findings.push({ ...v, nodes, route, size, theme })
    }
  }
  await app.js(`document.documentElement.classList.remove('dark'), true`)
  return findings
}

const screenshotRoutes = (ids: Record<string, number>): [string, string][] => [
  ['today', '/'],
  ['progress', `/progress/${ids.progress}`],
  ['history', '/history'],
  ['your-data', '/settings/your-data'],
  ['dashboard', '/dashboard'],
  ['steps', '/steps'],
  ['body', '/body'],
  ['statistics', '/statistics'],
  ['profile', '/settings/profile'],
  ['nutrition', '/nutrition'],
]

async function checkPages(app: App, parts: Set<Part>, sizes: readonly (typeof SIZES)[number][], ids: Record<string, number>, only?: string): Promise<Finding[]> {
  const findings: Finding[] = []
  const axe = parts.has('axe') ? readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') : ''
  const { entries } = JSON.parse(readFileSync(join(ROOT, 'scripts', 'a11y-allowlist.json'), 'utf8')) as { entries: { rule: string; target: string; reason: string }[] }
  if (entries.some((e) => !e.rule || !e.target || !e.reason?.trim())) throw new Error('every allowlist entry needs a rule, a target and a reason')
  const routes = only === undefined ? allRoutes(ids) : pickRoutes(allRoutes(ids), only)
  const shots: (readonly [string, string])[] = only === undefined ? screenshotRoutes(ids) : routes.map((r) => [r.slice(1).replaceAll('/', '-') || 'today', r])
  for (const size of sizes) {
    await setSize(app, size)
    if (axe) await app.js(`${axe}; true`)
    app.takeErrors()
    let previous = ''
    for (const route of routes) {
      // People never go from one record straight to another; the router would keep the page.
      const section = (path: string) => /^(.*)\/(?:\d+|new)$/.exec(path)?.[1]
      if (section(route) && section(route) === section(previous)) await open(app, section(route)!)
      previous = route
      const rendered = await open(app, route)
      if (parts.has('pages')) {
        const fits = await app.noHorizontalOverflow()
        const errors = app.takeErrors()
        check(`${size.name} ${route} renders, fits and logs no errors`, rendered && fits && !errors.length, { rendered, fits, errors })
      }
      if (!axe) continue
      const found = await runAxe(app, route, size.name, entries)
      const blocking = found.filter((f) => BLOCKING.includes(f.impact ?? ''))
      check(`${size.name} ${route} is accessible`, !blocking.length, blocking.map((f) => `${f.theme}: ${f.id} ${f.nodes[0]?.target.join(' ')}`))
      findings.push(...found)
    }
    for (const [name, route] of shots) {
      await open(app, route)
      await closeSystemDialog()
      await sleep(600) // Charts draw after the page is there.
      await screenshot(OUT, `${size.name}-${name}`)
    }
  }
  await setSize(app, SIZES[0])
  return findings
}

// ------------------------------------------------------------ touch

const COLUMN_ROUTES = ['/', '/body', '/steps', '/statistics', '/goals', '/dashboard', '/history']
const columnsOf = (app: App) => app.js<number>(`getComputedStyle(document.querySelector('.page-columns')).gridTemplateColumns.split(' ').length`)

async function checkTouch(app: App, sizes: readonly (typeof SIZES)[number][]): Promise<void> {
  const menuOpen = (open: boolean) => app.waitFor(`${open ? '' : '!'}document.querySelector('[data-slot=sheet-content][data-state=open]')`, 5000)
  for (const size of sizes) {
    await setSize(app, size)
    await open(app, '/')
    const screen = await app.js<{ w: number; h: number }>(`({ w: innerWidth * devicePixelRatio, h: innerHeight * devicePixelRatio })`)
    const [left, right, y] = [Math.round(screen.w * 0.2), Math.round(screen.w * 0.75), Math.round(screen.h * 0.6)]
    await sh(`input swipe ${left} ${y} ${right} ${y} 250`)
    check(`${size.name}: a swipe opens the menu`, await menuOpen(true))
    await sleep(600) // The menu slides in.
    await screenshot(OUT, `${size.name}-menu`)
    await sh(`input swipe ${Math.round(left * 1.5)} ${y} 20 ${y} 250`)
    check(`${size.name}: a swipe closes the menu`, await menuOpen(false))

    if (size.name === 'phone') {
      await open(app, '/exercises')
      const row = `[...document.querySelectorAll('main *')].find((e) => e.scrollWidth > e.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(e).overflowX))`
      const at = await app.js<{ x: number; y: number }>(`(() => { const r = ${row}.getBoundingClientRect(); return { x: r.right * devicePixelRatio, y: (r.top + r.height / 2) * devicePixelRatio } })()`)
      await sh(`input swipe ${Math.round(at.x * 0.8)} ${Math.round(at.y)} ${Math.round(at.x * 0.3)} ${Math.round(at.y)} 300`)
      check('a row of buttons still scrolls sideways', await app.waitFor(`${row}.scrollLeft > 20`, 5000))
    }

    await open(app, '/nutrition/meal-presets')
    await press(app, 'New meal')
    await app.waitFor(`document.querySelectorAll('[role=dialog]').length === 1`)
    await screenshot(OUT, `${size.name}-meal`)
    await press(app, 'Add a food preset')
    check(`${size.name}: the food presets open above the meal`, await app.waitFor(`document.querySelectorAll('[role=dialog]').length === 2`, 5000))
    await sleep(400)
    await sh('input keyevent KEYCODE_BACK')
    check(`${size.name}: Back closes only the food presets`, (await app.waitFor(`document.querySelectorAll('[role=dialog]').length === 1`, 5000)) && (await app.path()) === '/nutrition/meal-presets')
    await sh('input keyevent KEYCODE_BACK')
    check(`${size.name}: Back closes the meal`, (await app.waitFor(`!document.querySelector('[role=dialog]')`, 5000)) && (await app.path()) === '/nutrition/meal-presets')

    await open(app, '/history')
    await app.js(`(() => { const b = document.querySelector('button[aria-label=Year]'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
    await app.waitFor(`!!document.querySelector('[role=listbox]')`)
    await sleep(400)
    const list = await app.js<{ height: number; scrolls: boolean; inside: boolean }>(`(() => {
      const el = document.querySelector('[role=listbox]'), r = el.getBoundingClientRect()
      const scroller = [el, ...el.querySelectorAll('*')].some((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))
      return { height: r.height, scrolls: scroller, inside: r.top >= 0 && r.bottom <= innerHeight } })()`)
    check(`${size.name}: the list of years is short and scrolls inside`, list.height <= 322 && list.scrolls && list.inside, list)
    await screenshot(OUT, `${size.name}-list`)
    await sh('input keyevent KEYCODE_BACK')
    check(`${size.name}: Back closes the list`, (await app.waitFor(`!document.querySelector('[role=listbox]')`, 5000)) && (await app.path()) === '/history')

    await open(app, '/dashboard')
    await press(app, 'Edit')
    await app.waitFor(`!!document.querySelector('[aria-label="Move card up"]')`)
    const names = await app.js<{ name: string; width: number; above: boolean }[]>(`[...document.querySelectorAll('main article')].map((card) => {
      const link = card.querySelector('header a').getBoundingClientRect(), up = card.querySelector('[aria-label="Move card up"]').getBoundingClientRect()
      return { name: card.getAttribute('aria-label'), width: Math.round(link.width), above: link.bottom <= up.top + 1 } })`)
    check(`${size.name}: card names keep their width above the edit buttons`, names.length > 0 && names.every((n) => n.width >= 120 && n.above), names.filter((n) => n.width < 120 || !n.above))
    await screenshot(OUT, `${size.name}-dashboard-edit`)
    await press(app, 'Done')

    for (const route of COLUMN_ROUTES) {
      await open(app, route)
      const columns = await columnsOf(app)
      if (size.name === 'phone' && ['/steps', '/statistics', '/dashboard'].includes(route)) {
        await app.waitFor(`!!document.querySelector('main [role=img]')`)
        const box = await app.js<{ left: number; right: number; width: number }>(`(() => { const r = document.querySelector('main [role=img]').getBoundingClientRect(); return { left: r.left, right: r.right, width: innerWidth } })()`)
        check(`${size.name} ${route} has a chart as wide as the screen`, box.left <= 1 && box.right >= box.width - 1, box)
      }
      check(`${size.name} ${route} has ${size.name === 'tablet' ? 'two columns' : 'one column'}`, columns === (size.name === 'tablet' ? 2 : 1), columns)
    }
  }
  if (sizes.some((s) => s.name === 'tablet')) {
    await setSize(app, { size: '2560x1600', density: '320' })
    for (const route of COLUMN_ROUTES) {
      await open(app, route)
      check(`tablet on its side ${route} has two columns and fits`, (await columnsOf(app)) === 2 && (await app.noHorizontalOverflow()))
      await screenshot(OUT, `landscape-${route.slice(1) || 'today'}`)
    }
  }
  await setSize(app, SIZES[0])
  await checkSystemBars(app)
  await checkSteps(app)
}

/** The clock and the other icons of Android's bars follow the theme of the app, not that of the phone. */
async function checkSystemBars(app: App): Promise<void> {
  const setTheme = async (mode: string) => {
    await app.js(`(() => { const k = 'fitvora:appearance'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? '{}'), mode: '${mode}' })); setTimeout(() => location.reload(), 50); return true })()`)
    await sleep(2500)
    await app.connect()
    await app.ready()
    await sleep(500)
  }
  /** Android lists LIGHT_STATUS_BARS for a window that wants dark icons. */
  const darkIcons = async () => {
    const own = (await sh('dumpsys window windows')).split(/Window #\d+ /).find((w) => w.includes(`${PKG}/`))
    return { found: own !== undefined, dark: /LIGHT_STATUS_BARS/.test(own ?? '') }
  }
  for (const [phone, mode, wanted] of [['no', 'dark', false], ['yes', 'light', true]] as const) {
    await sh(`cmd uimode night ${phone}`)
    await setTheme(mode)
    const found = await darkIcons()
    check(`the status bar icons stand out from the ${mode} app on a ${phone === 'yes' ? 'dark' : 'light'} phone`, found.found && found.dark === wanted, found)
    await screenshot(OUT, `phone-status-bar-${mode}`)
  }
  // The app is light now. A dialog and the menu darken the screen behind the icons.
  for (const [name, route, show] of [
    ['dialog', '/nutrition/meal-presets', () => press(app, 'New meal')],
    ['menu', '/', () => app.js(`document.querySelector('header button').click(), true`)],
  ] as const) {
    await open(app, route)
    await show()
    await app.waitFor(`!!document.querySelector('[role=dialog][data-state=open]')`)
    await sleep(800)
    const shown = await darkIcons()
    check(`the status bar icons are light behind the ${name}`, shown.found && !shown.dark, shown)
    await screenshot(OUT, `phone-status-bar-${name}`)
    await sh('input keyevent KEYCODE_BACK')
    await app.waitFor(`!document.querySelector('[role=dialog]')`)
    await sleep(800)
    check(`they are dark again after the ${name}`, (await darkIcons()).dark)
  }
  await sh('cmd uimode night no')
  await setTheme('system')
}

interface StepStatus {
  available: boolean
  on: boolean
  allowed: boolean
  paused: boolean
}

async function checkSteps(app: App): Promise<void> {
  const today = await app.js<string>(`new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)`)
  const status = () => app.ok<StepStatus>('steps_sync', { today })
  const service = async () => /StepService/.test(await sh(`dumpsys activity services ${PKG}`))
  const before = await status()
  check('the step counter is off until it is turned on', !before.on && !(await service()), before)
  check('it can be turned on', await app.ok<boolean>('steps_turn', { on: true }))
  if (!before.available) {
    console.log('note  this device has no step sensor: counting itself is not checked')
    await app.ok('steps_turn', { on: false })
    return
  }
  await sleep(2000)
  check('it runs in the background with a notification', (await service()) && /channel=steps\b/.test(await sh('dumpsys notification --noredact')))
  await app.ok('steps_pause', { paused: true, untilMs: Date.now() + 3_600_000 })
  check('it pauses', (await status()).paused)
  await app.ok('steps_pause', { paused: false, untilMs: null })
  check('it resumes', !(await status()).paused)
  await sh('input keyevent KEYCODE_HOME')
  await sleep(1000)
  await sh(`am kill ${PKG}`)
  check('it goes on while the app is in the background', await service())
  await app.launch()
  await app.ok('steps_turn', { on: false })
  await sleep(1000)
  check('it stops when it is turned off', !(await service()))
}

// ------------------------------------------------------------ files

/** Tap something of Android's own screens, found by its text. */
async function tapNative(pattern: RegExp, timeoutMs = 30_000): Promise<void> {
  const end = Date.now() + timeoutMs
  let seen: string[] = []
  while (Date.now() < end) {
    await sh('uiautomator dump /data/local/tmp/ui.xml')
    const xml = await sh('cat /data/local/tmp/ui.xml')
    seen = []
    // Android's own “isn't responding” dialog, on a busy computer, covers what is looked for.
    const wanted = /text="[^"]*isn(?:'|&apos;|’)t responding"/.test(xml) ? /^Wait$/ : pattern
    for (const node of xml.match(/<node [^>]*>/g) ?? []) {
      const text = /\btext="([^"]*)"/.exec(node)?.[1] ?? ''
      if (text) seen.push(text)
      const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node)?.slice(1).map(Number)
      if (!wanted.test(text) || !b || /enabled="false"/.test(node)) continue
      await sh(`input tap ${(b[0]! + b[2]!) >> 1} ${(b[1]! + b[3]!) >> 1}`)
      if (wanted === pattern || pattern.test(text)) return
      break
    }
    await sleep(500)
  }
  await screenshot(OUT, 'file-picker-failed')
  throw new Error(`nothing matches ${pattern} on the screen; it shows: ${seen.join(' | ')}`)
}

const toastShown = (app: App, text: string) => app.waitFor(`document.body.innerText.includes(${JSON.stringify(text)})`, 20_000)

async function checkFiles(app: App): Promise<void> {
  const workouts = async () => (await app.ok<{ finished: unknown[] }>('workout_history_page', { before: null, filter: { exerciseId: null, categoryId: null } })).finished.length
  const downloads = async () => (await sh('ls /sdcard/Download')).split('\n').map((l) => l.trim())
  const saveAs = async (button: string, done: string) => {
    // The message of the save before may still be there.
    await app.waitFor(`!document.body.innerText.includes(${JSON.stringify(done)})`)
    await press(app, button)
    await tapNative(/^save$/i)
    return toastShown(app, done)
  }
  /** The page loads again after a change of all data, and then shows its message. */
  const reloaded = async (message: string) => {
    await sleep(1000)
    await app.connect()
    await app.ready()
    return toastShown(app, message)
  }

  await sh('rm -f /sdcard/Download/Fitvora-*')
  const before = await workouts()
  await open(app, '/settings/your-data')
  check('a backup is saved with the file picker', await saveAs('Back up', 'Backup saved'))
  check('JSON is saved with the file picker', await saveAs('Everything (JSON)', 'Export saved'))
  await saveAs('Workouts (CSV)', 'Export saved')
  const files = await downloads()
  const named = (pattern: RegExp) => files.find((f) => pattern.test(f)) ?? ''
  const backup = named(/^Fitvora-backup-[\d-]+\.db$/)
  const csv = named(/^Fitvora-workouts-[\d-]+\.csv$/)
  check('the files have their names', !!backup && !!csv && !!named(/^Fitvora-[\d-]+\.json$/), files)
  const lines = (await sh(`cat /sdcard/Download/${csv}`)).split('\n')
  check('the CSV file has a line for each set', lines.length === 1 + before * 3 && lines[1]?.includes('Größe 💪') === true, lines.slice(0, 2))

  // Import what was deleted, then undo that.
  const { finished } = await app.ok<{ finished: { id: number }[] }>('workout_history_page', { before: null, filter: { exerciseId: null, categoryId: null } })
  await app.ok('workout_delete', { id: finished[0]!.id })
  await press(app, 'Import a file')
  await tapNative(/^Fitvora-[\d-]+\.json$/)
  await press(app, 'Import')
  check('an import adds the missing workout', (await reloaded('Imported 1 workout')) && (await workouts()) === before)
  await press(app, 'Undo')
  await press(app, 'Go back')
  check('undo takes the import back', (await reloaded('Earlier data restored')) && (await workouts()) === before - 1)

  // A file that is not a backup is refused.
  await press(app, 'Restore a backup')
  await tapNative(/^Fitvora-[\d-]+\.json$/)
  check('a wrong file is refused', (await toastShown(app, 'not a Fitvora backup')) && (await workouts()) === before - 1)

  // A restore over existing data warns first, and Cancel changes nothing.
  await press(app, 'Restore a backup')
  await tapNative(new RegExp(`^${backup.replaceAll('.', '\\.')}$`))
  check('a restore warns that it replaces everything', await toastShown(app, 'Everything now in Fitvora on this device will be deleted'))
  await screenshot(OUT, 'phone-restore-warning')
  await press(app, 'Cancel')
  check('Cancel keeps the data', (await workouts()) === before - 1)
  await press(app, 'Restore a backup')
  await tapNative(new RegExp(`^${backup.replaceAll('.', '\\.')}$`))
  await press(app, 'Replace everything')
  check('a restore replaces the data', (await reloaded('Backup restored')) && (await workouts()) === before)
  await press(app, 'Undo')
  await press(app, 'Go back')
  check('undo takes the restore back', (await reloaded('Earlier data restored')) && (await workouts()) === before - 1)

  // A new phone: restore during first-run setup.
  await startFresh(app)
  await press(app, 'Restore a backup')
  await tapNative(new RegExp(`^${backup.replaceAll('.', '\\.')}$`))
  await press(app, 'Restore')
  const restored = await reloaded('Backup restored')
  check('a backup restores an empty app', restored && (await workouts()) === before)
  check('setup is done after a restore', !(await app.bodyHas('Welcome to Fitvora')))
  await sh('rm -f /sdcard/Download/Fitvora-*')
}

// ------------------------------------------------------------ main

async function main(): Promise<number> {
  const { values } = parseArgs({ options: { only: { type: 'string' }, size: { type: 'string' }, routes: { type: 'string' }, apk: { type: 'string' } } })
  const chosen = values.only?.split(',') ?? (values.routes === undefined ? [...PARTS] : ['pages', 'axe'])
  // Any record numbers do here: a misspelt page should not cost a start of the emulator.
  if (values.routes !== undefined) pickRoutes(allRoutes({ history: 1, exercises: 1, routines: 1, progress: 1, body: 1, nutrition: 1 }), values.routes)
  const unknown = chosen.find((p) => !PARTS.includes(p as Part))
  if (unknown) throw new Error(`unknown part ${unknown}; use ${PARTS.join(', ')}`)
  const parts = new Set(chosen as Part[])
  const sizes = SIZES.filter((s) => !values.size || s.name === values.size)
  if (!sizes.length) throw new Error(`unknown size ${values.size}; use phone or tablet`)

  // Before the emulator starts, which takes minutes.
  const apk = values.apk ?? findApk()
  console.log(`checking ${apk}`)

  await startEmulator()
  await waitForBoot()
  if ((await sh('getprop ro.boot.qemu')) !== '1') throw new Error('this check clears the app’s data and runs only on an emulator')
  console.log(`the device is ready; its storage:\n${await sh('df -h /data')}`)
  await $`adb install -r -g ${apk}`.quiet()
  await sh('settings put system screen_off_timeout 1800000')
  await sh('input keyevent KEYCODE_WAKEUP')
  await sh('wm dismiss-keyguard')
  // A busy computer makes Android's own System UI slow; its dialog would cover the app.
  await sh('settings put global hide_error_dialogs 1')

  const app = new App(PKG)
  let findings: Finding[] = []
  try {
    await startFresh(app)
    const info = await app.ok<{ name: string; os: string; version: string }>('app_info')
    check('the app runs on Android', info.name === 'Fitvora' && info.os === 'android', info)
    for (let i = 0; i < 3; i++) await press(app, 'Next')
    await press(app, 'Start')
    check('first-run setup opens the app', await app.waitFor(`!!document.getElementById('main-content')`))
    const ids = await addRecords(app)
    if (parts.has('pages') || parts.has('axe')) findings = await checkPages(app, parts, sizes, ids, values.routes)
    if (parts.has('touch')) await checkTouch(app, sizes)
    if (parts.has('files')) await checkFiles(app)
  } finally {
    await sh('wm size reset')
    await sh('wm density reset')
    await sh('cmd uimode night no')
    app.close()
  }

  for (const f of findings.filter((f) => !BLOCKING.includes(f.impact ?? ''))) console.log(`warn  ${f.size}/${f.theme} ${f.route}  ${f.id} (${f.impact}): ${f.help}`)
  mkdirSync(OUT, { recursive: true })
  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ parts: [...parts], routes: values.routes ?? 'all', checks, findings }, null, 2))
  const failed = checks.filter((c) => !c.ok)
  console.log(`\n${checks.length - failed.length}/${checks.length} checks pass. Report: test-results/emulator-check/report.json`)
  return failed.length ? 1 : 0
}

if (import.meta.main) {
  main().then(
    (code) => process.exit(code),
    async (e) => {
      console.error(e)
      mkdirSync(OUT, { recursive: true })
      const log = await $`timeout 30 adb logcat -d -t 5000`.nothrow().quiet()
      writeFileSync(join(OUT, 'logcat.txt'), log.stdout)
      process.exit(2)
    },
  )
}
