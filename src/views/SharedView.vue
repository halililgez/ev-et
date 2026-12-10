<script setup lang="ts">
import BrandName from '@/components/BrandName.vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { useSession } from '@/stores/session'
import { dateLong, daysUntil, money, percent } from '@/lib/format'
import { effectivePrice } from '@/lib/budget'
import type { SharedSnapshot } from '@/types'

const route = useRoute()
const session = useSession()
const data = ref<SharedSnapshot | null>(null)
const state = ref<'loading' | 'ok' | 'missing' | 'error'>('loading')

onMounted(async () => {
  try {
    await session.init()
    data.value = await session.r().getShared(String(route.params.token))
    state.value = data.value ? 'ok' : 'missing'
    if (data.value) document.title = `${data.value.workspace.name} · Ev’et`
  } catch {
    state.value = 'error'
  }
})

const cats = computed(() =>
  (data.value?.categories ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => {
      const items = (data.value?.items ?? []).filter((i) => i.category_id === c.id).sort((a, b) => a.sort_order - b.sort_order)
      return { c, items, done: items.filter((i) => i.status === 'bought' || i.status === 'gifted').length }
    })
    .filter((x) => x.items.length),
)
const total = computed(() => data.value?.items.length ?? 0)
const done = computed(() => cats.value.reduce((s, x) => s + x.done, 0))
const days = computed(() => daysUntil(data.value?.workspace.wedding_date))
const showPrices = computed(() => !!data.value?.workspace.share_show_prices)
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-3xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
    <header class="flex items-center gap-2.5">
      <BrandMark class="size-9" />
      <BrandName class="text-xl" />
      <span class="flex-1" />
      <span class="badge bg-surface-2 text-muted">Salt-okunur</span>
    </header>

    <div v-if="state === 'loading'" class="mt-20 flex justify-center" aria-label="Yükleniyor">
      <span class="size-8 animate-spin rounded-full border-3 border-rose-strong border-t-transparent" />
    </div>

    <div v-else-if="state !== 'ok'" class="mt-16 text-center">
      <div class="mx-auto flex size-20 items-center justify-center rounded-full bg-rose-soft text-4xl">🔒</div>
      <h1 class="page-title mt-4">{{ state === 'missing' ? 'Bu liste paylaşılmıyor' : 'Liste yüklenemedi' }}</h1>
      <p class="mt-2 text-muted">
        {{ state === 'missing' ? 'Bağlantı kapatılmış ya da yenilenmiş olabilir. Çiftten yeni bağlantı isteyin.' : 'Bağlantınızı kontrol edip sayfayı yenileyin.' }}
      </p>
      <RouterLink to="/hosgeldin" class="btn-outline mt-6">Ev’et nedir?</RouterLink>
    </div>

    <template v-else-if="data">
      <section class="mt-8 text-center">
        <p class="text-sm font-bold tracking-wide text-gold uppercase">Çeyiz listesi</p>
        <h1 class="page-title mt-2">{{ data.workspace.name }}</h1>
        <p v-if="data.workspace.wedding_date" class="mt-2 text-muted">
          {{ dateLong(data.workspace.wedding_date) }}
          <template v-if="days != null && days > 0"> · {{ days }} gün kaldı</template>
        </p>
        <div class="gold-rule mx-auto my-6 max-w-xs" />
        <div class="mx-auto max-w-sm">
          <p class="text-sm text-muted">{{ done }} / {{ total }} ürün tamamlandı · %{{ percent(done, total) }}</p>
          <ProgressBar class="mt-2" :value="done" :max="total" color="var(--c-sage)" label="Tamamlanma" />
        </div>
      </section>

      <section v-for="x in cats" :key="x.c.id" class="card mt-5 overflow-hidden">
        <header class="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <span class="text-2xl" aria-hidden="true">{{ x.c.icon }}</span>
          <h2 class="flex-1 text-lg font-semibold">{{ x.c.name }}</h2>
          <span class="text-sm text-muted">{{ x.done }}/{{ x.items.length }}</span>
        </header>
        <ul class="divide-y divide-line">
          <li v-for="i in x.items" :key="i.id" class="flex items-center gap-3 px-5 py-3">
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold" :class="(i.status === 'bought' || i.status === 'gifted') && 'text-muted line-through decoration-1'">{{ i.name }}</span>
              <span v-if="i.quantity > 1 || (showPrices && effectivePrice(i))" class="text-sm text-muted">
                <template v-if="i.quantity > 1">{{ i.quantity }} adet</template>
                <template v-if="i.quantity > 1 && showPrices && effectivePrice(i)"> · </template>
                <template v-if="showPrices && effectivePrice(i)">{{ money(effectivePrice(i), data.workspace.currency) }}</template>
              </span>
            </span>
            <StatusBadge :status="i.status" />
          </li>
        </ul>
      </section>

      <p class="mt-10 text-center text-sm text-muted">
        Bu liste <RouterLink to="/hosgeldin" class="font-bold text-rose-strong">Ev’et</RouterLink> ile hazırlandı 💐
      </p>
    </template>
  </div>
</template>
