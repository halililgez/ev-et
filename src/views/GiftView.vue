<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import BottomSheet from '@/components/BottomSheet.vue'
import BrandMark from '@/components/BrandMark.vue'
import BrandName from '@/components/BrandName.vue'
import { useSession } from '@/stores/session'
import { useToast } from '@/stores/toast'
import { dateLong, daysUntil, money, safeUrl } from '@/lib/format'
import type { GiftListItem, GiftSnapshot } from '@/types'

const route = useRoute()
const session = useSession()
const toast = useToast()
const token = String(route.params.token)
const data = ref<GiftSnapshot | null>(null)
const state = ref<'loading' | 'ok' | 'missing' | 'error'>('loading')

const picking = ref<GiftListItem | null>(null)
const form = reactive({ name: '', note: '' })
const sending = ref(false)
const thanks = ref<string | null>(null)

async function load() {
  try {
    data.value = await session.r().getGiftList(token)
    state.value = data.value ? 'ok' : 'missing'
    if (data.value) document.title = `${data.value.workspace.name} · Hediye listesi · Ev’et`
  } catch {
    state.value = 'error'
  }
}

onMounted(async () => {
  try {
    await session.init()
  } catch {
    state.value = 'error'
    return
  }
  await load()
})

const cats = computed(() =>
  (data.value?.categories ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => ({
      c,
      // Seçilmemişler önce
      items: (data.value?.items ?? [])
        .filter((i) => i.category_id === c.id)
        .sort((a, b) => Number(a.claimed) - Number(b.claimed) || a.sort_order - b.sort_order),
    }))
    .filter((x) => x.items.length),
)
const total = computed(() => data.value?.items.length ?? 0)
const open = computed(() => data.value?.items.filter((i) => !i.claimed).length ?? 0)
const days = computed(() => daysUntil(data.value?.workspace.wedding_date))
const canSend = computed(() => form.name.trim().length > 0 && !sending.value)

function pick(i: GiftListItem) {
  picking.value = i
  thanks.value = null
}

function closeSheet() {
  if (!sending.value) picking.value = null
}

