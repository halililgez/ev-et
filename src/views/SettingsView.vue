<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import InvitePanel from '@/components/InvitePanel.vue'
import SegmentedPicker from '@/components/SegmentedPicker.vue'
import { useWorkspace } from '@/stores/workspace'
import { useSession } from '@/stores/session'
import { useUi } from '@/stores/ui'
import { useToast } from '@/stores/toast'
import { useShare } from '@/composables/useShare'
import { TEMPLATE, templateFor } from '@/data/template'
import { downloadFile, itemsToCsv, slug } from '@/lib/csv'
import { SIDE, SIDE_ORDER } from '@/lib/labels'
import { normalize } from '@/lib/filter'
import type { Backup, Side } from '@/types'
import DatePicker from '@/components/DatePicker.vue'
import PasswordInput from '@/components/PasswordInput.vue'

const ws = useWorkspace()
const session = useSession()
const ui = useUi()
const toast = useToast()
const router = useRouter()
const route = useRoute()
const { copy, share } = useShare()

const info = reactive({ name: '', wedding_date: '' })
const profile = reactive({ name: '', side: 'shared' as Side })
function syncForms() {
  info.name = ws.workspace?.name ?? ''
  info.wedding_date = ws.workspace?.wedding_date ?? ''
  profile.name = ws.me?.display_name || session.user?.display_name || ''
  profile.side = ws.me?.side ?? 'shared'
}
watch(() => ws.workspace?.id, syncForms, { immediate: true })

/** Şifre sıfırlama e-postasındaki bağlantıdan gelindi mi? */
const recovering = ref(route.query.sifre === 'yenile')
const newPassword = ref('')
const passTried = ref(false)
const passBusy = ref(false)
const newPassError = computed(() => (passTried.value && newPassword.value.length < 6 ? 'Şifre en az 6 karakter olmalı.' : ''))

async function savePassword() {
  passTried.value = true
  if (newPassError.value) return document.getElementById('st-pass')?.focus()
  passBusy.value = true
  try {
    await session.r().updatePassword(newPassword.value)
    newPassword.value = ''
    passTried.value = false
    recovering.value = false
    if (route.query.sifre) router.replace({ query: {} })
    toast.success('Şifreniz güncellendi')
  } catch (e) {
    toast.error(e)
  } finally {
    passBusy.value = false
  }
}

