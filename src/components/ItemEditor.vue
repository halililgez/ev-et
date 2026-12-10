<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import BottomSheet from './BottomSheet.vue'
import AppIcon from './AppIcon.vue'
import MoneyInput from './MoneyInput.vue'
import SegmentedPicker from './SegmentedPicker.vue'
import PhotoThumb from './PhotoThumb.vue'
import SelectMenu from './SelectMenu.vue'
import QuantityStepper from './QuantityStepper.vue'
import { useUi } from '@/stores/ui'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import { useSession } from '@/stores/session'
import { MAX_PHOTOS, usePhotoUpload } from '@/composables/usePhotoUpload'
import { PRIORITY, PRIORITY_ORDER, SIDE, SIDE_ORDER, STATUS, STATUS_ORDER } from '@/lib/labels'
import { safeUrl, storeNameFromUrl } from '@/lib/format'
import type { ItemStatus, Priority, Side } from '@/types'

const ui = useUi()
const ws = useWorkspace()
const toast = useToast()
const session = useSession()
const router = useRouter()

const existing = computed(() => (ui.itemEditor?.itemId ? ws.itemById(ui.itemEditor.itemId) : undefined))
const isEdit = computed(() => !!existing.value)

const defaultCategory = ui.itemEditor?.categoryId ?? ws.sortedCategories[0]?.id ?? ''
const it = existing.value
const form = reactive({
  name: it?.name ?? '',
  category_id: it?.category_id ?? defaultCategory,
  status: (it?.status ?? 'todo') as ItemStatus,
  priority: (it?.priority ?? 'nice') as Priority,
  side: (it?.side ?? ws.me?.side ?? 'shared') as Side,
  quantity: it?.quantity ?? 1,
  planned_price: it?.planned_price ?? null as number | null,
  actual_price: it?.actual_price ?? null as number | null,
  store: it?.store ?? '',
  url: it?.url ?? '',
  notes: it?.notes ?? '',
  photos: [...(it?.photos ?? [])] as string[],
  gift_listed: it?.gift_listed ?? false,
})
// Düzenleyici açıkken durum başka yerden değişebilir (örn. misafir hediyeyi seçer); kullanıcı durumu değiştirmediyse ezilmez.
const initialStatus = form.status
const showMore = ref(isEdit.value && !!(it?.store || it?.url || it?.notes || (it?.quantity ?? 1) > 1 || it?.priority !== 'nice' || it?.side !== 'shared'))
const saving = ref(false)
const touched = ref(false)
const addedPhotos: string[] = []
const removedPhotos: string[] = []
const fileInput = ref<HTMLInputElement | null>(null)
const { upload, uploading } = usePhotoUpload(() => ws.workspace!.id)

const nameError = computed(() => (touched.value && !form.name.trim() ? 'Ürün adı gerekli' : ''))
const noCategories = computed(() => ws.sortedCategories.length === 0)
const categoryOptions = computed(() => ws.sortedCategories.map((c) => ({ value: c.id, label: c.name, icon: c.icon })))
const showActual = computed(() => form.status === 'bought' || form.status === 'gifted' || form.actual_price != null)

watch(
  () => form.url,
  (url, old) => {
    const prevGuess = storeNameFromUrl(old ?? '')
    if (!form.store || form.store === prevGuess) form.store = storeNameFromUrl(url)
  },
)

async function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.length) return
  const paths = await upload(input.files, form.photos.length)
  form.photos.push(...paths)
  addedPhotos.push(...paths)
  input.value = ''
}

function removePhoto(p: string) {
  form.photos = form.photos.filter((x) => x !== p)
  removedPhotos.push(p)
}

function makeCover(p: string) {
  form.photos = [p, ...form.photos.filter((x) => x !== p)]
}

async function cancel() {
  // Kaydedilmeyen yeni fotoğrafları temizle
  await Promise.all(addedPhotos.map((p) => session.r().deletePhoto(p).catch(() => undefined)))
  ui.closeItemEditor()
}

