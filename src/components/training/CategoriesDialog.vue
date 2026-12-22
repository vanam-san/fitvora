<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, Trash2Icon } from '@lucide/vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { ref, watch } from 'vue'
import ColourDot from '@/components/shared/ColourDot.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useConfirm } from '@/composables/useConfirm'
import { useNativeAction } from '@/composables/useNativeAction'
import { CATEGORY_COLOURS } from '@/lib/exercises'
import { moved } from '@/lib/order'
import { useExercisesStore } from '@/stores/exercises'
import type { Category } from '@/types/training'

const open = defineModel<boolean>('open', { required: true })
const store = useExercisesStore()
const confirm = useConfirm()
const { busy, run } = useNativeAction()

/** The category in the form; `id` null adds a new one. */
const form = ref<{ id: number | null; name: string; colour: string } | null>(null)
watch(open, () => (form.value = null))

const edit = (c: Category) => (form.value = { ...c })
const create = () => (form.value = { id: null, name: '', colour: CATEGORY_COLOURS[0].value })

async function save() {
  const f = form.value
  if (!f) return
  await run('Saving the category', async () => {
    await store.saveCategory(f.id, f.name, f.colour)
    form.value = null
  })
}

async function remove(c: Category) {
  const count = store.exercises.filter((e) => e.categoryId === c.id).length
  const ok = await confirm({
    title: `Delete “${c.name}”?`,
    description: count ? `Its exercises (${count}) stay and become uncategorised.` : 'It has no exercises.',
    confirmLabel: 'Delete',
    destructive: true,
  })
  if (ok) await run('Deleting the category', () => store.removeCategory(c.id))
}

const move = (index: number, by: -1 | 1) =>
  run('Moving the category', () => store.reorderCategories(moved(store.categories, index, by).map((c) => c.id)))
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[85svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>{{ form ? (form.id === null ? 'New category' : 'Edit category') : 'Categories' }}</DialogTitle>
        <DialogDescription>{{ form ? 'Choose a name and a colour.' : 'The library shows them in this order.' }}</DialogDescription>
      </DialogHeader>

      <form v-if="form" class="space-y-4" @submit.prevent="save">
        <div class="space-y-1.5">
          <Label for="category-name">Name</Label>
          <Input id="category-name" v-model="form.name" class="h-11" maxlength="60" required />
        </div>
        <RadioGroupRoot v-model="form.colour" aria-label="Colour" class="grid grid-cols-6 gap-2">
          <RadioGroupItem
            v-for="c in CATEGORY_COLOURS"
            :key="c.value"
            :value="c.value"
            :aria-label="c.label"
            class="data-[state=checked]:border-foreground focus-visible:ring-ring/50 grid size-11 place-items-center rounded-full border-2 border-transparent outline-none focus-visible:ring-[3px]"
          >
            <span class="size-7 rounded-full" :style="{ backgroundColor: c.value }" />
          </RadioGroupItem>
        </RadioGroupRoot>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" @click="form = null">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="busy || !form.name.trim()">Save</Button>
        </div>
      </form>

      <template v-else>
        <ul class="min-h-0 flex-1 divide-y overflow-y-auto rounded-lg border">
          <li v-for="(c, i) in store.categories" :key="c.id" class="flex min-h-12 items-center gap-1 pl-3 text-sm">
            <ColourDot :colour="c.colour" />
            <span class="ml-2 min-w-0 flex-1 truncate">{{ c.name }}</span>
            <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Move ${c.name} up`" :disabled="busy || i === 0" @click="move(i, -1)"><ArrowUpIcon /></Button>
            <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Move ${c.name} down`" :disabled="busy || i === store.categories.length - 1" @click="move(i, 1)"><ArrowDownIcon /></Button>
            <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Edit ${c.name}`" @click="edit(c)"><PencilIcon /></Button>
            <Button variant="ghost" size="icon" class="h-11 w-9" :aria-label="`Delete ${c.name}`" :disabled="busy" @click="remove(c)"><Trash2Icon /></Button>
          </li>
        </ul>
        <Button variant="outline" class="h-11" @click="create"><PlusIcon /> New category</Button>
      </template>
    </DialogContent>
  </Dialog>
</template>
