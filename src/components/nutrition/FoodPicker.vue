<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SearchInput from '@/components/forms/SearchInput.vue'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { nutrientText, searchByName } from '@/lib/nutrition'
import { useFoodsStore } from '@/stores/foods'
import type { Food } from '@/types/nutrition'

/** Choose one food preset. */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [food: Food] }>()
const store = useFoodsStore()
const search = ref('')
const shown = computed(() => searchByName(store.foods, search.value))
watch(open, (isOpen) => isOpen && (search.value = ''))

function pick(food: Food) {
  emit('pick', food)
  open.value = false
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[80svh] flex-col p-4">
      <DialogHeader class="text-left">
        <DialogTitle>Choose a preset</DialogTitle>
        <DialogDescription>It fills in the food; you can still change it.</DialogDescription>
      </DialogHeader>
      <SearchInput v-model="search" class="h-11" placeholder="Search presets…" aria-label="Search presets" />
      <ul class="min-h-0 flex-1 divide-y overflow-y-auto rounded-lg border" aria-label="Food presets">
        <li v-for="f in shown" :key="f.id">
          <button
            type="button"
            class="hover:bg-accent/40 focus-visible:ring-ring/50 min-h-14 w-full px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
            @click="pick(f)"
          >
            <span class="block font-medium break-words">{{ f.name }}<span v-if="f.serving" class="text-muted-foreground font-normal"> · {{ f.serving }}</span></span>
            <span class="text-muted-foreground block">{{ nutrientText(f) }}</span>
          </button>
        </li>
        <li v-if="!shown.length" class="text-muted-foreground p-6 text-center text-sm">No presets match.</li>
      </ul>
    </DialogContent>
  </Dialog>
</template>
