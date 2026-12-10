<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import SegmentedPicker from '@/components/SegmentedPicker.vue'
import { useSession } from '@/stores/session'
import { useWorkspace } from '@/stores/workspace'
import { useToast } from '@/stores/toast'
import type { Side } from '@/types'

const route = useRoute()
const router = useRouter()
const session = useSession()
const ws = useWorkspace()
const toast = useToast()

const code = computed(() => String(route.params.code).toUpperCase())
const name = ref(session.user?.display_name ?? '')
const side = ref<Side>('groom')
const busy = ref(false)

async function join() {
  busy.value = true
  try {
    await ws.join(code.value, name.value.trim() || session.user?.display_name || '', side.value)
    toast.success('Listeye katıldınız 💞')
    router.replace('/')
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
  <div class="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
    <div class="card p-6 text-center md:p-8">
      <BrandMark class="mx-auto size-16" />
      <h1 class="page-title mt-4">Çeyiz listesine davetlisiniz</h1>
      <p class="mt-2 text-muted">Davet kodu: <strong class="font-mono tracking-widest text-ink">{{ code }}</strong></p>

      <template v-if="!session.signedIn">
        <p class="mt-6 text-sm text-muted">Katılmak için önce giriş yapın veya ücretsiz hesap oluşturun.</p>
        <RouterLink :to="{ name: 'welcome', query: { next: route.fullPath } }" class="btn-primary mt-4 w-full">Giriş yap / Kayıt ol</RouterLink>
      </template>

      <template v-else-if="session.mode === 'local'">
        <p class="mt-6 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-muted">
          Bu uygulama şu an “bu cihazda” modunda çalışıyor. Eşinizin listesine katılmak için bulut senkronu açık bir Ev’et adresi gerekir.
        </p>
        <RouterLink to="/" class="btn-outline mt-4 w-full">Ana sayfaya dön</RouterLink>
      </template>

      <form novalidate v-else class="mt-6 space-y-4 text-left" @submit.prevent="join">
        <div>
          <label for="j-name" class="field-label">Adınız</label>
          <input id="j-name" v-model="name" class="input" autocomplete="given-name" />
        </div>
        <div>
          <span class="field-label">Siz kimsiniz?</span>
          <SegmentedPicker v-model="side" :options="sideOptions" label="Taraf" />
        </div>
        <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Katılınıyor…' : 'Listeye katıl' }}</button>
      </form>
    </div>
  </div>
</template>
