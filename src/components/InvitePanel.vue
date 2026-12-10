<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { useWorkspace } from '@/stores/workspace'
import { useSession } from '@/stores/session'
import { useShare } from '@/composables/useShare'

const ws = useWorkspace()
const session = useSession()
const { copy, share, canShare } = useShare()
const link = computed(() => (ws.workspace ? `${location.origin}/katil/${ws.workspace.invite_code}` : ''))
const isCloud = computed(() => session.mode === 'supabase')

function invite() {
  share({
    title: 'Ev’et davetiyesi',
    text: `${ws.workspace?.name} listesine katıl! Davet kodu: ${ws.workspace?.invite_code}`,
    url: link.value,
  })
}
</script>

<template>
  <div class="card p-5">
    <template v-if="isCloud && ws.isFull">
      <p class="flex items-center gap-2 font-bold"><AppIcon name="users" :size="20" class="text-rose-strong" /> Listeniz tamam</p>
      <p class="mt-1 text-sm text-muted">
        <template v-if="ws.partner">{{ ws.partner.display_name || 'Eşiniz' }} ile birlikte düzenliyorsunuz.</template>
        Bir listede en fazla iki kişi olabileceği için davet bağlantısı artık çalışmıyor. Ailenize göstermek için Ayarlar'daki salt okunur paylaşım bağlantısını kullanın.
      </p>
    </template>
    <template v-else-if="isCloud">
      <p class="flex items-center gap-2 font-bold"><AppIcon name="users" :size="20" class="text-rose-strong" /> Eşinizi davet edin</p>
      <p class="mt-1 text-sm text-muted">Bu bağlantıyı gönderin; eşiniz hesap açınca listeye otomatik katılır.</p>
      <div class="mt-4 flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
        <div>
          <p class="text-xs font-bold tracking-wide text-muted uppercase">Davet kodu</p>
          <p class="font-mono text-2xl font-bold tracking-[0.2em]">{{ ws.workspace?.invite_code }}</p>
        </div>
        <button class="icon-btn" aria-label="Davet kodunu kopyala" @click="copy(ws.workspace?.invite_code ?? '', 'Kod kopyalandı')">
          <AppIcon name="copy" />
        </button>
      </div>
      <div class="mt-3 flex gap-2">
        <button class="btn-primary flex-1" @click="invite"><AppIcon name="share" :size="18" /> {{ canShare ? 'Davet gönder' : 'Bağlantıyı kopyala' }}</button>
      </div>
    </template>
    <template v-else>
      <p class="flex items-center gap-2 font-bold"><AppIcon name="device" :size="20" class="text-gold" /> Bu cihazda çalışıyorsunuz</p>
      <p class="mt-1 text-sm text-muted">
        Eşinizle farklı telefonlardan aynı listeyi düzenlemek için bulut senkronu gerekir (kurulumu README'de). O zamana kadar listeyi
        <strong>Ayarlar → Paylaşım</strong> bölümünden dışa aktarıp gönderebilirsiniz.
      </p>
    </template>
  </div>
</template>
