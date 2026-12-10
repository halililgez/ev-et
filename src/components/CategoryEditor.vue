<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import BottomSheet from './BottomSheet.vue'
import MoneyInput from './MoneyInput.vue'
import { useUi } from '@/stores/ui'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import { CATEGORY_COLORS, CATEGORY_ICONS } from '@/lib/labels'

const ui = useUi()
const ws = useWorkspace()
const toast = useToast()
const router = useRouter()

const existing = computed(() => (ui.categoryEditor?.categoryId ? ws.categoryById(ui.categoryEditor.categoryId) : undefined))
const c = existing.value
const form = reactive({
  name: c?.name ?? '',
  icon: c?.icon ?? CATEGORY_ICONS[ws.categories.length % CATEGORY_ICONS.length],
  color: c?.color ?? CATEGORY_COLORS[ws.categories.length % CATEGORY_COLORS.length],
  budget_limit: c?.budget_limit ?? (null as number | null),
})
const saving = ref(false)
const touched = ref(false)
const itemCount = computed(() => (c ? ws.itemsIn(c.id).length : 0))

async function save() {
  touched.value = true
  if (!form.name.trim()) return
  saving.value = true
  try {
    if (existing.value) {
      await ws.updateCategory(existing.value.id, { ...form, name: form.name.trim() })
    } else {
      const created = await ws.addCategory({ ...form, name: form.name.trim() })
      toast.success(`“${created.name}” kategorisi oluşturuldu`)
    }
    ui.closeCategoryEditor()
  } catch (e) {
    toast.error(e)
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!existing.value) return
  const ok = await ui.confirm({
    title: 'Kategori silinsin mi?',
    message: itemCount.value
      ? `“${existing.value.name}” ve içindeki ${itemCount.value} ürün kalıcı olarak silinecek. Bu işlem geri alınamaz.`
      : `“${existing.value.name}” silinecek.`,
    confirmLabel: 'Sil',
    danger: true,
  })
  if (!ok) return
  const id = existing.value.id
  ui.closeCategoryEditor()
  await ws.removeCategory(id)
  toast.success('Kategori silindi')
  if (router.currentRoute.value.params.id === id) router.replace('/liste')
}
</script>

<template>
  <BottomSheet :title="existing ? 'Kategoriyi düzenle' : 'Yeni kategori'" @close="ui.closeCategoryEditor()">
    <form id="cat-form" class="space-y-5 pt-1" novalidate @submit.prevent="save">
      <div class="flex items-end gap-3">
        <div class="flex size-14 shrink-0 items-center justify-center rounded-2xl text-3xl" :style="{ background: `${form.color}55` }" aria-hidden="true">
          {{ form.icon }}
        </div>
        <div class="flex-1">
          <label for="cat-name" class="field-label">Kategori adı</label>
          <input
            id="cat-name"
            v-model="form.name"
            class="input"
            :class="touched && !form.name.trim() && 'border-danger'"
            maxlength="80"
            placeholder="ör. Mutfak"
            :autofocus="!existing"
          />
        </div>
      </div>
      <p v-if="touched && !form.name.trim()" class="-mt-3 text-sm text-danger">Kategori adı gerekli</p>

      <div>
        <span class="field-label">Simge</span>
        <div class="grid grid-cols-9 gap-1.5" role="radiogroup" aria-label="Simge">
          <button
            v-for="ic in CATEGORY_ICONS"
            :key="ic"
            type="button"
            role="radio"
            :aria-checked="form.icon === ic"
            class="flex aspect-square items-center justify-center rounded-xl text-xl transition-colors"
            :class="form.icon === ic ? 'bg-rose-soft ring-2 ring-rose-strong' : 'hover:bg-surface-2'"
            @click="form.icon = ic"
          >
            {{ ic }}
          </button>
        </div>
      </div>

      <div>
        <span class="field-label">Renk</span>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Renk">
          <button
            v-for="col in CATEGORY_COLORS"
            :key="col"
            type="button"
            role="radio"
            :aria-checked="form.color === col"
            :aria-label="col"
            class="size-9 rounded-full ring-offset-2 ring-offset-cream transition-shadow"
            :class="form.color === col && 'ring-2 ring-ink'"
            :style="{ background: col }"
            @click="form.color = col"
          />
        </div>
      </div>

      <div>
        <label for="cat-limit" class="field-label">Bütçe limiti <span class="font-normal">(isteğe bağlı)</span></label>
        <MoneyInput id="cat-limit" v-model="form.budget_limit" placeholder="Limit yok" />
      </div>
    </form>
    <template #footer>
      <div class="flex gap-2">
        <button v-if="existing" type="button" class="btn-danger" @click="remove">Sil</button>
        <span class="flex-1" />
        <button type="button" class="btn-ghost" @click="ui.closeCategoryEditor()">Vazgeç</button>
        <button type="submit" form="cat-form" class="btn-primary" :disabled="saving">{{ existing ? 'Kaydet' : 'Oluştur' }}</button>
      </div>
    </template>
  </BottomSheet>
</template>
