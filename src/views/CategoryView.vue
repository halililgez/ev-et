<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import ItemBrowser from '@/components/ItemBrowser.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import BulkAddSheet from '@/components/BulkAddSheet.vue'
import NotFoundView from './NotFoundView.vue'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import { money } from '@/lib/format'
import { useTitle } from '@/composables/useTitle'

const route = useRoute()
const ws = useWorkspace()
const ui = useUi()

const id = computed(() => String(route.params.id))
const category = computed(() => ws.categoryById(id.value))
const stats = computed(() => ws.perCategory.find((s) => s.category.id === id.value))
const cur = computed(() => ws.workspace?.currency)
useTitle(() => category.value?.name)
const bulkOpen = ref(false)

</script>

<template>
  <NotFoundView v-if="!category" />
  <div v-else class="page">
    <RouterLink to="/liste" class="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold text-muted hover:text-ink">
      <AppIcon name="back" :size="18" /> Liste
    </RouterLink>

    <header class="mt-2 flex items-center gap-3">
      <span class="flex size-14 shrink-0 items-center justify-center rounded-2xl text-3xl" :style="{ background: `${category.color}55` }" aria-hidden="true">{{ category.icon }}</span>
      <div class="min-w-0 flex-1">
        <h1 class="page-title truncate">{{ category.name }}</h1>
        <p v-if="stats" class="text-sm text-muted">
          {{ stats.doneCount }}/{{ stats.itemCount }} tamam · {{ money(stats.spent, cur) }} harcandı
          <template v-if="stats.limit"> · limit {{ money(stats.limit, cur) }}</template>
        </p>
      </div>
      <button class="icon-btn" aria-label="Kategoriyi düzenle" @click="ui.openCategoryEditor(category.id)"><AppIcon name="edit" /></button>
    </header>
    <ProgressBar
      v-if="stats?.limit"
      class="mt-4"
      :value="stats.spent + stats.planned"
      :max="stats.limit"
      :danger="stats.overLimit"
      :color="category.color"
      label="Bütçe limiti kullanımı"
    />

    <ItemBrowser class="mt-5" :source="ws.itemsIn(id)" :category-id="id" :search-placeholder="`${category.name} içinde ara…`">
      <template #after="{ total }">
        <div class="mt-4 flex flex-wrap gap-2">
          <button v-if="total" class="btn-outline flex-1 border-dashed" @click="ui.openItemEditor({ categoryId: id })">
            <AppIcon name="plus" :size="18" /> {{ category.name }} kategorisine ürün ekle
          </button>
          <button class="btn-outline border-dashed" :class="!total && 'flex-1'" @click="bulkOpen = true">
            <AppIcon name="list" :size="18" /> Toplu ekle
          </button>
        </div>
      </template>
    </ItemBrowser>
    <BulkAddSheet v-if="bulkOpen" :category-id="id" @close="bulkOpen = false" />
  </div>
</template>
