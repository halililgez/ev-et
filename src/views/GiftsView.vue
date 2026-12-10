<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { dateLong } from '@/lib/format'

const ws = useWorkspace()
const ui = useUi()

const listed = computed(() => ws.items.filter((i) => i.gift_listed))
/** Ürünü silinmiş seçimler gösterilmez */
const claimed = computed(() =>
  ws.giftClaims
    .map((g) => ({ g, item: ws.itemById(g.item_id) }))
    .filter((x): x is { g: typeof x.g; item: NonNullable<typeof x.item> } => !!x.item)
    .sort((a, b) => b.g.created_at.localeCompare(a.g.created_at)),
)
const open = computed(() => listed.value.filter((i) => !ws.claimFor(i.id)))
/** Listeden sonradan çıkarılmış ama seçilmiş ürünler de seçilenlerde kalır; toplam ikisinin birleşimidir */
const total = computed(() => claimed.value.length + open.value.length)

async function release(itemId: string, name: string) {
  const ok = await ui.confirm({
    title: `“${name}” seçimi kaldırılsın mı?`,
    message: 'Bu seçim kaldırılacak ve ürün yeniden seçilebilir olacak.',
    confirmLabel: 'Seçimi kaldır',
    danger: true,
  })
  if (ok) await ws.releaseGift(itemId)
}
</script>

<template>
  <div class="page">
    <RouterLink to="/ayarlar#hediye" class="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink">
      <AppIcon name="back" :size="18" /> Ayarlar
    </RouterLink>
    <header class="mt-2">
      <h1 class="page-title">Hediyeler</h1>
      <p class="mt-1 text-muted">
        <b class="text-ink">{{ claimed.length }}</b> / {{ total }} hediye seçildi · Kimin seçtiğini yalnızca siz görürsünüz.
      </p>
    </header>

    <RouterLink
      v-if="!ws.workspace?.gift_enabled"
      to="/ayarlar#hediye"
      class="card mt-4 flex items-center gap-3 border-gold/40 bg-gold/10 p-4 text-sm"
    >
      <AppIcon name="alert" :size="18" class="shrink-0" />
      <span class="flex-1">Hediye linki kapalı — misafirler listeyi göremez.</span>
      <span class="font-bold text-rose-strong">Ayarlar'dan açın →</span>
    </RouterLink>

    <EmptyState
      v-if="!total"
      class="mt-8"
      emoji="🎁"
      title="Hediye listesi boş"
      text="Bir ürünü düzenleyip ‘Hediye listesinde göster’i açın; misafirleriniz linkten seçebilsin."
    />

    <template v-else>
      <section class="mt-6">
        <h2 class="text-lg font-semibold">Seçilenler ({{ claimed.length }})</h2>
        <p v-if="!claimed.length" class="mt-2 text-sm text-muted">Henüz kimse hediye seçmedi.</p>
        <ul v-else class="mt-3 space-y-3">
          <li v-for="{ g, item } in claimed" :key="g.id" class="card p-4">
            <div class="flex items-start gap-3">
              <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-soft text-rose-strong"><AppIcon name="gift" :size="20" /></span>
              <div class="min-w-0 flex-1">
                <RouterLink :to="`/urun/${item.id}`" class="block truncate font-semibold hover:text-rose-strong">{{ item.name }}</RouterLink>
                <p class="text-sm text-muted"><b class="text-ink">{{ g.guest_name }}</b> · {{ dateLong(g.created_at) }}</p>
              </div>
              <button class="btn-ghost shrink-0 px-3 py-1.5 text-sm" @click="release(item.id, item.name)">Seçimi kaldır</button>
            </div>
            <p v-if="g.note" class="mt-3 rounded-2xl bg-surface-2 px-4 py-3 text-sm whitespace-pre-line">“{{ g.note }}”</p>
          </li>
        </ul>
      </section>

      <section class="mt-8">
        <h2 class="text-lg font-semibold">Henüz seçilmeyenler ({{ open.length }})</h2>
        <p v-if="!open.length" class="mt-2 text-sm text-muted">Tüm hediyeler seçildi 🎉</p>
        <ul v-else class="card mt-3 divide-y divide-line overflow-hidden">
          <li v-for="i in open" :key="i.id">
            <RouterLink :to="`/urun/${i.id}`" class="flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
              <span class="text-xl" aria-hidden="true">{{ ws.categoryById(i.category_id)?.icon }}</span>
              <span class="min-w-0 flex-1 truncate font-semibold">{{ i.name }}</span>
              <AppIcon name="chevron" :size="18" class="text-muted" />
            </RouterLink>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
