<script setup lang="ts">
import BrandName from '@/components/BrandName.vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon, { type IconName } from './AppIcon.vue'
import BrandMark from './BrandMark.vue'
import { useUi } from '@/stores/ui'
import { useWorkspace } from '@/stores/workspace'
import { useSession } from '@/stores/session'
import { daysUntil } from '@/lib/format'

const route = useRoute()
const ui = useUi()
const ws = useWorkspace()
const session = useSession()

const links: Array<{ to: string; label: string; icon: IconName; match: (p: string) => boolean }> = [
  { to: '/', label: 'Özet', icon: 'home', match: (p) => p === '/' },
  { to: '/liste', label: 'Liste', icon: 'list', match: (p) => p.startsWith('/liste') || p.startsWith('/urun') },
  { to: '/butce', label: 'Bütçe', icon: 'wallet', match: (p) => p.startsWith('/butce') },
  { to: '/ayarlar', label: 'Ayarlar', icon: 'settings', match: (p) => p.startsWith('/ayarlar') },
]

const days = computed(() => daysUntil(ws.workspace?.wedding_date))
const currentCategory = computed(() => (route.name === 'category' ? String(route.params.id) : undefined))

function add() {
  ui.openItemEditor({ categoryId: currentCategory.value })
}
</script>

<template>
  <!-- Masaüstü: sol kenar çubuğu -->
  <aside class="hidden md:flex fixed inset-y-0 left-0 w-64 flex-col border-r border-line bg-surface/70 backdrop-blur px-4 py-6">
    <RouterLink to="/" class="flex items-center gap-2.5 px-2">
      <BrandMark class="size-9" />
      <BrandName class="text-2xl" />
    </RouterLink>
    <div class="mt-6 rounded-2xl bg-rose-soft/70 px-4 py-3">
      <p class="truncate font-serif text-[1.05rem] font-semibold" :title="ws.workspace?.name">{{ ws.workspace?.name }}</p>
      <p v-if="days != null" class="text-sm text-muted">
        <template v-if="days > 0">Düğüne <strong class="text-rose-strong">{{ days }}</strong> gün</template>
        <template v-else-if="days === 0">Bugün düğün günü! 💐</template>
        <template v-else>Mutluluklar dileriz 💍</template>
      </p>
    </div>
    <button class="btn-primary mt-5 w-full" @click="add"><AppIcon name="plus" :size="20" /> Ürün ekle</button>
    <nav class="mt-6 flex flex-col gap-1" aria-label="Ana menü">
      <RouterLink
        v-for="l in links"
        :key="l.to"
        :to="l.to"
        class="flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition-colors"
        :class="l.match(route.path) ? 'bg-rose-soft text-rose-strong' : 'text-muted hover:bg-surface-2 hover:text-ink'"
        :aria-current="l.match(route.path) ? 'page' : undefined"
      >
        <AppIcon :name="l.icon" :size="20" />{{ l.label }}
      </RouterLink>
    </nav>
    <div class="mt-auto space-y-2 px-2 text-xs text-muted">
      <p class="flex items-center gap-1.5">
        <AppIcon :name="session.mode === 'local' ? 'device' : 'cloud'" :size="14" />
        {{ session.mode === 'local' ? 'Bu cihazda saklanıyor' : 'Bulutta eşitleniyor' }}
      </p>
      <button class="flex items-center gap-1.5 hover:text-ink" @click="ui.toggleDark()">
        <AppIcon :name="ui.dark ? 'sun' : 'moon'" :size="14" /> {{ ui.dark ? 'Açık tema' : 'Koyu tema' }}
      </button>
    </div>
  </aside>

  <!-- Mobil: alt sekme çubuğu -->
  <nav
    class="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/92 backdrop-blur-lg safe-bottom"
    aria-label="Ana menü"
  >
    <div class="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5 pb-1.5">
      <template v-for="(l, i) in links" :key="l.to">
        <button
          v-if="i === 2"
          class="mx-auto -mt-6 flex size-14 items-center justify-center rounded-full bg-rose-strong text-white shadow-[var(--shadow-lift)] ring-4 ring-cream active:scale-95 transition-transform dark:text-[#2a1b1f]"
          aria-label="Ürün ekle"
          @click="add"
        >
          <AppIcon name="plus" :size="26" :stroke="2.2" />
        </button>
        <RouterLink
          :to="l.to"
          class="flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.7rem] font-bold transition-colors"
          :class="l.match(route.path) ? 'text-rose-strong' : 'text-muted'"
          :aria-current="l.match(route.path) ? 'page' : undefined"
        >
          <AppIcon :name="l.icon" :size="23" :stroke="l.match(route.path) ? 2.1 : 1.7" />
          {{ l.label }}
        </RouterLink>
      </template>
    </div>
  </nav>
</template>
