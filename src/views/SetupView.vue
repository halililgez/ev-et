<script setup lang="ts">
import BrandName from '@/components/BrandName.vue'
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import AppIcon from '@/components/AppIcon.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import DatePicker from '@/components/DatePicker.vue'
import SegmentedPicker from '@/components/SegmentedPicker.vue'
import InvitePanel from '@/components/InvitePanel.vue'
import { useSession } from '@/stores/session'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import { TEMPLATE, templateFor } from '@/data/template'
import type { Side } from '@/types'
import { todayIso } from '@/lib/date'

const session = useSession()
const ws = useWorkspace()
const toast = useToast()
const router = useRouter()

const step = ref(1)
const busy = ref(false)
const hasExisting = ref(false)
const form = reactive({
  name: '',
  partner: '',
  wedding_date: '',
  total_budget: null as number | null,
  side: 'bride' as Side,
})
const picked = ref<string[]>(TEMPLATE.filter((t) => !t.optional).map((t) => t.key))
const useTemplate = ref(true)

onMounted(async () => {
  try {
    hasExisting.value = (await ws.refreshList()).length > 0
  } catch {
    /* yoksay */
  }
})

const title = computed(() => {
  const a = session.user?.display_name?.trim()
  const b = form.partner.trim()
  if (form.name.trim()) return form.name.trim()
  if (a && b) return `${a} & ${b} · Çeyiz Listesi`
  return 'Çeyizimiz'
})
const itemTotal = computed(() => TEMPLATE.filter((t) => picked.value.includes(t.key)).reduce((s, t) => s + t.items.length, 0))
const minDate = todayIso()

function toggle(key: string) {
  picked.value = picked.value.includes(key) ? picked.value.filter((k) => k !== key) : [...picked.value, key]
}

async function finish() {
  busy.value = true
  try {
    await ws.create({
      name: title.value,
      wedding_date: form.wedding_date || null,
      total_budget: form.total_budget ?? 0,
      display_name: session.user?.display_name ?? '',
      side: form.side,
    })
    if (useTemplate.value && picked.value.length) await ws.addTemplate(templateFor(picked.value))
    step.value = 3
  } catch (e) {
    toast.error(e)
  } finally {
    busy.value = false
  }
}

const sideOptions = [
  { value: 'bride' as Side, label: 'Gelin' },
  { value: 'groom' as Side, label: 'Damat' },
]
</script>

