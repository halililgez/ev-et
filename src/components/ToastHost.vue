<script setup lang="ts">
import { useToast } from '@/stores/toast'
import AppIcon from './AppIcon.vue'
const toast = useToast()
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite" role="status">
    <TransitionGroup name="toast">
      <div
        v-for="t in toast.toasts"
        :key="t.id"
        class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold shadow-[var(--shadow-lift)]"
        :class="t.tone === 'error' ? 'bg-danger text-white' : 'bg-ink text-cream'"
      >
        <AppIcon v-if="t.tone === 'success'" name="checkCircle" :size="18" class="text-sage" />
        <AppIcon v-else-if="t.tone === 'error'" name="alert" :size="18" />
        <span class="flex-1">{{ t.message }}</span>
        <button
          v-if="t.action"
          class="rounded-full px-2 py-1 font-bold text-rose underline-offset-2 hover:underline"
          @click="
            t.action.run();
            toast.dismiss(t.id)
          "
        >
          {{ t.action.label }}
        </button>
        <button class="-mr-1 opacity-70 hover:opacity-100" aria-label="Kapat" @click="toast.dismiss(t.id)">
          <AppIcon name="close" :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 0.2s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.98);
}
</style>