async function confirm() {
  const item = picking.value
  if (!item || !canSend.value) return
  sending.value = true
  try {
    await session.r().claimGift(token, item.id, form.name, form.note)
    item.claimed = true
    thanks.value = item.name
    form.note = ''
    picking.value = null
  } catch (e) {
    toast.error(e)
    picking.value = null
    await load()
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-3xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
    <header class="flex items-center gap-2.5">
      <BrandMark class="size-9" />
      <BrandName class="text-xl" />
    </header>

    <div v-if="state === 'loading'" class="mt-20 flex justify-center" aria-label="Yükleniyor">
      <span class="size-8 animate-spin rounded-full border-3 border-rose-strong border-t-transparent" />
    </div>

    <div v-else-if="state !== 'ok'" class="mt-16 text-center">
      <div class="mx-auto flex size-20 items-center justify-center rounded-full bg-rose-soft text-4xl">🎁</div>
      <h1 class="page-title mt-4">{{ state === 'missing' ? 'Bu hediye listesi şu an açık değil' : 'Liste yüklenemedi' }}</h1>
      <p class="mt-2 text-muted">
        {{ state === 'missing' ? 'Link kapatılmış ya da yenilenmiş olabilir. Çiftten yeni link isteyin.' : 'Bağlantınızı kontrol edip sayfayı yenileyin.' }}
      </p>
    </div>

    <template v-else-if="data">
      <section class="mt-8 text-center">
        <p class="text-sm font-bold tracking-wide text-gold uppercase">Hediye listesi</p>
        <h1 class="page-title mt-2">{{ data.workspace.name }}</h1>
        <p v-if="data.workspace.wedding_date" class="mt-2 text-muted">
          {{ dateLong(data.workspace.wedding_date) }}
          <template v-if="days != null && days > 0"> · {{ days }} gün kaldı</template>
        </p>
        <div class="gold-rule mx-auto my-6 max-w-xs" />
        <p class="mx-auto max-w-md text-muted">
          Almak istediğiniz hediyeyi seçin; böylece aynı hediye iki kez alınmaz. Kimin neyi seçtiğini yalnızca çift görür.
        </p>
        <p v-if="total" class="mt-3 text-sm font-semibold">{{ open }} / {{ total }} hediye hâlâ seçilebilir</p>
      </section>

      <div v-if="thanks" class="card mt-6 flex items-start gap-3 border-sage/40 bg-sage/10 p-4" role="status">
        <AppIcon name="check" class="mt-0.5 shrink-0 text-sage" />
        <p class="flex-1"><strong>Teşekkürler! Seçiminiz kaydedildi 💐</strong><br /><span class="text-sm text-muted">“{{ thanks }}” artık başkaları tarafından seçilemez.</span></p>
        <button class="icon-btn -m-1" aria-label="Kapat" @click="thanks = null"><AppIcon name="close" :size="18" /></button>
      </div>

      <div v-if="!total" class="mt-10 text-center text-muted">Listede henüz hediye yok.</div>

      <section v-for="x in cats" :key="x.c.id" class="card mt-5 overflow-hidden">
        <header class="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <span class="text-2xl" aria-hidden="true">{{ x.c.icon }}</span>
          <h2 class="flex-1 text-lg font-semibold">{{ x.c.name }}</h2>
        </header>
        <ul class="divide-y divide-line">
          <li v-for="i in x.items" :key="i.id" class="flex items-center gap-3 px-5 py-3" :class="i.claimed && 'opacity-60'">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold" :class="i.claimed && 'text-muted'">
                {{ i.name }}<template v-if="i.quantity > 1"> <span class="font-normal text-muted">× {{ i.quantity }}</span></template>
              </span>
              <span v-if="i.price != null || (i.url && safeUrl(i.url))" class="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                <span v-if="i.price != null">{{ money(i.price, data.workspace.currency) }}</span>
                <a v-if="i.url && safeUrl(i.url)" :href="safeUrl(i.url)" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 font-semibold text-rose-strong">
                  Ürüne bak <AppIcon name="external" :size="14" />
                </a>
              </span>
            </span>
            <span v-if="i.claimed" class="badge shrink-0 bg-surface-2 text-muted"><AppIcon name="check" :size="14" /> Seçildi</span>
            <button v-else class="btn-primary shrink-0 px-3.5 py-2 text-sm" @click="pick(i)">
              <AppIcon name="gift" :size="16" /> <span class="hidden sm:inline">Bunu ben alıyorum</span><span class="sm:hidden">Ben alıyorum</span>
            </button>
          </li>
        </ul>
      </section>

      <p class="mt-10 text-center text-sm text-muted">
        Bu liste <RouterLink to="/hosgeldin" class="font-bold text-rose-strong">Ev’et</RouterLink> ile hazırlandı 💐
      </p>
    </template>

    <BottomSheet v-if="picking" :title="picking.name" :dismissible="!sending" @close="closeSheet">
      <form id="gift-form" class="space-y-4" @submit.prevent="confirm">
        <div>
          <label for="gift-name" class="field-label">Adınız</label>
          <input id="gift-name" v-model="form.name" class="input" maxlength="80" autocomplete="name" required placeholder="Örn. Zeynep Teyze" />
        </div>
        <div>
          <label for="gift-note" class="field-label">Notunuz (isteğe bağlı)</label>
          <textarea id="gift-note" v-model="form.note" class="input min-h-24" maxlength="1000" placeholder="Çifte iletmek istediğiniz bir not" />
          <p class="mt-1 text-xs text-muted">Adınızı ve notunuzu yalnızca çift görür.</p>
        </div>
      </form>
      <template #footer>
        <div class="flex gap-2">
          <button type="button" class="btn-ghost flex-1" :disabled="sending" @click="closeSheet">Vazgeç</button>
          <button type="submit" form="gift-form" class="btn-primary flex-1" :disabled="!canSend">
            <span v-if="sending" class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Seçimi onayla
          </button>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
