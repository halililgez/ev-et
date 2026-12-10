<script setup lang="ts" generic="T extends string">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { usePopover } from '@/composables/usePopover'
import { normalize } from '@/lib/filter'

const model = defineModel<T>({ required: true })
/** icon: etiketin önünde gösterilecek emoji */
const props = defineProps<{ id?: string; options: Array<{ value: T; label: string; icon?: string }>; ariaLabel?: string; placeholder?: string }>()

const uid = `sel-${Math.random().toString(36).slice(2, 8)}`
const trigger = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const pop = usePopover(trigger, panel, { matchWidth: true })
const active = ref(0)
let typed = ''
let typedTimer: ReturnType<typeof setTimeout> | undefined

const current = computed(() => props.options.find((o) => o.value === model.value))

watch(pop.open, async (v) => {
  if (!v) return
  active.value = Math.max(0, props.options.findIndex((o) => o.value === model.value))
  await nextTick()
  panel.value?.focus({ preventScroll: true })
  scrollActive()
})

function scrollActive() {
  nextTick(() => panel.value?.querySelector(`#${uid}-${active.value}`)?.scrollIntoView({ block: 'nearest' }))
}

function choose(i: number) {
  const o = props.options[i]
  if (o) model.value = o.value
  pop.close()
  trigger.value?.focus({ preventScroll: true })
}

function move(to: number) {
  const n = props.options.length
  if (!n) return
  active.value = Math.min(n - 1, Math.max(0, to))
  scrollActive()
}

function onTriggerKey(e: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
    e.preventDefault()
    pop.show()
  }
}

function onListKey(e: KeyboardEvent) {
  switch (e.key) {
    case 'ArrowDown':
      move(active.value + 1)
      break
    case 'ArrowUp':
      move(active.value - 1)
      break
    case 'Home':
      move(0)
      break
    case 'End':
      move(props.options.length - 1)
      break
    case 'Enter':
    case ' ':
      choose(active.value)
      break
    case 'Escape':
      // Üstteki BottomSheet kapanmasın
      e.stopPropagation()
      pop.close()
      trigger.value?.focus({ preventScroll: true })
      break
    case 'Tab':
      pop.close()
      return
    default:
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        // Harfle atlama: yazılan baş harflerle eşleşen ilk seçenek
        clearTimeout(typedTimer)
        typed += e.key
        typedTimer = setTimeout(() => (typed = ''), 600)
        const q = normalize(typed)
        const i = props.options.findIndex((o) => normalize(o.label).startsWith(q))
        if (i >= 0) move(i)
      }
      return
  }
  e.preventDefault()
}
</script>

<template>
  <div class="relative">
    <button
      :id="id"
      ref="trigger"
      type="button"
      class="input flex items-center gap-2 pr-10 text-left"
      :class="pop.open.value && 'border-rose-strong ring-4 ring-rose/25'"
      aria-haspopup="listbox"
      :aria-expanded="pop.open.value"
      :aria-controls="`${uid}-list`"
      :aria-label="ariaLabel"
      @click="pop.toggle()"
      @keydown="onTriggerKey"
    >
      <span v-if="current?.icon" aria-hidden="true">{{ current.icon }}</span>
      <span class="min-w-0 flex-1 truncate" :class="!current && 'text-muted/70'">{{ current?.label ?? placeholder ?? 'Seçin' }}</span>
    </button>
    <AppIcon
      name="down"
      :size="18"
      class="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted transition-transform"
      :class="pop.open.value && 'rotate-180'"
    />

    <Teleport to="body">
      <ul
        v-if="pop.open.value"
        :id="`${uid}-list`"
        ref="panel"
        role="listbox"
        tabindex="-1"
        :aria-label="ariaLabel"
        :aria-activedescendant="`${uid}-${active}`"
        class="sel-panel fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--shadow-lift)] outline-none"
        :style="pop.style.value"
        @keydown="onListKey"
      >
        <li
          v-for="(o, i) in options"
          :id="`${uid}-${i}`"
          :key="o.value"
          role="option"
          :aria-selected="o.value === model"
          class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-[0.95rem]"
          :class="[i === active && 'bg-rose-soft text-rose-strong', o.value === model && 'font-bold']"
          @pointermove="active = i"
          @click="choose(i)"
        >
          <span v-if="o.icon" aria-hidden="true">{{ o.icon }}</span>
          <span class="min-w-0 flex-1 truncate">{{ o.label }}</span>
          <AppIcon v-if="o.value === model" name="check" :size="16" class="shrink-0 text-rose-strong" />
        </li>
      </ul>
    </Teleport>
  </div>
</template>

<style scoped>
.sel-panel {
  animation: sel-in 0.14s ease-out;
}
@keyframes sel-in {
  from {
    opacity: 0;
    transform: translateY(-3px);
  }
}
</style>
