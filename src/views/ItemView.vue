<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import PhotoThumb from '@/components/PhotoThumb.vue'
import PhotoViewer from '@/components/PhotoViewer.vue'
import SegmentedPicker from '@/components/SegmentedPicker.vue'
import OffersPanel from '@/components/OffersPanel.vue'
import CommentsPanel from '@/components/CommentsPanel.vue'
import NotFoundView from './NotFoundView.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { useToast } from '@/stores/toast'
import { dateLong, hostFromUrl, money, relativeTime } from '@/lib/format'
import { PRIORITY, SIDE, STATUS, STATUS_ORDER } from '@/lib/labels'
import { unitPrice } from '@/lib/budget'
import type { ItemStatus } from '@/types'
import { useTitle } from '@/composables/useTitle'

const route = useRoute()
const router = useRouter()
const ws = useWorkspace()
const ui = useUi()
const toast = useToast()

const item = computed(() => ws.itemById(String(route.params.id)))
const category = computed(() => (item.value ? ws.categoryById(item.value.category_id) : undefined))
const cur = computed(() => ws.workspace?.currency)
useTitle(() => item.value?.name)
const active = ref(0)
/** "Halil ekledi · 3 gün önce" — tek kişilik listede isim gereksiz */
const addedBy = computed(() => {
  const it = item.value
  if (!it) return ''
  const when = relativeTime(it.created_at)
  if (ws.members.length < 2 || !it.created_by) return `Eklendi ${when}`
  const m = ws.members.find((x) => x.user_id === it.created_by)
  if (m && m.user_id === ws.me?.user_id) return `Siz eklediniz · ${when}`
  return `${m ? m.display_name : 'Eski bir üye'} ekledi · ${when}`
})
const edited = computed(() => {
  const it = item.value
  if (!it) return ''
  return new Date(it.updated_at).getTime() - new Date(it.created_at).getTime() > 60_000 ? `son değişiklik ${relativeTime(it.updated_at)}` : ''
})
const viewer = ref(false)
watch(item, (v) => {
  if (v && active.value >= v.photos.length) active.value = 0
})

const status = computed({
  get: () => item.value?.status ?? 'todo',
  set: (s: ItemStatus) => item.value && ws.setStatus(item.value.id, s),
})
const statusOptions = STATUS_ORDER.map((v) => ({ value: v, label: STATUS[v].label }))
const unit = computed(() => (item.value ? unitPrice(item.value, ws.offers) : 0))
const total = computed(() => (item.value ? ws.priceOf(item.value) : 0))
const saving = computed(() => {
  const it = item.value
  if (!it || it.planned_price == null || it.actual_price == null) return null
  return (it.planned_price - it.actual_price) * it.quantity
})

async function remove() {
  if (!item.value) return
  const catId = item.value.category_id
  ws.removeItem(item.value.id)
  router.replace(`/liste/${catId}`)
}

async function duplicate() {
  const copy = await ws.duplicateItem(item.value!.id)
  if (copy) {
    toast.success('Kopyası oluşturuldu')
    router.push(`/urun/${copy.id}`)
  }
}

function back() {
  if (window.history.state?.back) router.back()
  else router.push(category.value ? `/liste/${category.value.id}` : '/liste')
}
</script>

