<script setup lang="ts">
import BottomSheet from './BottomSheet.vue'
import { useUi } from '@/stores/ui'
const ui = useUi()
</script>

<template>
  <BottomSheet v-if="ui.confirmState" :title="ui.confirmState.title" @close="ui.answerConfirm(false)">
    <p v-if="ui.confirmState.message" class="text-muted">{{ ui.confirmState.message }}</p>
    <template #footer>
      <div class="flex justify-end gap-2">
        <button class="btn-ghost" @click="ui.answerConfirm(false)">Vazgeç</button>
        <button :class="ui.confirmState.danger ? 'btn bg-danger text-white' : 'btn-primary'" autofocus @click="ui.answerConfirm(true)">
          {{ ui.confirmState.confirmLabel ?? 'Tamam' }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