async function save() {
  touched.value = true
  if (!form.name.trim() || !form.category_id || uploading.value) return
  saving.value = true
  const payload = {
    ...form,
    name: form.name.trim(),
    url: form.url.trim() ? safeUrl(form.url) || form.url.trim() : '',
    quantity: Math.max(1, Math.min(999, Math.round(form.quantity || 1))),
  }
  try {
    if (existing.value) {
      const wasDone = existing.value.status === 'bought' || existing.value.status === 'gifted'
      const isDone = payload.status === 'bought' || payload.status === 'gifted'
      if (payload.status === initialStatus) {
        const { status: _keep, ...rest } = payload
        await ws.updateItem(existing.value.id, rest)
      } else {
        await ws.updateItem(existing.value.id, {
          ...payload,
          purchased_at: isDone ? (wasDone ? existing.value.purchased_at : new Date().toISOString()) : null,
        })
      }
      await Promise.all(removedPhotos.filter((p) => !addedPhotos.includes(p)).map((p) => session.r().deletePhoto(p).catch(() => undefined)))
      toast.success('Değişiklikler kaydedildi')
    } else {
      const created = await ws.addItem({
        ...payload,
        purchased_at: payload.status === 'bought' || payload.status === 'gifted' ? new Date().toISOString() : null,
      })
      toast.success(`“${created.name}” eklendi`, { label: 'Görüntüle', run: () => router.push(`/urun/${created.id}`) })
    }
    ui.closeItemEditor()
  } catch (e) {
    toast.error(e)
  } finally {
    saving.value = false
  }
}

async function saveAndNew() {
  const keepCategory = form.category_id
  const wasNew = !isEdit.value
  await save()
  if (wasNew && !ui.itemEditor) ui.openItemEditor({ categoryId: keepCategory })
}

const statusOptions = STATUS_ORDER.map((v) => ({ value: v, label: STATUS[v].label }))
const priorityOptions = PRIORITY_ORDER.map((v) => ({ value: v, label: PRIORITY[v].label }))
const sideOptions = SIDE_ORDER.map((v) => ({ value: v, label: SIDE[v].label }))
</script>

