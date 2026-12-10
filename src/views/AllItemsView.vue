<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import ItemBrowser from '@/components/ItemBrowser.vue'
import { useWorkspace } from '@/stores/workspace'
import type { ItemFilter } from '@/lib/filter'

const route = useRoute()
const ws = useWorkspace()

/** Ana sayfadaki kısayollar için hazır filtreler (?f=sart) */
const initial = computed<Partial<ItemFilter>>(() => {
  if (route.query.f === 'sart') return { priorities: ['must'], statuses: ['todo', 'researching'] }
  return {}
})
</script>

<template>
  <div class="page">
    <RouterLink to="/liste" class="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink">
      <AppIcon name="back" :size="18" /> Kategoriler
    </RouterLink>
    <h1 class="page-title mt-2">Tüm ürünler</h1>
    <ItemBrowser :key="route.fullPath" class="mt-5" :source="ws.items" show-category search-placeholder="Tüm ürünlerde ara…" :initial="initial" />
  </div>
</template>
