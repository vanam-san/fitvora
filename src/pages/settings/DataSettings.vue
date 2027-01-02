<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { isTauri } from '@/composables/usePlatform'
import { formatDate } from '@/lib/format'
import { db } from '@/services/db'
import { importFile, restoreBackup, saveBackup, saveCsv, saveJson, undoLastChange } from '@/services/userData'

const confirm = useConfirm()
const { busy, run } = useNativeAction()
const native = isTauri()
/** When the copy for "Undo" was made. */
const undoFrom = ref<number | null>(null)

onMounted(async () => {
  if (native) undoFrom.value = (await run('Reading the data status', db.undoStatus)) ?? null
})
</script>

<template>
  <div class="space-y-6" :aria-busy="busy">
    <Alert v-if="!native">
      <AlertDescription>Backup, export and import need the Fitvora app.</AlertDescription>
    </Alert>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">Backup</CardTitle>
        <CardDescription>
          One file with everything, settings included. Keep a copy somewhere else, or restore it in Fitvora on another phone or computer: the same file works on Android, Windows and Linux.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="flex flex-wrap gap-2">
          <Button :disabled="!native || busy" @click="run('Backup', saveBackup)">Back up</Button>
          <Button variant="outline" :disabled="!native || busy" @click="run('Restore', () => restoreBackup(confirm))">Restore a backup</Button>
        </div>
        <p class="text-sm"><strong class="font-medium">Restoring replaces everything in the app</strong> with what is in the backup. It does not add the two together.</p>
        <p class="text-muted-foreground text-sm">The file is not encrypted: anyone who has it can read it. Theme, accent colour and corner radius are not in it.</p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">Export</CardTitle>
        <CardDescription>JSON has all your training, food and body data. CSV opens in a spreadsheet, in kilograms and metres.</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-wrap gap-2">
        <Button variant="outline" :disabled="!native || busy" @click="run('Export', saveJson)">Everything (JSON)</Button>
        <Button variant="outline" :disabled="!native || busy" @click="run('Export', () => saveCsv('workouts'))">Workouts (CSV)</Button>
        <Button variant="outline" :disabled="!native || busy" @click="run('Export', () => saveCsv('food'))">Food (CSV)</Button>
        <Button variant="outline" :disabled="!native || busy" @click="run('Export', () => saveCsv('measurements'))">Measurements (CSV)</Button>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-base">Import</CardTitle>
        <CardDescription>Adds what is missing from a Fitvora JSON or CSV file. You see what it adds first, and nothing you have is changed.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" :disabled="!native || busy" @click="run('Import', () => importFile(confirm))">Import a file</Button>
      </CardContent>
    </Card>

    <Card v-if="undoFrom !== null">
      <CardHeader>
        <CardTitle class="text-base">Undo the last restore or import</CardTitle>
        <CardDescription>
          Goes back to your data from {{ formatDate(undoFrom, { dateStyle: 'medium', timeStyle: 'short' }) }}, just before it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" :disabled="busy" @click="run('Undo', () => undoLastChange(confirm, undoFrom!))">Undo</Button>
      </CardContent>
    </Card>
  </div>
</template>
