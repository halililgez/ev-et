<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import CategorySpendChart from '@/components/CategorySpendChart.vue'
import SavingsCard from '@/components/SavingsCard.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { useToast } from '@/stores/toast'
import { money, percent } from '@/lib/format'
import { SIDE, SIDE_ORDER } from '@/lib/labels'

const ws = useWorkspace()
const ui = useUi()
const toast = useToast()

const cur = computed(() => ws.workspace?.currency)
const s = computed(() => ws.summary)
const editingTotal = ref(false)
const totalDraft = ref<number | null>(null)

function startEdit() {
  totalDraft.value = ws.workspace?.total_budget || null
  editingTotal.value = true
}
async function saveTotal() {
  await ws.updateWorkspace({ total_budget: Math.max(0, totalDraft.value ?? 0) })
  editingTotal.value = false
  toast.success('Bütçe güncellendi')
}

async function saveLimit(categoryId: string, value: number | null) {
  await ws.updateCategory(categoryId, { budget_limit: value && value > 0 ? value : null })
}

const sideTotal = computed(() => SIDE_ORDER.reduce((sum, k) => sum + ws.sideSplit[k], 0))
const sideColors: Record<string, string> = { shared: 'var(--c-gold)', bride: 'var(--c-rose-strong)', groom: 'var(--c-lavender)' }
const limitSum = computed(() => ws.categories.reduce((sum, c) => sum + (c.budget_limit ?? 0), 0))
const savings = computed(() =>
  ws.items.reduce((sum, i) => (i.planned_price != null && i.actual_price != null ? sum + (i.planned_price - i.actual_price) * i.quantity : sum), 0),
)
</script>

