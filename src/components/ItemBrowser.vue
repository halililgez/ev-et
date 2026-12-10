<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import ItemCard from './ItemCard.vue'
import EmptyState from './EmptyState.vue'
import SelectMenu from './SelectMenu.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { activeFilterCount, applyFilter, emptyFilter, SORT_LABELS, type ItemFilter, type SortKey } from '@/lib/filter'
import { PRIORITY, PRIORITY_ORDER, SIDE, SIDE_ORDER, STATUS, STATUS_ORDER } from '@/lib/labels'
import type { Item } from '@/types'

const props = withDefaults(
  defineProps<{
    /** Filtrelenecek ürünler */
    source: Item[]
    /** Yeni ürün eklenirken seçili gelecek kategori */
    categoryId?: string
    showCategory?: boolean
    searchPlaceholder?: string
    initial?: Partial<ItemFilter>
  }>(),
  { showCategory: false, searchPlaceholder: 'Ara…' },
)

const ws = useWorkspace()
const ui = useUi()

const LAYOUT_KEY = 'cheasy:layout'
const layout = ref<'row' | 'tile'>((localStorage.getItem(LAYOUT_KEY) as 'row' | 'tile') || 'row')
watch(layout, (v) => localStorage.setItem(LAYOUT_KEY, v))

const filter = ref<ItemFilter>({ ...emptyFilter(), ...props.initial })
const showFilters = ref(activeFilterCount(filter.value) > 0)
const items = computed(() => applyFilter(props.source, filter.value, ws.offers))
const sortOptions = (Object.keys(SORT_LABELS) as SortKey[]).map((value) => ({ value, label: SORT_LABELS[value] }))
const total = computed(() => props.source.length)
const activeCount = computed(() => activeFilterCount(filter.value))
const countBy = computed(() => {
  const out: Record<string, number> = {}
  for (const i of props.source) out[i.status] = (out[i.status] ?? 0) + 1
  return out
})

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}
function clearFilters() {
  filter.value = { ...emptyFilter(), sort: filter.value.sort }
}
</script>

<template>
  <div>
    <!-- Araç çubuğu -->
    <div class="flex items-center gap-2">
      <div class="relative flex-1">
        <AppIcon name="search" :size="18" class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
        <input v-model="filter.q" type="search" class="input pl-11" :placeholder="searchPlaceholder" :aria-label="searchPlaceholder" />
      </div>
      <button class="icon-btn relative border border-line bg-surface" :aria-expanded="showFilters" aria-controls="filters" aria-label="Filtreler" @click="showFilters = !showFilters">
        <AppIcon name="filter" :size="20" />
        <span v-if="activeCount" class="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-rose-strong text-[0.65rem] font-bold text-white">{{ activeCount }}</span>
      </button>
      <button class="icon-btn border border-line bg-surface" :aria-label="layout === 'row' ? 'Izgara görünümü' : 'Liste görünümü'" @click="layout = layout === 'row' ? 'tile' : 'row'">
        <AppIcon :name="layout === 'row' ? 'grid' : 'list'" :size="20" />
      </button>
    </div>

    <div v-show="showFilters" id="filters" class="card mt-3 space-y-4 p-4">
      <div>
        <p class="field-label">Durum</p>
        <div class="flex flex-wrap gap-2">
          <button v-for="s in STATUS_ORDER" :key="s" class="chip" :aria-pressed="filter.statuses.includes(s)" @click="filter.statuses = toggle(filter.statuses, s)">
            {{ STATUS[s].label }}
          </button>
        </div>
      </div>
      <div>
        <p class="field-label">Öncelik</p>
        <div class="flex flex-wrap gap-2">
          <button v-for="p in PRIORITY_ORDER" :key="p" class="chip" :aria-pressed="filter.priorities.includes(p)" @click="filter.priorities = toggle(filter.priorities, p)">
            {{ PRIORITY[p].label }}
          </button>
        </div>
      </div>
      <div>
        <p class="field-label">Kim alıyor</p>
        <div class="flex flex-wrap gap-2">
          <button v-for="s in SIDE_ORDER" :key="s" class="chip" :aria-pressed="filter.sides.includes(s)" @click="filter.sides = toggle(filter.sides, s)">
            {{ SIDE[s].label }}
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-end gap-3">
        <div class="min-w-48 flex-1">
          <label for="sort" class="field-label">Sıralama</label>
          <SelectMenu id="sort" v-model="filter.sort" :options="sortOptions" aria-label="Sıralama" />
        </div>
        <button v-if="activeCount" class="btn-ghost" @click="clearFilters">Filtreleri temizle</button>
      </div>
    </div>

    <!-- Hızlı durum sekmeleri -->
    <div class="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
      <button class="chip" :aria-pressed="!filter.statuses.length" @click="filter.statuses = []">Tümü · {{ total }}</button>
      <button
        v-for="s in STATUS_ORDER"
        :key="s"
        class="chip"
        :aria-pressed="filter.statuses.length === 1 && filter.statuses[0] === s"
        @click="filter.statuses = [s]"
      >
        {{ STATUS[s].label }} · {{ countBy[s] ?? 0 }}
      </button>
    </div>

    <section class="mt-4">
      <EmptyState v-if="!total" emoji="✨" title="Burada henüz ürün yok" text="İlk ürünü ekleyin; fotoğraf, fiyat ve link ekleyebilirsiniz.">
        <button class="btn-primary" @click="ui.openItemEditor({ categoryId })"><AppIcon name="plus" :size="18" /> Ürün ekle</button>
      </EmptyState>
      <EmptyState v-else-if="!items.length" emoji="🔎" title="Eşleşen ürün yok" text="Filtreleri değiştirmeyi deneyin.">
        <button
          class="btn-outline"
          @click="
            clearFilters();
            filter.q = ''
          "
        >
          Filtreleri temizle
        </button>
      </EmptyState>
      <template v-else>
        <p class="mb-2 text-sm text-muted" aria-live="polite">{{ items.length }} ürün</p>
        <div v-if="layout === 'row'" class="space-y-2">
          <ItemCard v-for="it in items" :key="it.id" :item="it" :show-category="showCategory" />
        </div>
        <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <ItemCard v-for="it in items" :key="it.id" :item="it" layout="tile" />
        </div>
      </template>
      <slot name="after" :total="total" />
    </section>
  </div>
</template>
