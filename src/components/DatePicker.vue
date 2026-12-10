<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { usePopover } from '@/composables/usePopover'
import { daysUntil } from '@/lib/format'
import {
  MONTHS,
  MONTHS_SHORT,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  formatDateLong,
  isWithin,
  monthGrid,
  parseIsoDate,
  toIsoDate,
  todayIso,
  weekdayIndex,
} from '@/lib/date'

const model = defineModel<string | null>({ default: '' })
const props = withDefaults(
  defineProps<{
    id?: string
    min?: string
    max?: string
    placeholder?: string
    /** Seçili tarihin altında "Düğüne N gün" gibi bir not göstermek için ön ek */
    countdownLabel?: string
  }>(),
  { placeholder: 'Tarih seçin' },
)

const trigger = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const grid = ref<HTMLElement | null>(null)
const pop = usePopover(trigger, panel)

const view = ref<'days' | 'months'>('days')
/** Klavye odağındaki gün; görüntülenen ay da bundan türetilir */
const cursor = ref<Date>(new Date())
const today = todayIso()

const selected = computed(() => parseIsoDate(model.value))
const remaining = computed(() => daysUntil(model.value))
const days = computed(() => monthGrid(cursor.value.getFullYear(), cursor.value.getMonth()))
const weeks = computed(() => Array.from({ length: 6 }, (_, w) => days.value.slice(w * 7, w * 7 + 7)))
const cursorIso = computed(() => toIsoDate(cursor.value))

function startCursor(): Date {
  const base = selected.value ?? parseIsoDate(today)!
  const iso = toIsoDate(base)
  if (props.min && iso < props.min) return parseIsoDate(props.min)!
  if (props.max && iso > props.max) return parseIsoDate(props.max)!
  return base
}

watch(pop.open, async (v) => {
  if (!v) return
  view.value = 'days'
  cursor.value = startCursor()
  await focusCursor()
})

async function focusCursor() {
  await nextTick()
  grid.value?.querySelector<HTMLElement>(`[data-iso="${cursorIso.value}"]`)?.focus({ preventScroll: true })
}

function enabled(iso: string) {
  return isWithin(iso, props.min, props.max)
}

function pick(d: Date) {
  const iso = toIsoDate(d)
  if (!enabled(iso)) return
  model.value = iso
  closeAndReturn()
}
function clear() {
  model.value = ''
  closeAndReturn()
}
function closeAndReturn() {
  pop.close()
  trigger.value?.focus({ preventScroll: true })
}

function shiftMonth(n: number) {
  cursor.value = addMonths(cursor.value, n)
}
const canPrev = computed(() => !props.min || toIsoDate(new Date(cursor.value.getFullYear(), cursor.value.getMonth(), 0)) >= props.min)
const canNext = computed(() => !props.max || toIsoDate(new Date(cursor.value.getFullYear(), cursor.value.getMonth() + 1, 1)) <= props.max)

function onGridKey(e: KeyboardEvent) {
  const c = cursor.value
  let next: Date | null = null
  switch (e.key) {
    case 'ArrowLeft':
      next = addDays(c, -1)
      break
    case 'ArrowRight':
      next = addDays(c, 1)
      break
    case 'ArrowUp':
      next = addDays(c, -7)
      break
    case 'ArrowDown':
      next = addDays(c, 7)
      break
    case 'Home':
      next = addDays(c, -weekdayIndex(c))
      break
    case 'End':
      next = addDays(c, 6 - weekdayIndex(c))
      break
    case 'PageUp':
      next = addMonths(c, e.shiftKey ? -12 : -1)
      break
    case 'PageDown':
      next = addMonths(c, e.shiftKey ? 12 : 1)
      break
    case 'Enter':
    case ' ':
      e.preventDefault()
      pick(c)
      return
    default:
      return
  }
  e.preventDefault()
  cursor.value = next
  focusCursor()
}

function onPanelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    // Üstteki BottomSheet'in de kapanmaması için olayı burada bitir
    e.stopPropagation()
    e.preventDefault()
    if (view.value === 'months') {
      view.value = 'days'
      focusCursor()
    } else closeAndReturn()
  } else if (e.key === 'Tab') {
    pop.close()
  }
}

function pickMonth(m: number) {
  const c = cursor.value
  const last = new Date(c.getFullYear(), m + 1, 0).getDate()
  cursor.value = new Date(c.getFullYear(), m, Math.min(c.getDate(), last))
  view.value = 'days'
  focusCursor()
}
function monthEnabled(m: number) {
  const y = cursor.value.getFullYear()
  const first = toIsoDate(new Date(y, m, 1))
  const last = toIsoDate(new Date(y, m + 1, 0))
  return (!props.max || first <= props.max) && (!props.min || last >= props.min)
}

function dayClass(d: Date) {
  const iso = toIsoDate(d)
  const inMonth = d.getMonth() === cursor.value.getMonth()
  const isSel = model.value === iso
  return {
    'bg-rose-strong text-white dark:text-[#2a1b1f] font-bold shadow-[var(--shadow-soft)]': isSel,
    'hover:bg-rose-soft hover:text-rose-strong': !isSel && enabled(iso),
    'text-muted/45': !inMonth && !isSel,
    'ring-1 ring-inset ring-gold font-bold': iso === today && !isSel,
    'opacity-30 cursor-not-allowed line-through decoration-1': !enabled(iso),
  }
}
</script>

