<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'

const props = withDefaults(defineProps<{ title: string; wide?: boolean; dismissible?: boolean }>(), { wide: false, dismissible: true })
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement | null>(null)
let lastFocus: Element | null = null

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.dismissible) emit('close')
  if (e.key === 'Tab' && panel.value) {
    const f = panel.value.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    if (!f.length) return
    const first = f[0]
    const last = f[f.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      last.focus()
      e.preventDefault()
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus()
      e.preventDefault()
    }
  }
}

onMounted(async () => {
  lastFocus = document.activeElement
  document.addEventListener('keydown', onKey)
  document.body.style.overflow = 'hidden'
  await nextTick()
  const auto = panel.value?.querySelector<HTMLElement>('[autofocus]')
  ;(auto ?? panel.value)?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
  if (lastFocus instanceof HTMLElement) lastFocus.focus({ preventScroll: true })
})
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <div class="sheet-backdrop absolute inset-0 bg-[#2a1b1f]/45 backdrop-blur-[2px]" @click="dismissible && emit('close')" />
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
        class="sheet-panel relative flex max-h-[92dvh] w-full flex-col rounded-t-[1.75rem] bg-cream shadow-[var(--shadow-lift)] outline-none md:rounded-[1.75rem]"
        :class="wide ? 'md:max-w-2xl' : 'md:max-w-lg'"
      >
        <div class="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line md:hidden" aria-hidden="true" />
        <header class="flex items-center gap-2 px-5 pt-3 pb-2 md:pt-5">
          <h2 class="flex-1 text-xl font-semibold">{{ title }}</h2>
          <slot name="header-actions" />
          <button class="icon-btn -mr-2" aria-label="Kapat" @click="emit('close')"><AppIcon name="close" /></button>
        </header>
        <div class="flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="border-t border-line bg-cream px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:rounded-b-[1.75rem]">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.sheet-panel {
  animation: sheet-up 0.24s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.sheet-backdrop {
  animation: fade 0.2s ease;
}
@keyframes sheet-up {
  from {
    transform: translateY(24px);
    opacity: 0.4;
  }
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
</style>