<template>
  <div class="page">
    <h1 class="page-title">Bütçe</h1>

    <!-- Toplam bütçe -->
    <section class="card mt-5 p-5">
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex-1">
          <p class="text-sm font-bold text-muted">Toplam çeyiz bütçesi</p>
          <p v-if="!editingTotal" class="font-serif text-4xl font-semibold">{{ s.total ? money(s.total, cur) : 'Belirlenmedi' }}</p>
        </div>
        <button v-if="!editingTotal" class="btn-soft" @click="startEdit"><AppIcon name="edit" :size="18" /> {{ s.total ? 'Değiştir' : 'Belirle' }}</button>
      </div>
      <form novalidate v-if="editingTotal" class="mt-3 flex gap-2" @submit.prevent="saveTotal">
        <MoneyInput v-model="totalDraft" class="flex-1" aria-label="Toplam bütçe" placeholder="ör. 250.000" />
        <button type="button" class="btn-ghost" @click="editingTotal = false">Vazgeç</button>
        <button class="btn-primary">Kaydet</button>
      </form>
      <template v-if="s.total">
        <div class="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-surface-2" role="img" :aria-label="`Harcanan yüzde ${percent(s.spent, s.total)}, planlanan yüzde ${percent(s.planned, s.total)}`">
          <div class="h-full" :style="{ width: `${Math.min(100, percent(s.spent, s.total))}%`, background: 'var(--c-chart-1)' }" />
          <div class="h-full border-l-2 border-surface" :style="{ width: `${Math.max(0, Math.min(100 - percent(s.spent, s.total), percent(s.planned, s.total)))}%`, background: 'var(--c-chart-2)' }" />
        </div>
        <p v-if="s.overBudget" class="mt-3 flex items-center gap-2 text-sm font-semibold text-danger" role="alert">
          <AppIcon name="alert" :size="18" /> Planlanan harcamalar bütçeyi {{ money(-s.remaining, cur) }} aşıyor.
        </p>
      </template>
    </section>

    <!-- Rakamlar -->
    <section class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="card p-4">
        <p class="flex items-center gap-1.5 text-sm text-muted"><span class="size-2.5 rounded-sm" style="background: var(--c-chart-1)" />Harcanan</p>
        <p class="mt-1 font-serif text-2xl font-semibold">{{ money(s.spent, cur) }}</p>
      </div>
      <div class="card p-4">
        <p class="flex items-center gap-1.5 text-sm text-muted"><span class="size-2.5 rounded-sm" style="background: var(--c-chart-2)" />Planlanan</p>
        <p class="mt-1 font-serif text-2xl font-semibold">{{ money(s.planned, cur) }}</p>
      </div>
      <div class="card p-4">
        <p class="text-sm text-muted">Kalan</p>
        <p class="mt-1 font-serif text-2xl font-semibold" :class="s.remaining < 0 && 'text-danger'">{{ s.total ? money(s.remaining, cur) : '—' }}</p>
      </div>
      <div class="card p-4">
        <p class="flex items-center gap-1.5 text-sm text-muted"><AppIcon name="gift" :size="14" />Hediye değeri</p>
        <p class="mt-1 font-serif text-2xl font-semibold">{{ money(s.gifted, cur) }}</p>
      </div>
    </section>
    <p v-if="savings > 0" class="mt-3 rounded-2xl bg-sage/10 px-4 py-3 text-sm font-semibold text-sage">
      🎉 Planladığınızdan {{ money(savings, cur) }} daha ucuza aldınız.
    </p>

    <SavingsCard class="mt-3" />

    <!-- Grafik -->
    <section class="card mt-6 p-5">
      <h2 class="text-lg font-semibold">Kategorilere göre harcama</h2>
      <CategorySpendChart class="mt-3" :stats="ws.perCategory" :currency="cur" />
    </section>

    <!-- Tablo + limitler -->
    <section class="card mt-3 overflow-hidden">
      <div class="flex items-center justify-between p-5 pb-3">
        <h2 class="text-lg font-semibold">Kategori limitleri</h2>
        <p v-if="limitSum" class="text-sm text-muted" :class="{ 'text-danger font-semibold': s.total > 0 && limitSum > s.total }">
          Limitler toplamı {{ money(limitSum, cur) }}
        </p>
      </div>
      <!-- Mobil: kart listesi -->
      <ul class="divide-y divide-line border-t border-line sm:hidden">
        <li v-for="st in ws.perCategory" :key="st.category.id" class="px-5 py-3.5">
          <div class="flex items-center gap-3">
            <RouterLink :to="`/liste/${st.category.id}`" class="min-w-0 flex-1 font-semibold">
              <span class="block truncate">{{ st.category.icon }} {{ st.category.name }}</span>
              <span class="block text-xs font-normal text-muted tabular-nums">
                Harcanan {{ money(st.spent, cur) }} · Planlanan {{ money(st.planned, cur) }}
              </span>
            </RouterLink>
            <MoneyInput
              class="w-32 shrink-0"
              :model-value="st.limit"
              placeholder="Limit"
              :aria-label="`${st.category.name} limiti`"
              @commit="(v: number | null) => saveLimit(st.category.id, v)"
            />
          </div>
          <ProgressBar v-if="st.limit" class="mt-2" :value="st.spent + st.planned" :max="st.limit" :danger="st.overLimit" :color="st.category.color" :label="`${st.category.name} limit kullanımı`" />
        </li>
      </ul>
      <div class="hidden overflow-x-auto sm:block">
        <table class="w-full min-w-[34rem] text-sm">
          <thead class="border-y border-line bg-surface-2 text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th scope="col" class="px-5 py-2.5 font-bold">Kategori</th>
              <th scope="col" class="px-3 py-2.5 text-right font-bold">Harcanan</th>
              <th scope="col" class="px-3 py-2.5 text-right font-bold">Planlanan</th>
              <th scope="col" class="w-40 px-5 py-2.5 font-bold">Limit</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="st in ws.perCategory" :key="st.category.id" class="border-b border-line last:border-0">
              <th scope="row" class="px-5 py-3 text-left font-semibold">
                <RouterLink :to="`/liste/${st.category.id}`" class="hover:text-rose-strong">{{ st.category.icon }} {{ st.category.name }}</RouterLink>
                <ProgressBar v-if="st.limit" class="mt-1.5" :value="st.spent + st.planned" :max="st.limit" :danger="st.overLimit" :color="st.category.color" :label="`${st.category.name} limit kullanımı`" />
              </th>
              <td class="px-3 py-3 text-right tabular-nums">{{ money(st.spent, cur) }}</td>
              <td class="px-3 py-3 text-right tabular-nums">{{ money(st.planned, cur) }}</td>
              <td class="px-5 py-2">
                <MoneyInput :model-value="st.limit" placeholder="Yok" :aria-label="`${st.category.name} limiti`" @commit="(v: number | null) => saveLimit(st.category.id, v)" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="!ws.categories.length" class="p-5 text-sm text-muted">
        Kategori yok. <button class="font-bold text-rose-strong" @click="ui.openCategoryEditor()">Kategori oluşturun</button>
      </p>
    </section>

    <!-- Taraf dağılımı -->
    <section class="card mt-3 p-5">
      <h2 class="text-lg font-semibold">Kim ne kadar alıyor?</h2>
      <p class="text-sm text-muted">Harcanan + planlanan, hediyeler hariç</p>
      <template v-if="sideTotal">
        <div class="mt-4 flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Taraflara göre dağılım">
          <div v-for="k in SIDE_ORDER" :key="k" class="h-full first:rounded-l-full last:rounded-r-full" :style="{ width: `${percent(ws.sideSplit[k], sideTotal)}%`, background: sideColors[k] }" />
        </div>
        <ul class="mt-4 grid gap-2 sm:grid-cols-3">
          <li v-for="k in SIDE_ORDER" :key="k" class="flex items-center gap-2 text-sm">
            <span class="size-3 rounded-sm" :style="{ background: sideColors[k] }" />
            <span class="flex-1 text-muted">{{ SIDE[k].label }}</span>
            <span class="font-semibold tabular-nums">{{ money(ws.sideSplit[k], cur) }}</span>
            <span class="w-10 text-right text-muted tabular-nums">%{{ percent(ws.sideSplit[k], sideTotal) }}</span>
          </li>
        </ul>
      </template>
      <p v-else class="mt-3 text-sm text-muted">Fiyatlı ürün eklendiğinde dağılım burada görünür.</p>
    </section>
  </div>
</template>
