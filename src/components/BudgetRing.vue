<script setup lang="ts">
import { computed } from 'vue'
import { money, percent } from '@/lib/format'

const props = defineProps<{ spent: number; planned: number; total: number; currency?: string }>()

const R = 52
const C = 2 * Math.PI * R
const base = computed(() => Math.max(props.total, props.spent + props.planned, 1))
const spentLen = computed(() => (props.spent / base.value) * C)
const plannedLen = computed(() => (props.planned / base.value) * C)
const over = computed(() => props.total > 0 && props.spent + props.planned > props.total)
const pct = computed(() => percent(props.spent, props.total || props.spent + props.planned))
</script>

<template>
  <div class="relative aspect-square w-full max-w-[11rem]">
    <svg viewBox="0 0 120 120" class="size-full -rotate-90" role="img" :aria-label="`Bütçenin yüzde ${pct}'i harcandı`">
      <circle cx="60" cy="60" :r="R" fill="none" stroke="var(--c-surface-2)" stroke-width="12" />
      <circle
        v-if="spentLen + plannedLen > 0"
        cx="60"
        cy="60"
        :r="R"
        fill="none"
        :stroke="over ? 'var(--c-danger)' : 'var(--c-gold)'"
        stroke-opacity=".55"
        stroke-width="12"
        stroke-linecap="round"
        :stroke-dasharray="`${spentLen + plannedLen} ${C}`"
        class="transition-all duration-700"
      />
      <circle
        v-if="spentLen > 0"
        cx="60"
        cy="60"
        :r="R"
        fill="none"
        stroke="var(--c-rose-strong)"
        stroke-width="12"
        stroke-linecap="round"
        :stroke-dasharray="`${spentLen} ${C}`"
        class="transition-all duration-700"
      />
    </svg>
    <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
      <span class="font-serif text-3xl font-semibold">%{{ pct }}</span>
      <span class="text-xs font-semibold text-muted">harcandı</span>
      <span v-if="total" class="mt-0.5 text-[0.7rem] text-muted">{{ money(total, currency) }} bütçe</span>
    </div>
  </div>
</template>