<template>
  <div class="mx-auto min-h-dvh w-full max-w-xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
    <header class="flex items-center gap-3">
      <BrandMark class="size-10" />
      <BrandName class="text-2xl" />
      <span class="flex-1" />
      <RouterLink v-if="hasExisting && step < 3" to="/" class="btn-ghost text-sm">Vazgeç</RouterLink>
    </header>

    <ol class="mt-6 flex gap-2" aria-label="Kurulum adımları">
      <li v-for="n in 3" :key="n" class="h-1.5 flex-1 rounded-full" :class="n <= step ? 'bg-rose-strong' : 'bg-line'" :aria-current="n === step ? 'step' : undefined">
        <span class="sr-only">Adım {{ n }}</span>
      </li>
    </ol>

    <!-- 1. Temel bilgiler -->
    <section v-if="step === 1" class="mt-8">
      <h1 class="page-title">Merhaba {{ session.user?.display_name }} 👋</h1>
      <p class="mt-2 text-muted">Önce birkaç küçük bilgi. Hepsini sonradan değiştirebilirsiniz.</p>
      <form novalidate class="mt-8 space-y-5" @submit.prevent="step = 2">
        <div>
          <label for="s-partner" class="field-label">Eşinizin adı</label>
          <input id="s-partner" v-model="form.partner" class="input" placeholder="ör. Mehmet" autocomplete="off" />
        </div>
        <div>
          <span class="field-label">Siz kimsiniz?</span>
          <SegmentedPicker v-model="form.side" :options="sideOptions" label="Taraf" />
        </div>
        <div>
          <label for="s-name" class="field-label">Listenin adı</label>
          <input id="s-name" v-model="form.name" class="input" :placeholder="title" maxlength="120" />
        </div>
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label for="s-date" class="field-label">Düğün tarihi</label>
            <DatePicker id="s-date" v-model="form.wedding_date" :min="minDate" placeholder="Henüz belli değil" countdown-label="Düğüne" />
          </div>
          <div>
            <label for="s-budget" class="field-label">Toplam çeyiz bütçesi</label>
            <MoneyInput id="s-budget" v-model="form.total_budget" placeholder="ör. 250.000" />
          </div>
        </div>
        <button class="btn-primary w-full">Devam <AppIcon name="chevron" :size="18" /></button>
      </form>
    </section>

    <!-- 2. Şablon -->
    <section v-else-if="step === 2" class="mt-8">
      <h1 class="page-title">Hazır listeyle başlayalım mı?</h1>
      <p class="mt-2 text-muted">Türk çeyiz geleneğine göre hazırladığımız kategorilerden istediklerinizi seçin. Ürünleri sonra düzenleyebilir, silebilirsiniz.</p>

      <div class="mt-6 grid grid-cols-2 gap-2 rounded-full bg-surface-2 p-1 text-sm font-bold">
        <button class="rounded-full py-2.5" :class="useTemplate ? 'bg-surface shadow-[var(--shadow-soft)]' : 'text-muted'" @click="useTemplate = true">Hazır şablon</button>
        <button class="rounded-full py-2.5" :class="!useTemplate ? 'bg-surface shadow-[var(--shadow-soft)]' : 'text-muted'" @click="useTemplate = false">Boş başla</button>
      </div>

      <ul v-if="useTemplate" class="mt-5 space-y-2">
        <li v-for="t in TEMPLATE" :key="t.key">
          <label class="card flex cursor-pointer items-center gap-3 p-3.5" :class="picked.includes(t.key) && 'border-rose-strong'">
            <span class="flex size-11 items-center justify-center rounded-2xl text-2xl" :style="{ background: `${t.color}55` }" aria-hidden="true">{{ t.icon }}</span>
            <span class="min-w-0 flex-1">
              <span class="block font-bold">{{ t.name }}</span>
              <span class="block truncate text-sm text-muted">{{ t.items.slice(0, 4).join(', ') }}…</span>
            </span>
            <input type="checkbox" class="checkbox" :checked="picked.includes(t.key)" @change="toggle(t.key)" />
          </label>
        </li>
      </ul>
      <p v-else class="mt-6 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-muted">Kategorilerinizi kendiniz oluşturacaksınız. İstediğiniz zaman Ayarlar'dan hazır şablonu ekleyebilirsiniz.</p>

      <div class="sticky bottom-0 mt-6 flex gap-2 bg-gradient-to-t from-cream via-cream pt-4 pb-2">
        <button class="btn-ghost" @click="step = 1"><AppIcon name="back" :size="18" /> Geri</button>
        <button class="btn-primary flex-1" :disabled="busy" @click="finish">
          {{ busy ? 'Hazırlanıyor…' : useTemplate ? `${picked.length} kategori, ${itemTotal} ürünle başla` : 'Boş liste oluştur' }}
        </button>
      </div>
    </section>

    <!-- 3. Davet -->
    <section v-else class="mt-8">
      <div class="text-center">
        <div class="mx-auto flex size-20 items-center justify-center rounded-full bg-rose-soft text-4xl">💐</div>
        <h1 class="page-title mt-4">Listeniz hazır!</h1>
        <p class="mt-2 text-muted">Şimdi eşinizi davet edin, listeyi birlikte doldurun.</p>
      </div>
      <InvitePanel class="mt-8" />
      <button class="btn-primary mt-6 w-full" @click="router.replace('/')">Listeme git <AppIcon name="chevron" :size="18" /></button>
    </section>
  </div>
</template>
