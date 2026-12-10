<script setup lang="ts">
import BrandName from '@/components/BrandName.vue'
import { computed } from 'vue'
import BudgetRing from '@/components/BudgetRing.vue'
import ItemCard from '@/components/ItemCard.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import EmptyState from '@/components/EmptyState.vue'
import AppIcon from '@/components/AppIcon.vue'
import BrandMark from '@/components/BrandMark.vue'
import SavingsCard from '@/components/SavingsCard.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { useSession } from '@/stores/session'
import { daysUntil, dateLong, money, percent } from '@/lib/format'

const ws = useWorkspace()
const ui = useUi()
const session = useSession()

const cur = computed(() => ws.workspace?.currency)
const s = computed(() => ws.summary)
const days = computed(() => daysUntil(ws.workspace?.wedding_date))
const progress = computed(() => percent(s.value.doneCount, s.value.itemCount))
const mustTodo = computed(() =>
  ws.items
    .filter((i) => i.priority === 'must' && (i.status === 'todo' || i.status === 'researching'))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, 5),
)
const recent = computed(() => [...ws.items].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5))
const overCats = computed(() => ws.perCategory.filter((c) => c.overLimit))
const greeting = computed(() => {
  const h = new Date().getHours()
  return h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar'
})
const name = computed(() => ws.me?.display_name || session.user?.display_name || '')
const giftListed = computed(() => ws.items.filter((i) => i.gift_listed))
const giftClaimed = computed(() => giftListed.value.filter((i) => ws.claimFor(i.id)).length)
</script>

<template>
  <div class="page">
    <header class="flex items-center gap-3 md:hidden">
      <BrandMark class="size-9" />
      <BrandName class="text-xl" />
    </header>

    <section class="mt-5 md:mt-0">
      <p class="text-muted">{{ greeting }}{{ name ? `, ${name}` : '' }} ✨</p>
      <h1 class="page-title mt-1">{{ ws.workspace?.name }}</h1>
    </section>

    <!-- Geri sayım + ilerleme -->
    <section class="mt-5 grid gap-3 sm:grid-cols-2">
      <div class="card relative overflow-hidden p-5">
        <div class="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-rose-soft" aria-hidden="true" />
        <div class="relative">
          <p class="flex items-center gap-1.5 text-sm font-bold text-muted"><AppIcon name="calendar" :size="16" /> Düğün günü</p>
          <template v-if="days != null">
            <p class="mt-2 font-serif text-4xl font-semibold">
              <template v-if="days > 0">{{ days }} <span class="text-xl text-muted">gün kaldı</span></template>
              <template v-else-if="days === 0">Bugün! 💐</template>
              <template v-else>Evlendiniz 💍</template>
            </p>
            <p class="mt-1 text-sm text-muted">{{ dateLong(ws.workspace?.wedding_date) }}</p>
          </template>
          <template v-else>
            <p class="mt-2 text-muted">Tarihi henüz eklemediniz.</p>
            <RouterLink to="/ayarlar" class="mt-2 inline-block text-sm font-bold text-rose-strong">Tarih ekle →</RouterLink>
          </template>
        </div>
      </div>
      <div class="card p-5">
        <p class="flex items-center gap-1.5 text-sm font-bold text-muted"><AppIcon name="checkCircle" :size="16" /> Çeyiz ilerlemesi</p>
        <p class="mt-2 font-serif text-4xl font-semibold">%{{ progress }}</p>
        <p class="mt-1 text-sm text-muted">{{ s.doneCount }} / {{ s.itemCount }} ürün tamam</p>
        <ProgressBar class="mt-3" :value="s.doneCount" :max="s.itemCount" color="var(--c-sage)" label="Çeyiz ilerlemesi" />
      </div>
    </section>

    <!-- Bütçe özeti -->
    <RouterLink to="/butce" class="card mt-3 flex items-center gap-5 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
      <BudgetRing class="w-32 shrink-0 sm:w-40" :spent="s.spent" :planned="s.planned" :total="s.total" :currency="cur" />
      <dl class="grid flex-1 gap-2.5 text-sm">
        <div>
          <dt class="flex items-center gap-1.5 text-muted"><span class="size-2.5 rounded-full bg-rose-strong" />Harcanan</dt>
          <dd class="font-serif text-xl font-semibold">{{ money(s.spent, cur) }}</dd>
        </div>
        <div>
          <dt class="flex items-center gap-1.5 text-muted"><span class="size-2.5 rounded-full bg-gold/60" />Planlanan</dt>
          <dd class="font-serif text-xl font-semibold">{{ money(s.planned, cur) }}</dd>
        </div>
        <div v-if="s.total">
          <dt class="text-muted">Kalan</dt>
          <dd class="font-serif text-xl font-semibold" :class="s.remaining < 0 && 'text-danger'">{{ money(s.remaining, cur) }}</dd>
        </div>
        <div v-else>
          <dd class="text-sm font-bold text-rose-strong">Bütçe belirleyin →</dd>
        </div>
      </dl>
    </RouterLink>

    <SavingsCard class="mt-3" compact />

    <RouterLink v-if="giftListed.length" to="/hediyeler" class="card mt-3 flex items-center gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
      <span class="flex size-11 shrink-0 items-center justify-center rounded-full bg-rose-soft text-rose-strong"><AppIcon name="gift" :size="22" /></span>
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">Hediyeler</span>
        <span class="text-sm text-muted">{{ giftClaimed }} / {{ giftListed.length }} seçildi</span>
      </span>
      <AppIcon name="chevron" :size="18" class="text-muted" />
    </RouterLink>

    <div v-if="overCats.length" class="mt-3 flex items-start gap-3 rounded-[var(--radius-card)] border border-danger/30 bg-danger/8 p-4 text-sm" role="alert">
      <AppIcon name="alert" :size="20" class="mt-0.5 text-danger" />
      <p>
        <strong>Limit aşımı:</strong>
        {{ overCats.map((c) => `${c.category.icon} ${c.category.name}`).join(', ') }} kategorisinde planlanan harcama limiti geçiyor.
      </p>
    </div>

    <EmptyState v-if="!ws.items.length" class="mt-8" emoji="🛍️" title="Listeniz boş" text="İlk ürününüzü ekleyin ya da hazır şablonla başlayın.">
      <button class="btn-primary" @click="ui.openItemEditor()"><AppIcon name="plus" :size="18" /> Ürün ekle</button>
      <RouterLink to="/ayarlar#sablon" class="btn-outline">Hazır şablon ekle</RouterLink>
    </EmptyState>

    <div v-else class="mt-8 grid gap-8 lg:grid-cols-2">
      <section>
        <div class="mb-3 flex items-baseline justify-between">
          <h2 class="text-xl font-semibold">Öncelikli alınacaklar</h2>
          <RouterLink to="/urunler?f=sart" class="text-sm font-bold text-rose-strong">Tümü</RouterLink>
        </div>
        <div v-if="mustTodo.length" class="space-y-2">
          <ItemCard v-for="it in mustTodo" :key="it.id" :item="it" show-category />
        </div>
        <p v-else class="rounded-2xl bg-surface-2 px-4 py-5 text-center text-sm text-muted">
          “Şart” olarak işaretlenmiş alınacak ürün yok. 🎉
        </p>
      </section>
      <section>
        <h2 class="mb-3 text-xl font-semibold">Son hareketler</h2>
        <div class="space-y-2">
          <ItemCard v-for="it in recent" :key="it.id" :item="it" show-category />
        </div>
      </section>
    </div>
  </div>
</template>