<template>
  <div class="relative @container">
    <button
      :id="id"
      ref="trigger"
      type="button"
      class="input flex items-center gap-3 pr-11 text-left"
      :class="pop.open.value && 'border-rose-strong ring-4 ring-rose/25'"
      aria-haspopup="dialog"
      :aria-expanded="pop.open.value"
      @click="pop.toggle()"
      @keydown.down.prevent="pop.show()"
    >
      <AppIcon name="calendar" :size="18" class="shrink-0 text-rose-strong" />
      <span v-if="selected" class="min-w-0 flex-1 truncate">
        {{ selected.getDate() }} {{ MONTHS[selected.getMonth()] }} {{ selected.getFullYear() }}<span class="hidden text-muted @[19rem]:inline">, {{ WEEKDAYS[weekdayIndex(selected)] }}</span>
      </span>
      <span v-else class="min-w-0 flex-1 truncate text-muted/70">{{ placeholder }}</span>
    </button>
    <button
      v-if="model"
      type="button"
      class="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
      aria-label="Tarihi temizle"
      @click="clear"
    >
      <AppIcon name="close" :size="16" />
    </button>
    <p v-if="countdownLabel && remaining != null && remaining >= 0" class="mt-1.5 text-sm font-semibold text-gold">
      {{ remaining === 0 ? 'Bugün! 💍' : `${countdownLabel} ${remaining.toLocaleString('tr-TR')} gün` }}
    </p>

    <Teleport to="body">
      <div
        v-if="pop.open.value"
        ref="panel"
        role="dialog"
        aria-label="Tarih seç"
        class="dp-panel fixed z-[80] w-[20rem] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-3 shadow-[var(--shadow-lift)]"
        :class="pop.placement.value === 'top' ? 'origin-bottom' : 'origin-top'"
        :style="pop.style.value"
        @keydown="onPanelKey"
      >
        <!-- Başlık -->
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="icon-btn size-9"
            :aria-label="view === 'days' ? 'Önceki ay' : 'Önceki yıl'"
            :disabled="view === 'days' && !canPrev"
            :class="view === 'days' && !canPrev && 'opacity-30'"
            @click="view === 'days' ? shiftMonth(-1) : shiftMonth(-12)"
          >
            <AppIcon name="back" :size="18" />
          </button>
          <button
            type="button"
            class="flex flex-1 items-center justify-center gap-1 rounded-full py-1.5 font-serif text-lg font-semibold hover:bg-surface-2"
            :aria-label="view === 'days' ? 'Ay ve yıl seç' : 'Gün görünümüne dön'"
            @click="view = view === 'days' ? 'months' : 'days'"
          >
            <template v-if="view === 'days'">{{ MONTHS[cursor.getMonth()] }} {{ cursor.getFullYear() }}</template>
            <template v-else>{{ cursor.getFullYear() }}</template>
            <AppIcon name="down" :size="16" class="text-muted transition-transform" :class="view === 'months' && 'rotate-180'" />
          </button>
          <button
            type="button"
            class="icon-btn size-9"
            :aria-label="view === 'days' ? 'Sonraki ay' : 'Sonraki yıl'"
            :disabled="view === 'days' && !canNext"
            :class="view === 'days' && !canNext && 'opacity-30'"
            @click="view === 'days' ? shiftMonth(1) : shiftMonth(12)"
          >
            <AppIcon name="chevron" :size="18" />
          </button>
        </div>
        <div class="gold-rule my-2" />

        <!-- Gün ızgarası -->
        <div v-if="view === 'days'" ref="grid" role="grid" :aria-label="`${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`" @keydown="onGridKey">
          <div role="row" class="grid grid-cols-7 pb-1">
            <span
              v-for="(w, i) in WEEKDAYS_SHORT"
              :key="w"
              role="columnheader"
              class="py-1 text-center text-[0.7rem] font-bold tracking-wide uppercase"
              :class="i >= 5 ? 'text-gold' : 'text-muted'"
            >
              {{ w }}
            </span>
          </div>
          <div v-for="(week, wi) in weeks" :key="wi" role="row" class="grid grid-cols-7 gap-y-0.5">
            <span v-for="d in week" :key="toIsoDate(d)" role="gridcell" class="flex justify-center">
              <button
                type="button"
                class="flex size-10 items-center justify-center rounded-full text-[0.95rem] tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-rose-strong focus-visible:ring-offset-1 focus-visible:ring-offset-surface"
                :class="dayClass(d)"
                :data-iso="toIsoDate(d)"
                :tabindex="toIsoDate(d) === cursorIso ? 0 : -1"
                :aria-selected="model === toIsoDate(d)"
                :aria-disabled="!enabled(toIsoDate(d))"
                :aria-current="toIsoDate(d) === today ? 'date' : undefined"
                :aria-label="formatDateLong(toIsoDate(d))"
                @click="pick(d)"
                @focus="cursor = d"
              >
                {{ d.getDate() }}
              </button>
            </span>
          </div>
        </div>

        <!-- Ay seçimi -->
        <div v-else class="grid grid-cols-3 gap-2 py-1">
          <button
            v-for="(m, i) in MONTHS_SHORT"
            :key="m"
            type="button"
            class="min-h-12 rounded-2xl text-sm font-semibold transition-colors"
            :class="[
              i === cursor.getMonth() ? 'bg-rose-strong text-white dark:text-[#2a1b1f]' : 'hover:bg-rose-soft hover:text-rose-strong',
              !monthEnabled(i) && 'pointer-events-none opacity-30',
            ]"
            :disabled="!monthEnabled(i)"
            @click="pickMonth(i)"
          >
            {{ m }}
          </button>
        </div>

        <div class="mt-2 flex items-center gap-2 border-t border-line pt-2">
          <button v-if="model" type="button" class="btn-ghost min-h-9 px-3 text-sm" @click="clear">Temizle</button>
          <span class="flex-1" />
          <button type="button" class="btn-soft min-h-9 px-4 text-sm" @click="closeAndReturn">Kapat</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.dp-panel {
  animation: dp-in 0.16s cubic-bezier(0.2, 0.8, 0.2, 1);
}
@keyframes dp-in {
  from {
    opacity: 0;
    transform: scale(0.97) translateY(-4px);
  }
}
</style>
