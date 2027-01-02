import { toast } from 'vue-sonner'
import { localDay } from '@/lib/dates'
import { describeBackup, describeImport } from '@/lib/dataSummary'
import { formatDate } from '@/lib/format'
import type { ConfirmOptions } from '@/composables/useConfirm'
import { db } from '@/services/db'
import { pickLocation, saveLocation } from '@/services/native'
import { discardStorage, flushStorage } from '@/services/storage'
import { useStepsStore } from '@/stores/steps'
import type { CsvTable } from '@/types/data'

/**
 * Backup, restore, export and import. Rust reads and writes the files; this asks where they are
 * and what to do. Every function resolves without doing anything when the user cancels.
 */

type Confirm = (options: ConfirmOptions) => Promise<boolean>

const NOTICE_KEY = 'fitvora:data-notice'

/** With the time: Android names a second file of the same name `….db (1)`, without its extension. */
function fileName(part: string, extension: string): string {
  const now = new Date()
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')
  return `Fitvora-${part ? `${part}-` : ''}${localDay(now)}-${time}.${extension}`
}

async function save(name: string, extension: string, write: (target: string) => Promise<void>, done: string): Promise<void> {
  const target = await saveLocation(name, [{ name: extension.toUpperCase(), extensions: [extension] }])
  if (!target) return
  // Settings are written with a short delay; they belong in the file.
  await flushStorage()
  await useStepsStore().sync()
  await write(target)
  toast.success(done)
}

export const saveBackup = () => save(fileName('backup', 'db'), 'db', db.backupSave, 'Backup saved')
export const saveJson = () => save(fileName('', 'json'), 'json', db.exportJson, 'Export saved')
export const saveCsv = (table: CsvTable) => save(fileName(table, 'csv'), 'csv', (target) => db.exportCsv(table, target), 'Export saved')

/**
 * Start again with the new data: every page, setting and reminder is read from the database when
 * the app loads. The message is shown after that.
 */
function reloadWith(message: string): void {
  sessionStorage.setItem(NOTICE_KEY, message)
  location.reload()
}

/** Show the message of a restore or import from before the reload. */
export function showDataNotice(): void {
  const message = sessionStorage.getItem(NOTICE_KEY)
  if (!message) return
  sessionStorage.removeItem(NOTICE_KEY)
  toast.success(message)
}

/** Run a change of the whole database. Settings held in memory must not be written over it. */
async function replaceData(change: () => Promise<void>, message: string): Promise<void> {
  await flushStorage()
  await useStepsStore().sync()
  await change()
  discardStorage()
  reloadWith(message)
}

/** Always asks, also when confirmations for deleting are turned off: nothing is merged. */
export async function restoreBackup(confirm: Confirm, firstRun = false): Promise<void> {
  const source = await pickLocation([{ name: 'Backup', extensions: ['db'] }])
  if (!source) return
  const contents = describeBackup(await db.backupInspect(source))
  const ok = await confirm({
    title: firstRun ? 'Restore this backup?' : 'Replace everything with this backup?',
    description: firstRun
      ? `It has ${contents}.`
      : [
          'Everything now in Fitvora on this device will be deleted and replaced, settings included. Anything you added after this backup was made will be lost, unless it is also in the backup.',
          `This backup has ${contents}.`,
          'You can undo this once, in Settings → Your data.',
        ].join('\n\n'),
    confirmLabel: firstRun ? 'Restore' : 'Replace everything',
    destructive: !firstRun,
  })
  if (ok) await replaceData(() => db.backupRestore(source), 'Backup restored')
}

export async function importFile(confirm: Confirm): Promise<void> {
  const source = await pickLocation([{ name: 'Fitvora export', extensions: ['json', 'csv'] }])
  if (!source) return
  const adds = describeImport(await db.importInspect(source))
  if (!adds) {
    toast.info('Nothing to import', { description: 'Everything in this file is already in the app.' })
    return
  }
  const ok = await confirm({
    title: 'Import this file?',
    description: `It adds ${adds}. What you already have stays as it is.`,
    confirmLabel: 'Import',
  })
  if (ok) await replaceData(async () => void (await db.importApply(source)), `Imported ${adds}`)
}

export async function undoLastChange(confirm: Confirm, madeAt: number): Promise<void> {
  const ok = await confirm({
    title: 'Go back to the earlier data?',
    description: `The app returns to how it was on ${formatDate(madeAt, { dateStyle: 'medium', timeStyle: 'short' })}. Anything you added since then is lost.`,
    confirmLabel: 'Go back',
    destructive: true,
  })
  if (ok) await replaceData(db.undoRestore, 'Earlier data restored')
}
