<script setup lang="ts">
import { computed, ref } from 'vue'
import BottomSheet from './BottomSheet.vue'
import AppIcon from './AppIcon.vue'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import { parseBulk } from '@/lib/bulk'
import { normalize } from '@/lib/filter'
import { money } from '@/lib/format'

const props = defineProps<{ categoryId: string }>()
const emit = defineEmits<{ close: [] }>()
const ws = useWorkspace()
const toast = useToast()

const text = ref('')
const busy = ref(false)
const done = ref(0)

const category = computed(() => ws.categoryById(props.categoryId))
const existing = computed(() => new Set(ws.itemsIn(props.categoryId).map((i) => normalize(i.name))))
const lines = computed(() => parseBulk(text.value).map((l) => ({ ...l, exists: existing.value.has(normalize(l.name)) })))
const toAdd = computed(() => lines.value.filter((l) => !l.exists))
const total = computed(() => toAdd.value.reduce((s, l) => s + (l.planned_price ?? 0) * l.quantity, 0))
const cur = computed(() => ws.workspace?.currency)

async function submit() {
  if (!toAdd.value.length || busy.value) return
  busy.value = true
  done.value = 0
  const side = ws.me?.side ?? 'shared'
  try {
    // Sırayla: liste sırası korunur ve hata olursa nerede kaldığı bellidir
    for (const l of toAdd.value) {
      await ws.addItem({ category_id: props.categoryId, name: l.name, planned_price: l.planned_price, quantity: l.quantity, side, status: 'todo', priority: 'nice' })
      done.value++
    }
    toast.success(`${done.value} ürün eklendi`)
    emit('close')
  } catch (e) {
    toast.error(e)
    if (done.value) toast.push(`${done.value} ürün eklendi, kalanlar eklenemedi.`)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BottomSheet :title="`${category?.name ?? ''} · toplu ekle`" :dismissible="!busy" @close="emit('close')">
    <form id="bulk-form" novalidate class="space-y-4 pt-1" @submit.prevent="submit">
      <div>
        <label for="bulk-text" class="field-label">Her satıra bir ürün</label>
        <textarea
          id="bulk-text"
          v-model="text"
          class="input min-h-44 resize-y py-3 leading-relaxed"
          autofocus
          spellcheck="false"
          :disabled="busy"
          aria-describedby="bulk-help"
          placeholder="Tencere seti - 2.500&#10;2 adet Yastık&#10;Havlu x4 - 300 TL&#10;Çaydanlık"
        />
        <p id="bulk-help" class="mt-1.5 text-xs text-muted">
          Fiyat için sonuna <b>- 2.500</b> ya da <b>2.500 TL</b>, adet için <b>2 adet</b> ya da <b>x2</b> yazabilirsiniz. Notlardan, WhatsApp'tan yapıştırabilirsiniz.
        </p>
      </div>

      <section v-if="lines.length" aria-live="polite">
        <p class="field-label">Önizleme · {{ toAdd.length }} yeni ürün</p>
        <ul class="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          <li v-for="l in lines" :key="l.name" class="flex items-center gap-3 px-4 py-2.5 text-sm" :class="l.exists && 'opacity-55'">
            <span class="min-w-0 flex-1 truncate font-semibold">{{ l.name }}</span>
            <span v-if="l.quantity > 1" class="badge bg-surface-2 text-muted">×{{ l.quantity }}</span>
            <span v-if="l.exists" class="badge bg-surface-2 text-muted">zaten var</span>
            <span v-else-if="l.planned_price != null" class="tabular-nums text-muted">{{ money(l.planned_price, cur) }}</span>
          </li>
        </ul>
        <p v-if="total" class="mt-2 text-right text-sm text-muted">Planlanan toplam <b class="text-ink tabular-nums">{{ money(total, cur) }}</b></p>
      </section>
    </form>

    <template #footer>
      <div class="flex gap-2">
        <button type="button" class="btn-ghost" :disabled="busy" @click="emit('close')">Vazgeç</button>
        <button form="bulk-form" class="btn-primary flex-1" :disabled="!toAdd.length || busy">
          <AppIcon v-if="!busy" name="plus" :size="18" />
          {{ busy ? `Ekleniyor… ${done}/${toAdd.length}` : toAdd.length ? `${toAdd.length} ürünü ekle` : 'Ürün yazın' }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
