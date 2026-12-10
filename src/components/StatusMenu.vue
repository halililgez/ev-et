<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { ItemStatus } from '@/types'
import { STATUS, STATUS_ORDER } from '@/lib/labels'
import { usePopover } from '@/composables/usePopover'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ status: ItemStatus; itemName: string }>()
const emit = defineEmits<{ change: [ItemStatus] }>()
const trigger = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const pop = usePopover(trigger, panel, { align: 'end' })

watch(pop.open, async (v) => {
  if (!v) return
  await nextTick()
  panel.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
})

function pick(s: ItemStatus) {
  pop.close()
  trigger.value?.focus({ preventScroll: true })
  if (s !== props.status) emit('change', s)
}

function onKey(e: KeyboardEvent) {
  const items = [...(panel.value?.querySelectorAll<HTMLElement>('[role=menuitemradio]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus()
  else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus()
  else if (e.key === 'Escape') {
    // Üstteki pencere de kapanmasın
    e.stopPropagation()
    pop.close()
    trigger.value?.focus({ preventScroll: true })
  } else if (e.key === 'Tab') pop.close()
  else return
  if (e.key !== 'Tab') e.preventDefault()
}
</script>

<template>
  <div class="relative">
    <button
      ref="trigger"
      type="button"
      class="badge min-h-8 gap-1 pr-1.5"
      :class="STATUS[status].tone"
      :aria-label="`${itemName}: durum ${STATUS[status].label}. Değiştir`"
      :aria-expanded="pop.open.value"
      aria-haspopup="menu"
      @click.stop.prevent="pop.toggle()"
    >
      {{ STATUS[status].short }}
      <AppIcon name="down" :size="14" class="transition-transform" :class="pop.open.value && 'rotate-180'" />
    </button>
    <Teleport to="body">
      <div
        v-if="pop.open.value"
        ref="panel"
        role="menu"
        :aria-label="`${itemName} durumu`"
        class="status-panel fixed z-[80] w-48 overflow-hidden rounded-2xl border border-line bg-surface py-1 shadow-[var(--shadow-lift)]"
        :style="pop.style.value"
        @keydown="onKey"
        @click.stop
      >
        <button
          v-for="s in STATUS_ORDER"
          :key="s"
          type="button"
          role="menuitemradio"
          :aria-checked="s === status"
          class="flex min-h-11 w-full items-center gap-2.5 px-3.5 text-left text-sm font-semibold outline-none hover:bg-surface-2 focus-visible:bg-rose-soft"
          @click.stop.prevent="pick(s)"
        >
          <span class="size-2.5 rounded-full" :class="STATUS[s].tone" style="background: currentColor" />
          <span class="flex-1">{{ STATUS[s].label }}</span>
          <AppIcon v-if="s === status" name="check" :size="16" class="text-rose-strong" />
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.status-panel {
  animation: st-in 0.14s ease-out;
}
@keyframes st-in {
  from {
    opacity: 0;
    transform: translateY(-3px);
  }
}
</style>
