<script setup lang="ts">
import { ref, watch } from 'vue'
import DatePicker from '@/components/forms/DatePicker.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const props = defineProps<{ title: string; description: string; confirmLabel: string; start: Date; busy: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [day: Date] }>()
const day = ref(props.start)
watch(open, (isOpen) => isOpen && (day.value = props.start))
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent>
      <DialogHeader class="text-left">
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description }}</DialogDescription>
      </DialogHeader>
      <div class="[&_button]:h-11"><DatePicker :model-value="day" @update:model-value="(d) => d && (day = d)" /></div>
      <DialogFooter><Button class="h-11" :disabled="busy" @click="emit('pick', day)">{{ confirmLabel }}</Button></DialogFooter>
    </DialogContent>
  </Dialog>
</template>
