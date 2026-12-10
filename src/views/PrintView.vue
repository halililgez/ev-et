<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import { useWorkspace } from '@/stores/workspace'
import { dateLong, money } from '@/lib/format'
import { PRIORITY, STATUS } from '@/lib/labels'

const ws = useWorkspace()
const router = useRouter()
const showPrices = ref(true)
const onlyOpen = ref(false)
const cur = computed(() => ws.workspace?.currency)

const groups = computed(() =>
  ws.perCategory
    .map((st) => ({
      st,
      items: ws
        .itemsIn(st.category.id)
        .filter((i) => !onlyOpen.value || i.status === 'todo' || i.status === 'researching')
        .sort((a, b) => a.sort_order - b.sort_order),
    }))
    .filter((g) => g.items.length),
)

function print() {
  window.print()
}

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/ayarlar')
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-6 print:max-w-none print:p-0">
    <div class="mb-6 flex flex-wrap items-center gap-2 print:hidden">
      <button class="btn-ghost" @click="back"><AppIcon name="back" :size="18" /> Geri</button>
      <span class="flex-1" />
      <label class="chip cursor-pointer"><input v-model="showPrices" type="checkbox" class="checkbox size-4" /> Fiyatlar</label>
      <label class="chip cursor-pointer"><input v-model="onlyOpen" type="checkbox" class="checkbox size-4" /> Sadece alınacaklar</label>
      <button class="btn-primary" @click="print"><AppIcon name="printer" :size="18" /> Yazdır / PDF</button>
    </div>

    <header class="text-center">
      <p class="text-xs font-bold tracking-[0.2em] text-gold uppercase">Çeyiz listesi</p>
      <h1 class="mt-1 text-3xl font-semibold">{{ ws.workspace?.name }}</h1>
      <p v-if="ws.workspace?.wedding_date" class="mt-1 text-sm text-muted">{{ dateLong(ws.workspace.wedding_date) }}</p>
      <div class="gold-rule mx-auto my-5 max-w-xs" />
      <p v-if="showPrices" class="text-sm">
        Harcanan <strong>{{ money(ws.summary.spent, cur) }}</strong> · Planlanan <strong>{{ money(ws.summary.planned, cur) }}</strong>
        <template v-if="ws.summary.total"> · Bütçe <strong>{{ money(ws.summary.total, cur) }}</strong></template>
      </p>
    </header>

    <section v-for="g in groups" :key="g.st.category.id" class="mt-6 break-inside-avoid-page">
      <h2 class="flex items-baseline gap-2 border-b-2 border-gold/50 pb-1 text-lg font-semibold">
        <span aria-hidden="true">{{ g.st.category.icon }}</span> {{ g.st.category.name }}
        <span class="ml-auto font-sans text-sm font-normal text-muted">{{ g.st.doneCount }}/{{ g.st.itemCount }}</span>
      </h2>
      <table class="mt-1 w-full text-sm">
        <tbody>
          <tr v-for="i in g.items" :key="i.id" class="border-b border-line break-inside-avoid">
            <td class="w-7 py-1.5 align-top text-base" aria-hidden="true">{{ i.status === 'bought' || i.status === 'gifted' ? '☑' : '☐' }}</td>
            <td class="py-1.5">
              <span class="font-semibold">{{ i.name }}</span>
              <span v-if="i.quantity > 1" class="text-muted"> × {{ i.quantity }}</span>
              <span v-if="i.priority === 'must'" class="text-rose-strong"> · {{ PRIORITY.must.label }}</span>
              <span v-if="i.store" class="block text-xs text-muted">{{ i.store }}</span>
            </td>
            <td class="py-1.5 text-right text-xs whitespace-nowrap text-muted">{{ STATUS[i.status].label }}</td>
            <td v-if="showPrices" class="w-28 py-1.5 text-right whitespace-nowrap tabular-nums">{{ ws.priceOf(i) ? money(ws.priceOf(i), cur) : '' }}</td>
          </tr>
        </tbody>
      </table>
    </section>
    <p v-if="!groups.length" class="mt-10 text-center text-muted">Yazdırılacak ürün yok.</p>
    <p class="mt-10 text-center text-xs text-muted">Ev’et ile hazırlandı · {{ dateLong(new Date().toISOString()) }}</p>
  </div>
</template>

<style>
@media print {
  @page {
    margin: 14mm;
  }
  html,
  body {
    background: #fff !important;
    color: #222 !important;
  }
}
</style>
