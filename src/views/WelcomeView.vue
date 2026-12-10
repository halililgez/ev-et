<script setup lang="ts">
import BrandName from '@/components/BrandName.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import AppIcon from '@/components/AppIcon.vue'
import PasswordInput from '@/components/PasswordInput.vue'
import { useSession } from '@/stores/session'
import { useToast } from '@/stores/toast'

const session = useSession()
const toast = useToast()
const router = useRouter()
const route = useRoute()

type Tab = 'signin' | 'signup' | 'magic'
const tab = ref<Tab>('signup')
const email = ref('')
const password = ref('')
const name = ref('')
const busy = ref(false)
const sentTo = ref('')
const isCloud = computed(() => session.mode === 'supabase')
/** Hatalar yalnızca gönderme denemesinden sonra gösterilir */
const tried = ref(false)
watch(tab, () => (tried.value = false))
const emailError = computed(() => {
  if (!tried.value) return ''
  const v = email.value.trim()
  if (!v) return 'E-posta adresinizi yazın.'
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Geçerli bir e-posta adresi yazın (ör. ayse@ornek.com).'
})
const passError = computed(() => {
  if (!tried.value || tab.value === 'magic') return ''
  if (!password.value) return 'Şifrenizi yazın.'
  return tab.value === 'signup' && password.value.length < 6 ? 'Şifre en az 6 karakter olmalı.' : ''
})
const next = computed(() => (typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : '/'))

async function go() {
  await router.replace(next.value)
}

async function guest() {
  busy.value = true
  try {
    await session.startGuest(name.value || 'Ben')
    await go()
  } catch (e) {
    toast.error(e)
  } finally {
    busy.value = false
  }
}

async function google() {
  busy.value = true
  try {
    await session.r().signInWithGoogle(location.origin + next.value)
  } catch (e) {
    toast.error(e)
    busy.value = false
  }
}

async function submit() {
  tried.value = true
  if (emailError.value || passError.value) {
    document.getElementById(emailError.value ? 'w-email' : 'w-pass')?.focus()
    return
  }
  busy.value = true
  try {
    if (tab.value === 'signin') {
      await session.signIn(email.value, password.value)
      await go()
    } else if (tab.value === 'signup') {
      const res = await session.signUp(email.value, password.value, name.value || email.value.split('@')[0])
      if (res.needsConfirmation) sentTo.value = email.value
      else await go()
    } else {
      await session.r().signInWithMagicLink(email.value.trim())
      sentTo.value = email.value
    }
  } catch (e) {
    toast.error(e)
  } finally {
    busy.value = false
  }
}

async function forgot() {
  if (!email.value.trim()) return toast.push('Önce e-posta adresinizi yazın.')
  try {
    await session.r().resetPassword(email.value.trim())
    toast.success('Şifre sıfırlama bağlantısı e-postanıza gönderildi.')
  } catch (e) {
    toast.error(e)
  }
}

const features = [
  { icon: '🗂️', title: 'Hazır çeyiz listesi', text: 'Mutfaktan yatak odasına hazır listeyle 5 dakikada başlayın.' },
  { icon: '📸', title: 'Fotoğraf, link, not', text: 'Mağazada gördüğünüzü 20 saniyede ekleyin, fiyatları karşılaştırın.' },
  { icon: '💰', title: 'Bütçe tek bakışta', text: 'Harcanan, planlanan, kalan — hangi kategori aşıyor hemen görün.' },
  { icon: '💞', title: 'Eşinizle birlikte', text: 'Aynı listeyi iki telefondan düzenleyin, aileyle paylaşın.' },
]
</script>

