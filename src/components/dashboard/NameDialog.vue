<script setup lang="ts">
import { ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** The name of a new dashboard, or a new name for one. */
const props = defineProps<{ name: string | null }>()
const emit = defineEmits<{ save: [name: string] }>()
const open = defineModel<boolean>('open', { required: true })
const text = ref('')
watch(open, (now) => now && (text.value = props.name ?? ''))
function save() {
  emit('save', text.value.trim())
  open.value = false
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="p-4">
      <DialogHeader class="text-left">
        <DialogTitle>{{ name === null ? 'New dashboard' : 'Rename the dashboard' }}</DialogTitle>
        <DialogDescription>For example “Strength” or “Every morning”.</DialogDescription>
      </DialogHeader>
      <form class="space-y-4" @submit.prevent="save">
        <div class="space-y-1.5">
          <Label for="dashboard-name">Name</Label>
          <Input id="dashboard-name" v-model="text" class="h-11" maxlength="40" autocomplete="off" />
        </div>
        <div class="flex justify-end gap-2">
          <Button type="button" variant="outline" class="h-11" @click="open = false">Cancel</Button>
          <Button type="submit" class="h-11" :disabled="!text.trim()">Save</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
