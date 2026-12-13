<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import MoneyInput from './MoneyInput.vue'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import { useUi } from '@/stores/ui'
import { cheapestOffer } from '@/lib/budget'
import { money, safeUrl, storeNameFromUrl } from '@/lib/format'
import type { Item } from '@/types'

const props = defineProps<{ item: Item }>()
const ws = useWorkspace()
const toast = useToast()
const ui = useUi()

const offers = computed(() => ws.offersFor(props.item.id))
const cheapest = computed(() => cheapestOffer(offers.value))
const maxPrice = computed(() => Math.max(...offers.value.map((o) => o.price), 1))
const adding = ref(false)
watch(adding, async (v) => {
  if (!v) return
  await nextTick()
  document.getElementById('of-store')?.focus()
})
const busy = ref(false)
const form = reactive({ store: '', url: '', price: null as number | null, note: '' })
const cur = computed(() => ws.workspace?.currency)

function onUrl() {
  if (!form.store) form.store = storeNameFromUrl(form.url)
}

async function add() {
  if (form.price == null) return toast.push('Fiyatı yazın.')
  if (!form.store.trim() && !form.url.trim()) return toast.push('Mağaza adı veya link ekleyin.')
  busy.value = true
  try {
    await ws.addOffer(props.item.id, {
      store: form.store.trim() || storeNameFromUrl(form.url) || 'Mağaza',
      url: form.url.trim() ? safeUrl(form.url) : '',
      price: form.price,
      note: form.note,
      is_chosen: offers.value.length === 0,
    })
    Object.assign(form, { store: '', url: '', price: null, note: '' })
    adding.value = false
  } catch (e) {
    toast.error(e)
  } finally {
    busy.value = false
  }
}

async function choose(id: string, chosen: boolean) {
  await ws.chooseOffer(props.item.id, chosen ? null : id)
  const o = ws.offers.find((x) => x.id === id)
  if (!chosen && o) {
    // Seçilen teklifin mağaza/linkini ürüne de yansıt
    await ws.updateItem(props.item.id, { store: o.store, url: o.url || props.item.url })
    toast.success(`${o.store} teklifi seçildi`)
  }
}

async function remove(id: string) {
  const ok = await ui.confirm({ title: 'Teklif silinsin mi?', confirmLabel: 'Sil', danger: true })
  if (ok) await ws.removeOffer(id)
}
</script>

<template>
  <section class="card p-5">
    <div class="flex items-center justify-between">
      <h2 class="flex items-center gap-2 text-lg font-semibold"><AppIcon name="tag" :size="20" class="text-gold" /> Fiyat karşılaştırma</h2>
      <button v-if="!adding" class="btn-soft min-h-9 px-3.5 text-sm" @click="adding = true"><AppIcon name="plus" :size="16" /> Teklif</button>
    </div>

    <p v-if="!offers.length && !adding" class="mt-3 text-sm text-muted">
      Aynı ürün için farklı mağazalardaki fiyatları ekleyin; en uygun olanı otomatik işaretleyelim.
    </p>

    <ul v-if="offers.length" class="mt-4 space-y-2">
      <li
        v-for="o in offers"
        :key="o.id"
        class="relative overflow-hidden rounded-2xl border p-3.5"
        :class="o.is_chosen ? 'border-rose-strong bg-rose-soft/50' : 'border-line'"
      >
        <!-- Fiyatın en pahalı teklife oranı: kartın altında ince çubuk -->
        <div class="absolute bottom-0 left-0 h-1 rounded-r-full bg-gold/50" :style="{ width: `${(o.price / maxPrice) * 100}%` }" aria-hidden="true" />
        <div class="relative flex items-center gap-3">
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-1.5 font-bold">
              <span class="truncate">{{ o.store || 'Mağaza' }}</span>
              <span v-if="cheapest?.id === o.id && offers.length > 1" class="badge bg-sage/15 text-sage">En uygun</span>
              <span v-if="o.is_chosen" class="badge bg-rose-strong text-white dark:text-[#2a1b1f]">Seçildi</span>
            </p>
            <p v-if="o.note" class="truncate text-sm text-muted">{{ o.note }}</p>
          </div>
          <p class="font-serif text-lg font-semibold whitespace-nowrap">{{ money(o.price, cur) }}</p>
        </div>
        <div class="relative mt-2 flex items-center gap-1">
          <button class="chip min-h-8 px-3 text-xs" :class="o.is_chosen && 'is-active'" @click="choose(o.id, o.is_chosen)">
            <AppIcon :name="o.is_chosen ? 'check' : 'star'" :size="14" /> {{ o.is_chosen ? 'Seçimi kaldır' : 'Bunu seç' }}
          </button>
          <a v-if="o.url" :href="o.url" target="_blank" rel="noopener noreferrer" class="chip min-h-8 px-3 text-xs">
            <AppIcon name="external" :size="14" /> Mağazaya git
          </a>
          <span class="flex-1" />
          <button class="icon-btn size-9" :aria-label="`${o.store} teklifini sil`" @click="remove(o.id)"><AppIcon name="trash" :size="16" /></button>
        </div>
      </li>
    </ul>

    <form novalidate v-if="adding" class="mt-4 space-y-3 rounded-2xl bg-surface-2 p-4" @submit.prevent="add">
      <div class="grid grid-cols-[1fr_8.5rem] gap-3">
        <div>
          <label for="of-store" class="field-label">Mağaza</label>
          <input id="of-store" v-model="form.store" class="input" placeholder="ör. Madame Coco" maxlength="80" />
        </div>
        <div>
          <label for="of-price" class="field-label">Fiyat</label>
          <MoneyInput id="of-price" v-model="form.price" />
        </div>
      </div>
      <div>
        <label for="of-url" class="field-label">Link</label>
        <input id="of-url" v-model="form.url" class="input" type="url" inputmode="url" placeholder="https://…" @blur="onUrl" />
      </div>
      <div>
        <label for="of-note" class="field-label">Not</label>
        <input id="of-note" v-model="form.note" class="input" placeholder="ör. Kargo ücretsiz, 2 yıl garanti" maxlength="200" />
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-ghost" @click="adding = false">Vazgeç</button>
        <button class="btn-primary" :disabled="busy">Ekle</button>
      </div>
    </form>
  </section>
</template>
