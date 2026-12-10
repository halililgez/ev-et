<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import EmptyState from '@/components/EmptyState.vue'
import ItemCard from '@/components/ItemCard.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { applyFilter, emptyFilter } from '@/lib/filter'
import { money } from '@/lib/format'

const ws = useWorkspace()
const ui = useUi()
const q = ref('')
const reordering = ref(false)

const results = computed(() => (q.value.trim() ? applyFilter(ws.items, { ...emptyFilter(), q: q.value, sort: 'name' }, ws.offers) : []))
const cur = computed(() => ws.workspace?.currency)

function move(idx: number, dir: -1 | 1) {
  const ids = ws.sortedCategories.map((c) => c.id)
  const j = idx + dir
  if (j < 0 || j >= ids.length) return
  ;[ids[idx], ids[j]] = [ids[j], ids[idx]]
  ws.reorderCategories(ids)
}
</script>

<template>
  <div class="page">
    <header class="flex items-center gap-2">
      <h1 class="page-title flex-1">Çeyiz listesi</h1>
      <RouterLink v-if="ws.items.length" to="/alisveris" class="btn-ghost text-sm" aria-label="Alışveriş listesi"><AppIcon name="store" :size="18" /> <span class="hidden sm:inline">Alışveriş</span></RouterLink>
      <RouterLink v-if="ws.items.length" to="/urunler" class="btn-ghost text-sm" aria-label="Tüm ürünler"><AppIcon name="list" :size="18" /> <span class="hidden sm:inline">Tüm ürünler</span></RouterLink>
      <button v-if="ws.categories.length > 1" class="btn-ghost text-sm" :aria-pressed="reordering" @click="reordering = !reordering">
        {{ reordering ? 'Bitti' : 'Sırala' }}
      </button>
      <button class="btn-soft" @click="ui.openCategoryEditor()"><AppIcon name="plus" :size="18" /> <span class="hidden sm:inline">Kategori</span></button>
    </header>

    <div class="relative mt-4">
      <AppIcon name="search" :size="18" class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
      <input v-model="q" type="search" class="input pl-11" placeholder="Tüm listede ara…" aria-label="Tüm listede ara" />
    </div>

    <!-- Arama sonuçları -->
    <section v-if="q.trim()" class="mt-5">
      <p class="mb-3 text-sm font-semibold text-muted">{{ results.length }} sonuç</p>
      <div v-if="results.length" class="space-y-2">
        <ItemCard v-for="it in results" :key="it.id" :item="it" show-category />
      </div>
      <EmptyState v-else emoji="🔎" title="Bulunamadı" :text="`“${q}” ile eşleşen ürün yok.`">
        <button class="btn-primary" @click="ui.openItemEditor()"><AppIcon name="plus" :size="18" /> Yeni ürün ekle</button>
      </EmptyState>
    </section>

    <template v-else>
      <EmptyState v-if="!ws.categories.length" class="mt-8" emoji="🗂️" title="Henüz kategori yok" text="Mutfak, Yatak Odası gibi kategoriler oluşturun ya da hazır şablonu ekleyin.">
        <button class="btn-primary" @click="ui.openCategoryEditor()">Kategori oluştur</button>
        <RouterLink to="/ayarlar#sablon" class="btn-outline">Hazır şablon</RouterLink>
      </EmptyState>

      <ul v-else class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="(st, idx) in ws.perCategory" :key="st.category.id" class="relative">
          <RouterLink :to="`/liste/${st.category.id}`" class="card flex h-full flex-col p-4 transition-shadow hover:shadow-[var(--shadow-lift)]">
            <div class="flex items-center gap-3">
              <span class="flex size-12 shrink-0 items-center justify-center rounded-2xl text-2xl" :style="{ background: `${st.category.color}55` }" aria-hidden="true">
                {{ st.category.icon }}
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate font-bold">{{ st.category.name }}</p>
                <p class="text-sm text-muted">{{ st.doneCount }}/{{ st.itemCount }} tamam</p>
              </div>
              <span v-if="st.overLimit" class="badge bg-danger/12 text-danger" title="Bütçe limiti aşıldı"><AppIcon name="alert" :size="12" /> Limit</span>
            </div>
            <ProgressBar class="mt-4" :value="st.doneCount" :max="st.itemCount" :color="st.category.color" :label="`${st.category.name} ilerlemesi`" />
            <p class="mt-2.5 flex justify-between text-sm">
              <span class="text-muted">Harcanan</span>
              <span class="font-semibold">
                {{ money(st.spent, cur) }}
                <span v-if="st.limit" class="font-normal text-muted">/ {{ money(st.limit, cur) }}</span>
              </span>
            </p>
          </RouterLink>
          <div v-if="reordering" class="absolute inset-y-0 right-2 flex flex-col justify-center gap-1">
            <button class="icon-btn size-9 bg-surface shadow" :disabled="idx === 0" :aria-label="`${st.category.name} yukarı taşı`" @click="move(idx, -1)">
              <AppIcon name="down" :size="18" class="rotate-180" />
            </button>
            <button class="icon-btn size-9 bg-surface shadow" :disabled="idx === ws.perCategory.length - 1" :aria-label="`${st.category.name} aşağı taşı`" @click="move(idx, 1)">
              <AppIcon name="down" :size="18" />
            </button>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>
