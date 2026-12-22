<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon, EllipsisVerticalIcon, EyeIcon, EyeOffIcon, ListIcon, PlusIcon } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import BackLink from '@/components/shared/BackLink.vue'
import DataState from '@/components/shared/DataState.vue'
import PageHeader from '@/components/shared/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useConfirm } from '@/composables/useConfirm'
import { useMeasureText } from '@/composables/useMeasureText'
import { useNativeAction } from '@/composables/useNativeAction'
import { moved } from '@/lib/order'
import { useBodyStore } from '@/stores/body'
import type { MeasurementType } from '@/types/body'

/** Which measurements the Body page shows, in which order, and the user's own. */
// The route passes its slug; this is the only page of this kind below Body.
defineOptions({ inheritAttrs: false })
const store = useBodyStore()
const confirm = useConfirm()
const measure = useMeasureText()
const { busy, run } = useNativeAction()
onMounted(store.load)

const open = ref(false)
/** The measurement in the dialog; `id` null adds a new one. */
const draft = ref<{ id: number | null; name: string; unit: string; unitFixed: boolean }>({ id: null, name: '', unit: '', unitFixed: false })
function edit(type?: MeasurementType) {
  draft.value = {
    id: type?.id ?? null,
    name: type?.name ?? '',
    unit: type?.unit ?? 'cm',
    unitFixed: !!type && (type.key !== null || type.entries > 0 || type.goal !== null),
  }
  open.value = true
}
const valid = computed(() => !!draft.value.name.trim() && !!draft.value.unit.trim())
const save = () =>
  run('Saving the measurement', async () => {
    await store.saveType(draft.value.id, draft.value.name, draft.value.unit)
    open.value = false
  })

const move = (index: number, by: -1 | 1) => run('Moving the measurement', () => store.reorderTypes(moved(store.types, index, by).map((t) => t.id)))
const show = (type: MeasurementType) => run('Changing the measurement', () => store.showType(type.id, !type.visible))

async function remove(type: MeasurementType) {
  const ok = await confirm({
    title: `Delete “${type.name}”?`,
    description: type.entries ? `Everything logged for it (${type.entries}) is deleted too. To keep it, hide the measurement instead.` : 'Nothing is logged for it.',
    confirmLabel: 'Delete',
    destructive: true,
  })
  if (ok) await run('Deleting the measurement', () => store.removeType(type.id))
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 p-4 sm:p-6 lg:p-8">
    <BackLink to="/body">Body</BackLink>
    <PageHeader title="Measurements" description="Choose what the Body page shows, and add your own." :icon="ListIcon">
      <template v-if="store.status === 'ready'" #actions>
        <Button class="h-11" @click="edit()"><PlusIcon /> New measurement</Button>
      </template>
    </PageHeader>
    <DataState :status="store.status" :error="store.error" @retry="store.load">
      <ul class="bg-card divide-y rounded-lg border">
        <li v-for="(t, i) in store.types" :key="t.id" class="flex min-h-14 items-center pl-4 text-sm">
          <span class="min-w-0 flex-1 break-words" :class="!t.visible && 'text-muted-foreground'">
            {{ t.name }} <span class="text-muted-foreground">({{ measure(t.unit).unit }})</span>
          </span>
          <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Move ${t.name} up`" :disabled="busy || i === 0" @click="move(i, -1)"><ArrowUpIcon /></Button>
          <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Move ${t.name} down`" :disabled="busy || i === store.types.length - 1" @click="move(i, 1)"><ArrowDownIcon /></Button>
          <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Show ${t.name}`" :aria-pressed="t.visible" :disabled="busy" @click="show(t)">
            <EyeIcon v-if="t.visible" /><EyeOffIcon v-else class="text-muted-foreground" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Actions for ${t.name}`"><EllipsisVerticalIcon /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="[&_[role=menuitem]]:min-h-11">
              <DropdownMenuItem @select="edit(t)">Edit</DropdownMenuItem>
              <DropdownMenuItem v-if="t.key === null" variant="destructive" :disabled="busy" @select="remove(t)">Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </DataState>
    <Dialog v-model:open="open">
      <DialogContent class="max-h-[85svh] overflow-y-auto p-4" @interact-outside.prevent>
        <DialogHeader class="text-left">
          <DialogTitle>{{ draft.id === null ? 'New measurement' : 'Edit measurement' }}</DialogTitle>
          <DialogDescription>{{ draft.unitFixed ? 'The unit is in use, so it stays.' : 'With the unit kg, values follow your weight unit.' }}</DialogDescription>
        </DialogHeader>
        <form class="space-y-4" @submit.prevent="save">
          <div class="space-y-1.5">
            <Label for="measurement-name">Name</Label>
            <Input id="measurement-name" v-model="draft.name" class="h-11" maxlength="60" required />
          </div>
          <div class="space-y-1.5">
            <Label for="measurement-unit">Unit</Label>
            <Input id="measurement-unit" v-model="draft.unit" class="h-11" maxlength="12" required :disabled="draft.unitFixed" />
          </div>
          <div class="flex justify-end gap-2">
            <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
            <Button type="submit" class="h-11" :disabled="busy || !valid">Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