<template>
  <BottomSheet :title="isEdit ? 'Ürünü düzenle' : 'Ürün ekle'" @close="cancel">
    <div v-if="noCategories" class="py-6 text-center">
      <p class="text-muted">Ürün eklemek için önce bir kategori oluşturun.</p>
      <button
        class="btn-primary mt-4"
        @click="
          ui.closeItemEditor();
          ui.openCategoryEditor()
        "
      >
        Kategori oluştur
      </button>
    </div>

    <form v-else id="item-form" class="space-y-5 pt-1" novalidate @submit.prevent="save">
      <div>
        <label for="item-name" class="field-label">Ürün adı</label>
        <input
          id="item-name"
          v-model="form.name"
          class="input"
          :class="nameError && 'border-danger'"
          placeholder="ör. Porselen yemek takımı"
          maxlength="160"
          autocomplete="off"
          enterkeyhint="done"
          :autofocus="!isEdit"
          :aria-invalid="!!nameError"
          aria-describedby="item-name-err"
        />
        <p v-if="nameError" id="item-name-err" class="mt-1 text-sm text-danger">{{ nameError }}</p>
      </div>

      <div>
        <label for="item-cat" class="field-label">Kategori</label>
        <SelectMenu id="item-cat" v-model="form.category_id" :options="categoryOptions" aria-label="Kategori" placeholder="Kategori seçin" />
      </div>

      <!-- Fotoğraflar -->
      <div>
        <span class="field-label">Fotoğraflar</span>
        <div class="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          <div v-for="(p, idx) in form.photos" :key="p" class="group relative size-20 shrink-0">
            <PhotoThumb :path="p" class="size-20 rounded-2xl" :alt="`Fotoğraf ${idx + 1}`" />
            <span v-if="idx === 0 && form.photos.length > 1" class="absolute bottom-1 left-1 badge bg-ink/75 text-cream">Kapak</span>
            <button
              v-else-if="form.photos.length > 1"
              type="button"
              class="absolute bottom-1 left-1 badge bg-surface/90 text-ink"
              @click="makeCover(p)"
            >
              Kapak yap
            </button>
            <button
              type="button"
              class="absolute -top-1.5 -right-1.5 flex size-7 items-center justify-center rounded-full bg-ink text-cream shadow"
              :aria-label="`Fotoğraf ${idx + 1} kaldır`"
              @click="removePhoto(p)"
            >
              <AppIcon name="close" :size="14" />
            </button>
          </div>
          <button
            v-if="form.photos.length < MAX_PHOTOS"
            type="button"
            class="flex size-20 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line text-xs font-bold text-muted hover:border-rose-strong hover:text-rose-strong"
            @click="fileInput?.click()"
          >
            <span v-if="uploading" class="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            <AppIcon v-else name="camera" />
            {{ uploading ? 'Yükleniyor' : 'Ekle' }}
          </button>
          <input ref="fileInput" type="file" accept="image/*" multiple class="hidden" @change="onFiles" />
        </div>
      </div>

      <div>
        <span class="field-label" id="status-label">Durum</span>
        <SegmentedPicker v-model="form.status" :options="statusOptions" label="Durum" />
      </div>

      <label class="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
        <span class="min-w-0">
          <span class="flex items-center gap-2 font-semibold"><AppIcon name="gift" :size="18" /> Hediye listesinde göster</span>
          <span class="mt-0.5 block text-xs text-muted">Misafirler hediye linkinden bu ürünü seçebilir.</span>
        </span>
        <input v-model="form.gift_listed" type="checkbox" class="switch" role="switch" />
      </label>

      <div class="grid gap-4" :class="showActual ? 'grid-cols-2' : 'grid-cols-1'">
        <div>
          <label for="item-planned" class="field-label">{{ showActual ? 'Planlanan fiyat' : 'Fiyat' }}</label>
          <MoneyInput id="item-planned" v-model="form.planned_price" />
        </div>
        <div v-if="showActual">
          <label for="item-actual" class="field-label">Ödenen fiyat</label>
          <MoneyInput id="item-actual" v-model="form.actual_price" />
        </div>
      </div>

      <div>
        <label for="item-url" class="field-label">Ürün linki</label>
        <div class="relative">
          <input id="item-url" v-model="form.url" class="input pl-11" type="url" inputmode="url" placeholder="https://…" autocomplete="off" />
          <AppIcon name="link" :size="18" class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
        </div>
      </div>

      <button
        type="button"
        class="flex w-full items-center justify-between rounded-2xl bg-surface-2 px-4 py-3 text-sm font-bold text-muted"
        :aria-expanded="showMore"
        aria-controls="item-more"
        @click="showMore = !showMore"
      >
        Daha fazla ayrıntı
        <AppIcon name="down" :size="18" class="transition-transform" :class="showMore && 'rotate-180'" />
      </button>

      <div v-show="showMore" id="item-more" class="space-y-5">
        <div class="grid grid-cols-[1fr_9rem] gap-4">
          <div>
            <label for="item-store" class="field-label">Mağaza</label>
            <input id="item-store" v-model="form.store" class="input" placeholder="ör. Karaca" maxlength="80" />
          </div>
          <div>
            <label for="item-qty" class="field-label">Adet</label>
            <QuantityStepper id="item-qty" v-model="form.quantity" aria-label="Adet" />
          </div>
        </div>
        <div>
          <span class="field-label">Öncelik</span>
          <SegmentedPicker v-model="form.priority" :options="priorityOptions" label="Öncelik" />
        </div>
        <div>
          <span class="field-label">Kim alıyor?</span>
          <SegmentedPicker v-model="form.side" :options="sideOptions" label="Kim alıyor" />
        </div>
        <div>
          <label for="item-notes" class="field-label">Not</label>
          <textarea id="item-notes" v-model="form.notes" class="input min-h-24 resize-y" maxlength="2000" placeholder="Renk, ölçü, beden, hatırlatma…" />
        </div>
      </div>
    </form>

    <template v-if="!noCategories" #footer>
      <div class="flex gap-2">
        <button v-if="!isEdit" type="button" class="btn-outline flex-1 md:flex-none" :disabled="saving || !!uploading" @click="saveAndNew">Kaydet & yeni</button>
        <button type="submit" form="item-form" class="btn-primary flex-1" :disabled="saving || !!uploading">
          {{ saving ? 'Kaydediliyor…' : isEdit ? 'Kaydet' : 'Ekle' }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>
