<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import { groupByStore } from '@/lib/shopping'
import { money, safeUrl } from '@/lib/format'
import type { Item } from '@/types'

const ws = useWorkspace()
const toast = useToast()
const cur = computed(() => ws.workspace?.currency)

const onlyMust = ref(false)
/** Bu oturumda işaretlenenler: üstü çizili olarak yerinde kalır, liste zıplamaz */
const ticked = ref(new Set<string>())

const source = computed(() => (onlyMust.value ? ws.items.filter((i) => i.priority === 'must') : ws.items))
const groups = computed(() => groupByStore(source.value, ws.offers, ticked.value))
const openCount = computed(() => groups.value.reduce((n, g) => n + g.rows.filter((r) => !ticked.value.has(r.item.id)).length, 0))
const openTotal = computed(() => groups.value.reduce((s, g) => s + g.total, 0))
const collapsed = ref(new Set<string>())

function toggleGroup(key: string) {
  const s = new Set(collapsed.value)
  if (s.has(key)) s.delete(key)
  else s.add(key)
  collapsed.value = s
}

async function tick(item: Item) {
  const prev = item.status
  if (ticked.value.has(item.id)) {
    // İşareti kaldır: önceki duruma dön
    ticked.value = new Set([...ticked.value].filter((id) => id !== item.id))
    await ws.setStatus(item.id, 'todo')
    return
  }
  ticked.value = new Set(ticked.value).add(item.id)
  await ws.setStatus(item.id, 'bought')
  toast.push(`“${item.name}” alındı`, 'success', {
    label: 'Geri al',
    run: () => {
      ticked.value = new Set([...ticked.value].filter((id) => id !== item.id))
      void ws.setStatus(item.id, prev)
    },
  })
}

function linkOf(item: Item) {
  return safeUrl(item.url) || safeUrl(ws.offersFor(item.id).find((o) => o.is_chosen)?.url ?? '')
}
</script>

<template>
  <div class="page">
    <RouterLink to="/liste" class="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink">
      <AppIcon name="back" :size="18" /> Liste
    </RouterLink>
    <header class="mt-2">
      <h1 class="page-title">Alışveriş listesi</h1>
      <p class="mt-1 text-muted">
        Mağazaya göre gruplanmış alınacaklar · <b class="text-ink">{{ openCount }}</b> ürün<template v-if="openTotal">
          · <b class="text-ink tabular-nums">{{ money(openTotal, cur) }}</b></template
        >
      </p>
    </header>

    <div class="mt-4 flex flex-wrap items-center gap-2">
      <button class="chip" :aria-pressed="onlyMust" @click="onlyMust = !onlyMust"><AppIcon name="star" :size="14" /> Sadece şart olanlar</button>
      <RouterLink to="/yazdir" class="chip"><AppIcon name="printer" :size="14" /> Yazdır</RouterLink>
    </div>

    <EmptyState v-if="!groups.length" class="mt-8" emoji="🛍️" title="Alınacak ürün kalmadı" :text="onlyMust ? 'Şart olarak işaretlenmiş alınacak ürün yok.' : 'Tüm ürünler alınmış ya da hediye gelmiş. Tebrikler!'" />

    <div v-else class="mt-5 space-y-3">
      <section v-for="g in groups" :key="g.key" class="card overflow-hidden">
        <button
          type="button"
          class="flex w-full items-center gap-3 px-5 py-4 text-left"
          :aria-expanded="!collapsed.has(g.key)"
          :aria-controls="`grp-${g.key || 'diger'}`"
          @click="toggleGroup(g.key)"
        >
          <span class="flex size-10 shrink-0 items-center justify-center rounded-2xl" :class="g.store ? 'bg-gold-soft text-gold' : 'bg-surface-2 text-muted'">
            <AppIcon name="store" :size="20" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-serif text-lg font-semibold">{{ g.store || 'Mağaza belirtilmemiş' }}</span>
            <span class="block text-sm text-muted">
              {{ g.rows.filter((r) => !ticked.has(r.item.id)).length }} ürün<template v-if="g.total"> · {{ money(g.total, cur) }}</template>
            </span>
          </span>
          <AppIcon name="down" :size="18" class="text-muted transition-transform" :class="!collapsed.has(g.key) && 'rotate-180'" />
        </button>
        <ul v-show="!collapsed.has(g.key)" :id="`grp-${g.key || 'diger'}`" class="divide-y divide-line border-t border-line">
          <li v-for="r in g.rows" :key="r.item.id" class="flex items-center gap-3 px-5 py-2.5" :class="ticked.has(r.item.id) && 'opacity-55'">
            <input
              :id="`tick-${r.item.id}`"
              type="checkbox"
              class="checkbox size-6 rounded-lg"
              :checked="ticked.has(r.item.id)"
              @change="tick(r.item)"
            />
            <label :for="`tick-${r.item.id}`" class="min-w-0 flex-1 cursor-pointer py-1">
              <span class="block truncate font-semibold" :class="ticked.has(r.item.id) && 'line-through'">
                {{ r.item.name }}<span v-if="r.item.quantity > 1" class="font-normal text-muted"> ×{{ r.item.quantity }}</span>
              </span>
              <span class="block truncate text-xs text-muted">
                {{ ws.categoryById(r.item.category_id)?.icon }} {{ ws.categoryById(r.item.category_id)?.name }}
                <template v-if="r.item.priority === 'must'"> · <b class="text-rose-strong">Şart</b></template>
                <template v-if="r.fromOffer"> · teklif</template>
              </span>
            </label>
            <span v-if="r.price" class="shrink-0 text-sm font-semibold tabular-nums">{{ money(r.price, cur) }}</span>
            <a
              v-if="linkOf(r.item)"
              :href="linkOf(r.item)"
              target="_blank"
              rel="noopener noreferrer"
              class="icon-btn size-9 shrink-0"
              :aria-label="`${r.item.name} bağlantısını aç`"
            >
              <AppIcon name="external" :size="16" />
            </a>
            <RouterLink :to="`/urun/${r.item.id}`" class="icon-btn size-9 shrink-0" :aria-label="`${r.item.name} ayrıntıları`">
              <AppIcon name="chevron" :size="16" />
            </RouterLink>
          </li>
        </ul>
      </section>
      <p class="pt-2 text-center text-xs text-muted">İşaretlediğiniz ürünler “Alındı” olur. Gerçek fiyatı ürün sayfasından girebilirsiniz.</p>
    </div>
  </div>
</template>
