<script setup lang="ts">
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip, type ChartOptions } from 'chart.js'
import type { CategoryStats } from '@/lib/budget'
import { compactMoney, money } from '@/lib/format'
import { useUi } from '@/stores/ui'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend)

const props = defineProps<{ stats: CategoryStats[]; currency?: string }>()
const ui = useUi()

const rows = computed(() => props.stats.filter((s) => s.spent + s.planned > 0).sort((a, b) => b.spent + b.planned - (a.spent + a.planned)))

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const colors = computed(() => {
  void ui.dark // tema değişince yeniden hesapla
  return {
    spent: cssVar('--c-chart-1'),
    planned: cssVar('--c-chart-2'),
    surface: cssVar('--c-surface'),
    ink: cssVar('--c-ink'),
    muted: cssVar('--c-muted'),
    line: cssVar('--c-line'),
  }
})

const data = computed(() => ({
  labels: rows.value.map((r) => `${r.category.icon} ${r.category.name}`),
  datasets: [
    {
      label: 'Harcanan',
      data: rows.value.map((r) => r.spent),
      backgroundColor: colors.value.spent,
      borderColor: colors.value.surface,
      borderWidth: { right: 2 },
      borderSkipped: false as const,
      borderRadius: 4,
      barThickness: 18,
    },
    {
      label: 'Planlanan',
      data: rows.value.map((r) => r.planned),
      backgroundColor: colors.value.planned,
      borderColor: colors.value.surface,
      borderWidth: { left: 2 },
      borderSkipped: false as const,
      borderRadius: 4,
      barThickness: 18,
    },
  ],
}))

const options = computed<ChartOptions<'bar'>>(() => ({
  indexAxis: 'y',
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 400 },
  interaction: { mode: 'index', axis: 'y', intersect: false },
  scales: {
    x: {
      stacked: true,
      grid: { color: colors.value.line },
      border: { display: false },
      ticks: { color: colors.value.muted, callback: (v) => compactMoney(Number(v), props.currency), maxTicksLimit: 5 },
    },
    y: {
      stacked: true,
      grid: { display: false },
      border: { display: false },
      ticks: { color: colors.value.ink, font: { weight: 600 } },
    },
  },
  plugins: {
    legend: { position: 'top', align: 'start', labels: { color: colors.value.ink, usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, padding: 16 } },
    tooltip: {
      callbacks: {
        label: (ctx) => ` ${ctx.dataset.label}: ${money(Number(ctx.raw), props.currency)}`,
        footer: (items) => {
          const r = rows.value[items[0]?.dataIndex ?? 0]
          if (!r) return ''
          const lines = [`Toplam: ${money(r.spent + r.planned, props.currency)}`]
          if (r.limit) lines.push(`Limit: ${money(r.limit, props.currency)}${r.overLimit ? ' — aşıldı' : ''}`)
          return lines
        },
      },
    },
  },
}))

const height = computed(() => Math.max(160, rows.value.length * 38 + 70))
</script>

<template>
  <div v-if="rows.length" :style="{ height: `${height}px` }" role="img" aria-label="Kategorilere göre harcanan ve planlanan tutarlar. Ayrıntılar aşağıdaki tabloda.">
    <Bar :data="data" :options="options" />
  </div>
  <p v-else class="rounded-2xl bg-surface-2 px-4 py-6 text-center text-sm text-muted">Fiyat girilmiş ürün olunca grafik burada görünecek.</p>
</template>