<template>
  <NotFoundView v-if="!item" />
  <div v-else class="page">
    <div class="flex items-center gap-1">
      <button class="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink" @click="back">
        <AppIcon name="back" :size="18" /> {{ category?.name ?? 'Geri' }}
      </button>
      <span class="flex-1" />
      <button class="icon-btn" aria-label="Kopyasını oluştur" title="Kopyasını oluştur" @click="duplicate"><AppIcon name="copy" :size="20" /></button>
      <button class="icon-btn" aria-label="Sil" title="Sil" @click="remove"><AppIcon name="trash" :size="20" /></button>
      <button class="btn-soft min-h-10 px-4" @click="ui.openItemEditor({ itemId: item.id })"><AppIcon name="edit" :size="18" /> Düzenle</button>
    </div>

    <div class="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <!-- Galeri -->
      <div>
        <button
          v-if="item.photos.length"
          class="card block w-full cursor-zoom-in overflow-hidden"
          :aria-label="`${item.name} fotoğrafını büyüt`"
          @click="viewer = true"
        >
          <PhotoThumb :path="item.photos[active]" class="aspect-[4/3] w-full" :alt="item.name" />
        </button>
        <div v-else class="card overflow-hidden">
          <PhotoThumb :fallback="category?.icon" class="aspect-[4/3] w-full text-6xl" :alt="item.name" />
        </div>
        <PhotoViewer v-if="viewer" :photos="item.photos" :start="active" :alt="item.name" @close="viewer = false" />
        <div v-if="item.photos.length > 1" class="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
          <button
            v-for="(p, i) in item.photos"
            :key="p"
            class="size-16 shrink-0 overflow-hidden rounded-xl ring-offset-2 ring-offset-cream"
            :class="i === active && 'ring-2 ring-rose-strong'"
            :aria-label="`Fotoğraf ${i + 1}`"
            :aria-current="i === active"
            @click="active = i"
          >
            <PhotoThumb :path="p" class="size-full" />
          </button>
        </div>
        <button v-if="!item.photos.length" class="btn-outline mt-2 w-full border-dashed" @click="ui.openItemEditor({ itemId: item.id })">
          <AppIcon name="camera" :size="18" /> Fotoğraf ekle
        </button>
      </div>

      <!-- Bilgiler -->
      <div class="space-y-4">
        <div>
          <p class="text-sm font-bold text-muted">{{ category?.icon }} {{ category?.name }}</p>
          <h1 class="page-title mt-1 break-words">{{ item.name }}</h1>
          <p class="mt-2 flex flex-wrap items-baseline gap-x-3">
            <span class="font-serif text-3xl font-semibold">{{ total ? money(total, cur) : 'Fiyat yok' }}</span>
            <span v-if="item.quantity > 1" class="text-muted">{{ item.quantity }} × {{ money(unit, cur) }}</span>
            <span v-if="saving && saving > 0" class="badge bg-sage/15 text-sage">{{ money(saving, cur) }} tasarruf</span>
          </p>
        </div>

        <div class="card p-4">
          <p class="field-label">Durum</p>
          <SegmentedPicker v-model="status" :options="statusOptions" label="Durum" />
          <p v-if="item.purchased_at && (item.status === 'bought' || item.status === 'gifted')" class="mt-2 text-sm text-muted">
            {{ item.status === 'gifted' ? 'Hediye geldi' : 'Alındı' }}: {{ dateLong(item.purchased_at) }}
          </p>
        </div>

        <dl class="card grid grid-cols-2 gap-4 p-4 text-sm">
          <div>
            <dt class="text-muted">Öncelik</dt>
            <dd class="font-bold" :class="item.priority === 'must' && 'text-rose-strong'">{{ PRIORITY[item.priority].label }}</dd>
          </div>
          <div>
            <dt class="text-muted">Kim alıyor</dt>
            <dd class="font-bold">{{ SIDE[item.side].label }}</dd>
          </div>
          <div>
            <dt class="text-muted">Planlanan</dt>
            <dd class="font-bold">{{ money(item.planned_price, cur) }}</dd>
          </div>
          <div>
            <dt class="text-muted">Ödenen</dt>
            <dd class="font-bold">{{ money(item.actual_price, cur) }}</dd>
          </div>
          <div v-if="item.store" class="col-span-2">
            <dt class="text-muted">Mağaza</dt>
            <dd class="font-bold">{{ item.store }}</dd>
          </div>
        </dl>

        <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer" class="btn-outline w-full justify-between">
          <span class="flex min-w-0 items-center gap-2"><AppIcon name="link" :size="18" /><span class="truncate">{{ hostFromUrl(item.url) || item.url }}</span></span>
          <AppIcon name="external" :size="18" />
        </a>

        <div v-if="item.notes" class="card p-4">
          <p class="field-label">Not</p>
          <p class="whitespace-pre-wrap break-words">{{ item.notes }}</p>
        </div>

        <p class="px-1 text-xs text-muted">{{ addedBy }}<template v-if="edited"> · {{ edited }}</template></p>
      </div>
    </div>

    <div class="mt-6 grid gap-4 lg:grid-cols-2">
      <OffersPanel :item="item" />
      <CommentsPanel :item="item" />
    </div>
  </div>
</template>
