<script setup lang="ts">
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
</script>

<template>
  <AlertDialog :open="confirmState.open" @update:open="(o) => !o && settleConfirm(false)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ confirmState.title }}</AlertDialogTitle>
        <AlertDialogDescription v-if="confirmState.description" class="whitespace-pre-line">{{ confirmState.description }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel @click="settleConfirm(false)">{{ confirmState.cancelLabel }}</AlertDialogCancel>
        <!-- Not AlertDialogAction: that closes the dialog first, which counts as cancelling. -->
        <Button :variant="confirmState.destructive ? 'destructive' : 'default'" @click="settleConfirm(true)">{{ confirmState.confirmLabel }}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