onMounted(() => {
  // Oturum bağlantıları "#access_token=…" gibi karma taşıyabilir; yalnızca bölüm kimliklerine kaydır
  const target = recovering.value ? '#sifre' : /^#[\w-]+$/.test(route.hash) ? route.hash : ''
  if (target) setTimeout(() => document.querySelector(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  if (recovering.value) setTimeout(() => document.getElementById('st-pass')?.focus({ preventScroll: true }), 400)
})

const shareUrl = computed(() => (ws.workspace ? `${location.origin}/paylas/${ws.workspace.share_token}` : ''))
const giftUrl = computed(() => (ws.workspace ? `${location.origin}/hediye/${ws.workspace.gift_token}` : ''))
const giftCount = computed(() => ws.items.filter((i) => i.gift_listed).length)
const fileInput = ref<HTMLInputElement | null>(null)
const busy = ref(false)

// Şablondan henüz eklenmemiş kategoriler
const existingNames = computed(() => new Set(ws.categories.map((c) => normalize(c.name))))
const missingTemplates = computed(() => TEMPLATE.filter((t) => !existingNames.value.has(normalize(t.name))))
const pickedTemplates = ref<string[]>([])

async function saveInfo() {
  await ws.updateWorkspace({ name: info.name.trim() || 'Çeyizimiz', wedding_date: info.wedding_date || null })
  toast.success('Kaydedildi')
}

async function saveProfile() {
  try {
    const name = profile.name.trim()
    if (name && name !== session.user?.display_name) await session.rename(name)
    await ws.updateMe({ display_name: name || ws.me?.display_name || '', side: profile.side })
    toast.success('Profil güncellendi')
  } catch (e) {
    toast.error(e)
  }
}

async function toggleShare(on: boolean) {
  await ws.updateWorkspace({ share_enabled: on })
}

async function resetShare() {
  const ok = await ui.confirm({ title: 'Paylaşım bağlantısı yenilensin mi?', message: 'Eski bağlantı artık çalışmayacak.', confirmLabel: 'Yenile' })
  if (!ok) return
  try {
    await ws.regenerateShare()
    toast.success('Yeni bağlantı oluşturuldu')
  } catch (e) {
    toast.error(e)
  }
}

async function resetGift() {
  const ok = await ui.confirm({ title: 'Hediye linki yenilensin mi?', message: 'Eski link artık çalışmayacak. Seçilmiş hediyeler korunur.', confirmLabel: 'Yenile' })
  if (!ok) return
  try {
    await ws.regenerateGift()
    toast.success('Yeni link oluşturuldu')
  } catch (e) {
    toast.error(e)
  }
}

async function resetInvite() {
  try {
    await ws.regenerateInvite()
    toast.success('Yeni davet kodu oluşturuldu')
  } catch (e) {
    toast.error(e)
  }
}

async function removeMember(userId: string, name: string) {
  const ok = await ui.confirm({
    title: `${name || 'Üye'} listeden çıkarılsın mı?`,
    message: 'Listeye erişimi hemen kapanır. Davet kodu da yenilenir; eski bağlantı artık çalışmaz. Liste içeriği silinmez.',
    confirmLabel: 'Çıkar',
    danger: true,
  })
  if (!ok) return
  try {
    await ws.removeMember(userId)
    toast.success(`${name || 'Üye'} listeden çıkarıldı`)
  } catch (e) {
    toast.error(e)
  }
}

async function addTemplates() {
  if (!pickedTemplates.value.length) return
  busy.value = true
  try {
    await ws.addTemplate(templateFor(pickedTemplates.value))
    toast.success(`${pickedTemplates.value.length} kategori eklendi`)
    pickedTemplates.value = []
  } catch (e) {
    toast.error(e)
  } finally {
    busy.value = false
  }
}

function exportCsv() {
  const csv = itemsToCsv(ws.sortedCategories, ws.items, ws.offers)
  downloadFile(`${slug(ws.workspace?.name ?? 'ceyiz')}.csv`, csv, 'text/csv;charset=utf-8')
}

async function exportJson() {
  try {
    const b = await session.r().exportBackup(ws.workspace!.id)
    downloadFile(`${slug(ws.workspace?.name ?? 'ceyiz')}-yedek-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b, null, 2), 'application/json')
    if (session.mode === 'local') toast.push('Not: Fotoğraflar yedeğe dahil değildir.')
  } catch (e) {
    toast.error(e)
  }
}

async function importJson(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const backup = JSON.parse(await file.text()) as Backup
    const ok = await ui.confirm({
      title: 'Yedek geri yüklensin mi?',
      message: `“${backup.workspace?.name ?? 'Yedek'}” yeni bir çeyiz alanı olarak eklenecek. Mevcut listeniz değişmez.`,
      confirmLabel: 'Geri yükle',
    })
    if (!ok) return
    const w = await session.r().importBackup(backup)
    await ws.refreshList()
    await ws.open(w.id)
    toast.success('Yedek geri yüklendi')
    router.push('/')
  } catch (err) {
    toast.error(err instanceof SyntaxError ? 'Dosya okunamadı. Geçerli bir Ev’et yedeği seçin.' : err)
  }
}

async function switchTo(id: string) {
  await ws.open(id)
  syncForms()
  router.push('/')
}

async function removeWorkspace() {
  const owner = ws.isOwner
  const ok = await ui.confirm({
    title: owner ? 'Çeyiz alanı silinsin mi?' : 'Bu alandan ayrılmak istiyor musunuz?',
    message: owner
      ? `“${ws.workspace?.name}” içindeki tüm kategori, ürün, fotoğraf, teklif ve yorumlar kalıcı olarak silinecek. Eşiniz de erişimini kaybedecek. Bu işlem geri alınamaz.`
      : 'Listeye bir daha erişmek için yeni davet gerekir.',
    confirmLabel: owner ? 'Kalıcı olarak sil' : 'Ayrıl',
    danger: true,
  })
  if (!ok) return
  try {
    await ws.removeWorkspace()
    router.replace('/')
  } catch (e) {
    toast.error(e)
  }
}

async function signOut() {
  if (session.mode === 'local') {
    const ok = await ui.confirm({
      title: 'Çıkış yapılsın mı?',
      message: 'Verileriniz bu cihazda kalır; tekrar “Başla” dediğinizde kaldığınız yerden devam edersiniz.',
      confirmLabel: 'Çıkış yap',
    })
    if (!ok) return
  }
  await session.signOut()
  ws.reset()
  router.replace('/hosgeldin')
}

const sideOptions = SIDE_ORDER.map((v) => ({ value: v, label: SIDE[v].label }))
</script>

<template>
  <div class="page max-w-3xl">
    <h1 class="page-title">Ayarlar</h1>

    <!-- Alan bilgileri -->
    <section class="card mt-5 p-5">
      <h2 class="text-lg font-semibold">Çeyiz alanı</h2>
      <form novalidate class="mt-4 grid gap-4 sm:grid-cols-[1fr_16rem]" @submit.prevent="saveInfo">
        <div>
          <label for="st-name" class="field-label">Liste adı</label>
          <input id="st-name" v-model="info.name" class="input" maxlength="120" />
        </div>
        <div>
          <label for="st-date" class="field-label">Düğün tarihi</label>
          <DatePicker id="st-date" v-model="info.wedding_date" placeholder="Henüz belli değil" countdown-label="Düğüne" />
        </div>
        <div class="sm:col-span-2">
          <button class="btn-primary">Kaydet</button>
        </div>
      </form>
    </section>

    <!-- Profil -->
    <section class="card mt-3 p-5">
      <h2 class="text-lg font-semibold">Profilim</h2>
      <p v-if="session.user?.email" class="text-sm text-muted">{{ session.user.email }}</p>
      <form novalidate class="mt-4 space-y-4" @submit.prevent="saveProfile">
        <div>
          <label for="st-me" class="field-label">Adım</label>
          <input id="st-me" v-model="profile.name" class="input" maxlength="60" />
        </div>
        <div>
          <span class="field-label">Tarafım</span>
          <SegmentedPicker v-model="profile.side" :options="sideOptions" label="Tarafım" />
          <p class="mt-1.5 text-xs text-muted">Yeni eklediğiniz ürünler varsayılan olarak bu tarafa yazılır.</p>
        </div>
        <button class="btn-primary">Kaydet</button>
      </form>
    </section>

    <!-- Şifre (yalnızca hesapla girişte) -->
    <section v-if="session.mode === 'supabase'" id="sifre" class="card mt-3 scroll-mt-6 p-5" :class="recovering && 'border-rose-strong ring-4 ring-rose/20'">
      <h2 class="text-lg font-semibold">{{ recovering ? 'Yeni şifrenizi belirleyin' : 'Şifre' }}</h2>
      <p v-if="recovering" class="mt-1 text-sm text-muted">Sıfırlama bağlantısıyla giriş yaptınız. Hesabınızı korumak için şimdi yeni bir şifre seçin.</p>
      <form novalidate class="mt-4 flex flex-wrap items-start gap-3" @submit.prevent="savePassword">
        <div class="min-w-56 flex-1">
          <label for="st-pass" class="field-label">Yeni şifre</label>
          <PasswordInput id="st-pass" v-model="newPassword" autocomplete="new-password" :invalid="!!newPassError" describedby="st-pass-err" />
          <p v-if="newPassError" id="st-pass-err" class="mt-1 text-sm text-danger">{{ newPassError }}</p>
          <p v-else class="mt-1 text-xs text-muted">En az 6 karakter.</p>
        </div>
        <button class="btn-primary mt-7" :disabled="passBusy">{{ passBusy ? 'Kaydediliyor…' : 'Şifreyi değiştir' }}</button>
      </form>
    </section>

    <!-- Üyeler & davet -->
    <section class="mt-3 space-y-3">
      <div v-if="session.mode === 'supabase'" class="card p-5">
        <h2 class="text-lg font-semibold">Üyeler</h2>
        <ul class="mt-3 divide-y divide-line">
          <li v-for="m in ws.members" :key="m.user_id" class="flex items-center gap-3 py-2.5">
            <span class="flex size-9 items-center justify-center rounded-full bg-rose-soft font-bold text-rose-strong">{{ (m.display_name || '?').charAt(0).toLocaleUpperCase('tr-TR') }}</span>
            <span class="flex-1">
              <span class="font-semibold">{{ m.display_name || 'İsimsiz' }}</span>
              <span v-if="m.user_id === session.user?.id" class="text-muted"> (siz)</span>
              <span v-if="m.side" class="block text-xs text-muted">{{ SIDE[m.side].label }}</span>
            </span>
            <span v-if="m.role === 'owner'" class="badge bg-gold-soft text-gold">Sahip</span>
            <button
              v-else-if="ws.isOwner"
              type="button"
              class="icon-btn size-9 text-muted hover:text-danger"
              :aria-label="`${m.display_name || 'Üyeyi'} listeden çıkar`"
              @click="removeMember(m.user_id, m.display_name)"
            >
              <AppIcon name="trash" :size="16" />
            </button>
          </li>
        </ul>
        <p class="mt-2 text-xs text-muted">Bir listede en fazla iki kişi olabilir. Aile ve arkadaşlarınız için aşağıdaki salt okunur paylaşım bağlantısını kullanın.</p>
        <button v-if="ws.isOwner && !ws.isFull" class="mt-2 text-sm font-semibold text-muted hover:text-ink" @click="resetInvite">
          <AppIcon name="refresh" :size="14" class="inline" /> Davet kodunu yenile
        </button>
      </div>
      <InvitePanel />
    </section>

    <!-- Paylaşım -->
    <section id="paylasim" class="card mt-3 scroll-mt-6 p-5">
      <h2 class="text-lg font-semibold">Aileyle paylaş</h2>
      <p class="mt-1 text-sm text-muted">Giriş gerektirmeyen, salt-okunur bir bağlantı. Aileniz neyin alındığını görür, hiçbir şeyi değiştiremez.</p>
      <label class="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
        <span class="font-semibold">Paylaşım bağlantısı açık</span>
        <input type="checkbox" class="switch" role="switch" :checked="ws.workspace?.share_enabled" @change="toggleShare(($event.target as HTMLInputElement).checked)" />
      </label>
      <template v-if="ws.workspace?.share_enabled">
        <label class="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
          <span class="font-semibold">Fiyatları göster</span>
          <input
            type="checkbox"
            class="switch" role="switch"
            :checked="ws.workspace?.share_show_prices"
            @change="ws.updateWorkspace({ share_show_prices: ($event.target as HTMLInputElement).checked })"
          />
        </label>
        <div class="mt-3 flex items-center gap-2 rounded-2xl border border-line px-4 py-2">
          <span class="min-w-0 flex-1 truncate font-mono text-sm text-muted">{{ shareUrl }}</span>
          <button class="icon-btn" aria-label="Bağlantıyı kopyala" @click="copy(shareUrl, 'Bağlantı kopyalandı')"><AppIcon name="copy" :size="20" /></button>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <button class="btn-primary" @click="share({ title: ws.workspace?.name ?? 'Çeyiz listemiz', text: 'Çeyiz listemize göz atın 💐', url: shareUrl })">
            <AppIcon name="share" :size="18" /> Paylaş
          </button>
          <RouterLink :to="`/paylas/${ws.workspace.share_token}`" class="btn-outline"><AppIcon name="eye" :size="18" /> Önizle</RouterLink>
          <button class="btn-ghost" @click="resetShare"><AppIcon name="refresh" :size="18" /> Yenile</button>
        </div>
        <p v-if="session.mode === 'local'" class="mt-3 text-xs text-muted">
          Bu cihaz modunda bağlantı yalnızca bu tarayıcıda açılır. Başka cihazlarla paylaşmak için bulut senkronu gerekir; o zamana kadar Excel/PDF dışa aktarmayı kullanın.
        </p>
      </template>
    </section>

    <!-- Hediye listesi -->
    <section id="hediye" class="card mt-3 scroll-mt-6 p-5">
      <h2 class="text-lg font-semibold">Hediye listesi</h2>
      <p class="mt-1 text-sm text-muted">Misafirleriniz linkten hediye seçer; kimin seçtiğini ve notları yalnızca siz görürsünüz.</p>
      <p class="mt-3 flex items-center gap-2 text-sm">
        <AppIcon name="gift" :size="18" class="text-rose-strong" />
        <span v-if="giftCount">Listede <strong>{{ giftCount }}</strong> ürün var.</span>
        <span v-else class="text-muted">Ürün düzenleme ekranından ‘Hediye listesinde göster’i açın.</span>
      </p>
      <label class="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
        <span class="font-semibold">Hediye linkini aç</span>
        <input type="checkbox" class="switch" role="switch" :checked="ws.workspace?.gift_enabled" @change="ws.updateWorkspace({ gift_enabled: ($event.target as HTMLInputElement).checked })" />
      </label>
      <template v-if="ws.workspace?.gift_enabled">
        <label class="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
          <span class="font-semibold">Fiyatları göster</span>
          <input
            type="checkbox"
            class="switch" role="switch"
            :checked="ws.workspace?.gift_show_prices"
            @change="ws.updateWorkspace({ gift_show_prices: ($event.target as HTMLInputElement).checked })"
          />
        </label>
        <div class="mt-3 flex items-center gap-2 rounded-2xl border border-line px-4 py-2">
          <span class="min-w-0 flex-1 truncate font-mono text-sm text-muted">{{ giftUrl }}</span>
          <button class="icon-btn" aria-label="Hediye linkini kopyala" @click="copy(giftUrl, 'Link kopyalandı')"><AppIcon name="copy" :size="20" /></button>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <button class="btn-primary" @click="share({ title: ws.workspace?.name ?? 'Hediye listemiz', text: 'Hediye listemizden dilediğinizi seçebilirsiniz 🎁', url: giftUrl })">
            <AppIcon name="share" :size="18" /> Paylaş
          </button>
          <RouterLink :to="`/hediye/${ws.workspace.gift_token}`" class="btn-outline"><AppIcon name="eye" :size="18" /> Önizle</RouterLink>
          <button class="btn-ghost" @click="resetGift"><AppIcon name="refresh" :size="18" /> Yenile</button>
        </div>
        <p v-if="session.mode === 'local'" class="mt-3 text-xs text-muted">
          Bu cihaz modunda link yalnızca bu tarayıcıda açılır. Misafirlerle paylaşmak için bulut hesabı gerekir.
        </p>
      </template>
      <RouterLink to="/hediyeler" class="btn-outline mt-3"><AppIcon name="gift" :size="18" /> Hediyeleri gör</RouterLink>
    </section>

    <!-- Şablon -->
    <section id="sablon" class="card mt-3 scroll-mt-6 p-5">
      <h2 class="text-lg font-semibold">Hazır şablondan ekle</h2>
      <p v-if="!missingTemplates.length" class="mt-1 text-sm text-muted">Tüm şablon kategorileri listenizde var. ✨</p>
      <template v-else>
        <p class="mt-1 text-sm text-muted">Listenizde olmayan kategorileri ürünleriyle birlikte ekleyin.</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            v-for="t in missingTemplates"
            :key="t.key"
            class="chip"
            :aria-pressed="pickedTemplates.includes(t.key)"
            @click="pickedTemplates = pickedTemplates.includes(t.key) ? pickedTemplates.filter((k) => k !== t.key) : [...pickedTemplates, t.key]"
          >
            {{ t.icon }} {{ t.name }} <span class="text-xs opacity-70">{{ t.items.length }}</span>
          </button>
        </div>
        <button class="btn-primary mt-4" :disabled="!pickedTemplates.length || busy" @click="addTemplates">Seçilenleri ekle</button>
      </template>
    </section>

    <!-- Dışa aktar -->
    <section class="card mt-3 p-5">
      <h2 class="text-lg font-semibold">Dışa aktar & yedekle</h2>
      <div class="mt-4 grid gap-2 sm:grid-cols-2">
        <button class="btn-outline justify-start" @click="exportCsv"><AppIcon name="download" :size="18" /> Excel (CSV) indir</button>
        <RouterLink to="/yazdir" class="btn-outline justify-start"><AppIcon name="printer" :size="18" /> Yazdır / PDF</RouterLink>
        <button class="btn-outline justify-start" @click="exportJson"><AppIcon name="download" :size="18" /> Yedek al (JSON)</button>
        <button class="btn-outline justify-start" @click="fileInput?.click()"><AppIcon name="upload" :size="18" /> Yedekten geri yükle</button>
        <input ref="fileInput" type="file" accept="application/json,.json" class="hidden" @change="importJson" />
      </div>
    </section>

    <!-- Görünüm -->
    <section class="card mt-3 p-5">
      <h2 class="text-lg font-semibold">Görünüm</h2>
      <label class="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 py-3">
        <span class="flex items-center gap-2 font-semibold"><AppIcon :name="ui.dark ? 'moon' : 'sun'" :size="18" /> Koyu tema</span>
        <input type="checkbox" class="switch" role="switch" :checked="ui.dark" @change="ui.toggleDark(($event.target as HTMLInputElement).checked)" />
      </label>
      <p class="mt-3 flex items-center gap-1.5 text-sm text-muted">
        <AppIcon :name="session.mode === 'local' ? 'device' : 'cloud'" :size="16" />
        {{ session.mode === 'local' ? 'Veriler bu cihazda (tarayıcıda) saklanıyor.' : 'Veriler bulutta güvenle saklanıyor ve eşitleniyor.' }}
      </p>
    </section>

    <!-- Alanlar -->
    <section class="card mt-3 p-5">
      <h2 class="text-lg font-semibold">Çeyiz alanlarım</h2>
      <ul class="mt-3 space-y-1">
        <li v-for="w in ws.list" :key="w.id">
          <button
            class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2"
            :class="w.id === ws.workspace?.id && 'bg-rose-soft'"
            :aria-current="w.id === ws.workspace?.id"
            @click="w.id !== ws.workspace?.id && switchTo(w.id)"
          >
            <AppIcon name="heart" :size="18" class="text-rose-strong" />
            <span class="flex-1 font-semibold">{{ w.name }}</span>
            <AppIcon v-if="w.id === ws.workspace?.id" name="check" :size="18" class="text-rose-strong" />
          </button>
        </li>
      </ul>
      <RouterLink to="/kurulum" class="btn-ghost mt-2"><AppIcon name="plus" :size="18" /> Yeni çeyiz alanı</RouterLink>
    </section>

    <section class="mt-6 flex flex-wrap gap-2">
      <button class="btn-outline" @click="signOut"><AppIcon name="logout" :size="18" /> Çıkış yap</button>
      <button class="btn-danger" @click="removeWorkspace"><AppIcon name="trash" :size="18" /> {{ ws.isOwner ? 'Çeyiz alanını sil' : 'Alandan ayrıl' }}</button>
    </section>
  </div>
</template>