<template>
  <div class="min-h-dvh md:grid md:grid-cols-[1.1fr_1fr] md:grid-rows-2">
    <section class="relative overflow-hidden px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-6 md:col-start-1 md:row-start-1 md:flex md:flex-col md:justify-end md:px-14 md:pb-0">
      <div class="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-rose-soft blur-3xl opacity-80" aria-hidden="true" />
      <div class="relative">
        <div class="flex items-center gap-2.5 md:gap-3">
          <BrandMark class="size-10 md:size-12" />
          <BrandName class="text-2xl md:text-3xl" />
        </div>
        <h1 class="mt-6 text-[2rem] leading-[1.1] font-semibold md:mt-8 md:text-6xl md:leading-[1.08]">
          Çeyiziniz,<br />
          <em class="text-rose-strong not-italic">kolayca</em> planlı.
        </h1>
        <p class="mt-3 max-w-md text-muted md:mt-4 md:text-lg">Alınacakları, alınanları, fiyatları ve bütçenizi eşinizle tek bir zarif listede toplayın.</p>
      </div>
    </section>

    <section class="flex items-start justify-center px-4 pb-10 md:col-start-2 md:row-span-2 md:row-start-1 md:items-center md:px-10 md:py-10">
      <div class="card w-full max-w-md p-6 md:p-8">
        <template v-if="sentTo">
          <div class="text-center">
            <div class="mx-auto flex size-16 items-center justify-center rounded-full bg-sage/15 text-3xl">✉️</div>
            <h2 class="mt-4 text-2xl font-semibold">E-postanızı kontrol edin</h2>
            <p class="mt-2 text-muted">
              <strong class="text-ink">{{ sentTo }}</strong> adresine bir bağlantı gönderdik. Bağlantıya tıklayınca otomatik olarak giriş yapacaksınız.
            </p>
            <button class="btn-ghost mt-5" @click="sentTo = ''">Geri dön</button>
          </div>
        </template>

        <template v-else-if="isCloud">
          <h2 class="text-2xl font-semibold">{{ tab === 'signin' ? 'Tekrar hoş geldiniz' : tab === 'signup' ? 'Hesap oluşturun' : 'Şifresiz giriş' }}</h2>
          <button type="button" class="btn-outline mt-4 w-full justify-center gap-2.5" :disabled="busy" @click="google">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
              <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
            </svg>
            Google ile devam et
          </button>
          <div class="my-4 flex items-center gap-3 text-xs font-bold text-muted" aria-hidden="true">
            <span class="h-px flex-1 bg-line" /> veya e-postayla <span class="h-px flex-1 bg-line" />
          </div>
          <div class="grid grid-cols-3 gap-1 rounded-full bg-surface-2 p-1 text-sm font-bold" role="tablist">
            <button
              v-for="t in [
                { k: 'signup', l: 'Kayıt ol' },
                { k: 'signin', l: 'Giriş yap' },
                { k: 'magic', l: 'E-posta linki' },
              ] as const"
              :key="t.k"
              role="tab"
              :aria-selected="tab === t.k"
              class="rounded-full py-2 transition-colors"
              :class="tab === t.k ? 'bg-surface text-ink shadow-[var(--shadow-soft)]' : 'text-muted'"
              @click="tab = t.k"
            >
              {{ t.l }}
            </button>
          </div>
          <form novalidate class="mt-5 space-y-4" @submit.prevent="submit">
            <div v-if="tab === 'signup'">
              <label for="w-name" class="field-label">Adınız</label>
              <input id="w-name" v-model="name" class="input" autocomplete="given-name" placeholder="ör. Ayşe" />
            </div>
            <div>
              <label for="w-email" class="field-label">E-posta</label>
              <input
                id="w-email"
                v-model="email"
                class="input"
                type="email"
                autocomplete="email"
                inputmode="email"
                autocapitalize="off"
                spellcheck="false"
                :aria-invalid="!!emailError || undefined"
                aria-describedby="w-email-err"
              />
              <p v-if="emailError" id="w-email-err" class="mt-1 text-sm text-danger">{{ emailError }}</p>
            </div>
            <div v-if="tab !== 'magic'">
              <label for="w-pass" class="field-label">Şifre</label>
              <PasswordInput
                id="w-pass"
                v-model="password"
                :autocomplete="tab === 'signup' ? 'new-password' : 'current-password'"
                :invalid="!!passError"
                describedby="w-pass-err"
              />
              <p v-if="passError" id="w-pass-err" class="mt-1 text-sm text-danger">{{ passError }}</p>
              <p v-else-if="tab === 'signup'" class="mt-1 text-xs text-muted">En az 6 karakter.</p>
            </div>
            <button class="btn-primary w-full" :disabled="busy">
              {{ busy ? 'Bekleyin…' : tab === 'signin' ? 'Giriş yap' : tab === 'signup' ? 'Hesap oluştur' : 'Giriş bağlantısı gönder' }}
            </button>
            <button v-if="tab === 'signin'" type="button" class="w-full text-sm font-semibold text-muted hover:text-ink" @click="forgot">Şifremi unuttum</button>
          </form>
        </template>

        <template v-else>
          <h2 class="text-2xl font-semibold">Hemen başlayın</h2>
          <p class="mt-1 text-sm text-muted">Hesap gerekmez. Listeniz bu cihazda saklanır; istediğiniz zaman yedekleyip taşıyabilirsiniz.</p>
          <form novalidate class="mt-5 space-y-4" @submit.prevent="guest">
            <div>
              <label for="g-name" class="field-label">Adınız</label>
              <input id="g-name" v-model="name" class="input" autocomplete="given-name" placeholder="ör. Ayşe" autofocus />
            </div>
            <button class="btn-primary w-full" :disabled="busy">Başla <AppIcon name="chevron" :size="18" /></button>
          </form>
          <p class="mt-5 flex items-start gap-2 rounded-2xl bg-gold-soft px-4 py-3 text-xs text-muted">
            <AppIcon name="device" :size="16" class="mt-0.5 text-gold" />
            Eşinizle farklı telefonlardan ortak liste için bulut senkronu (Supabase) kurulduğunda hesapla giriş açılır.
          </p>
        </template>
        <p class="mt-5 text-center text-xs text-muted">
          Devam ederek <RouterLink to="/gizlilik" class="font-bold underline underline-offset-2 hover:text-ink">gizlilik politikasını</RouterLink> kabul etmiş olursunuz.
        </p>
      </div>
    </section>

    <section class="relative overflow-hidden px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] md:col-start-1 md:row-start-2 md:px-14 md:pt-0">
      <div class="pointer-events-none absolute -bottom-32 -left-20 size-72 rounded-full bg-gold-soft blur-3xl opacity-70" aria-hidden="true" />
      <div class="relative">
        <div class="gold-rule mb-6 max-w-md md:my-8" />
        <ul class="grid max-w-xl gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
          <li v-for="f in features" :key="f.title" class="flex gap-3">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-surface text-xl shadow-[var(--shadow-soft)]" aria-hidden="true">{{ f.icon }}</span>
            <div>
              <p class="font-bold">{{ f.title }}</p>
              <p class="text-sm text-muted">{{ f.text }}</p>
            </div>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
