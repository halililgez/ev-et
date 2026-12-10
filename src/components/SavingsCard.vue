<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { useWorkspace } from '@/stores/workspace'
import { daysUntil, money } from '@/lib/format'
import { savingsPlan } from '@/lib/budget'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
const ws = useWorkspace()

const cur = computed(() => ws.workspace?.currency)
const plan = computed(() => savingsPlan(ws.items, ws.offers, ws.workspace?.total_budget ?? 0, daysUntil(ws.workspace?.wedding_date)))
/** "7 ay", iki aydan kısaysa "5 hafta" */
const span = computed(() => {
  const p = plan.value
  if (!p) return ''
  if (p.days < 60) return `${Math.max(1, Math.round(p.days / 7))} hafta`
  return `${Math.round(p.months)} ay`
})
const tight = computed(() => {
  const p = plan.value
  return !!p && p.budgetPerMonth != null && p.perMonth > p.budgetPerMonth
})
</script>

<template>
  <section v-if="plan && plan.toSpend > 0" class="card relative overflow-hidden p-5">
    <div class="pointer-events-none absolute -top-12 -right-10 size-36 rounded-full bg-gold-soft" aria-hidden="true" />
    <div class="relative">
      <p class="flex items-center gap-1.5 text-sm font-bold text-muted"><AppIcon name="wallet" :size="16" /> Birikim planı</p>
      <p class="mt-2 font-serif text-3xl font-semibold tabular-nums">
        {{ money(plan.perMonth, cur) }} <span class="text-lg text-muted">/ ay</span>
      </p>
      <p class="mt-1 text-sm text-muted">
        Düğüne <b class="text-ink">{{ span }}</b> var; kalan alışveriş <b class="text-ink tabular-nums">{{ money(plan.toSpend, cur) }}</b>.
        <template v-if="!compact"> Haftada yaklaşık {{ money(plan.perWeek, cur) }} ayırmanız yeterli.</template>
      </p>
      <p v-if="!compact && plan.budgetPerMonth != null" class="mt-3 flex items-start gap-2 rounded-2xl px-3.5 py-2.5 text-sm" :class="tight ? 'bg-danger/10 text-danger' : 'bg-sage/10 text-sage'">
        <AppIcon :name="tight ? 'alert' : 'check'" :size="16" class="mt-0.5 shrink-0" />
        <span v-if="tight">Bütçenizle ayda en fazla {{ money(plan.budgetPerMonth, cur) }} harcayabilirsiniz; plan bunun üzerinde.</span>
        <span v-else>Bütçenize uygun: ayda {{ money(plan.budgetPerMonth, cur) }} sınırının altındasınız.</span>
      </p>
      <p v-if="plan.unpriced" class="mt-2 text-xs text-muted">{{ plan.unpriced }} ürünün fiyatı girilmemiş; fiyatları ekledikçe hesap netleşir.</p>
    </div>
  </section>
</template>
