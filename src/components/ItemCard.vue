<script setup lang="ts">
import { computed } from 'vue'
import type { Item, ItemStatus } from '@/types'
import PhotoThumb from './PhotoThumb.vue'
import StatusMenu from './StatusMenu.vue'
import AppIcon from './AppIcon.vue'
import { money } from '@/lib/format'
import { PRIORITY } from '@/lib/labels'
import { useWorkspace } from '@/stores/workspace'

const props = withDefaults(defineProps<{ item: Item; layout?: 'row' | 'tile'; showCategory?: boolean }>(), { layout: 'row' })
const ws = useWorkspace()
const price = computed(() => ws.priceOf(props.item))
const category = computed(() => ws.categoryById(props.item.category_id))
const offerCount = computed(() => ws.offers.filter((o) => o.item_id === props.item.id).length)
const commentCount = computed(() => ws.comments.filter((c) => c.item_id === props.item.id).length)
const done = computed(() => props.item.status === 'bought' || props.item.status === 'gifted')

function setStatus(s: ItemStatus) {
  ws.setStatus(props.item.id, s)
}
</script>

<template>
  <RouterLink
    v-if="layout === 'row'"
    :to="`/urun/${item.id}`"
    class="card flex items-center gap-3 p-2.5 pr-3 transition-shadow hover:shadow-[var(--shadow-lift)]"
  >
    <PhotoThumb :path="item.photos[0]" :fallback="category?.icon" class="size-16 shrink-0 rounded-2xl" :alt="item.name" />
    <div class="min-w-0 flex-1">
      <p class="truncate font-bold" :class="done && 'text-muted line-through decoration-1'">{{ item.name }}</p>
      <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span v-if="price" class="font-semibold text-ink">{{ money(price, ws.workspace?.currency) }}</span>
        <span v-if="item.quantity > 1">× {{ item.quantity }}</span>
        <span v-if="showCategory && category">{{ category.icon }} {{ category.name }}</span>
        <span v-else-if="item.store" class="truncate">{{ item.store }}</span>
        <span v-if="item.priority === 'must' && !done" class="font-bold text-rose-strong">• {{ PRIORITY.must.label }}</span>
      </p>
      <p v-if="offerCount || commentCount" class="mt-0.5 flex gap-3 text-xs text-muted">
        <span v-if="offerCount" class="flex items-center gap-1"><AppIcon name="tag" :size="13" />{{ offerCount }} teklif</span>
        <span v-if="commentCount" class="flex items-center gap-1"><AppIcon name="message" :size="13" />{{ commentCount }}</span>
      </p>
    </div>
    <StatusMenu :status="item.status" :item-name="item.name" @change="setStatus" />
  </RouterLink>

  <RouterLink v-else :to="`/urun/${item.id}`" class="card group flex flex-col transition-shadow hover:shadow-[var(--shadow-lift)]">
    <PhotoThumb :path="item.photos[0]" :fallback="category?.icon" class="aspect-square w-full rounded-t-[var(--radius-card)]" :alt="item.name" />
    <div class="flex flex-1 flex-col gap-1.5 p-3">
      <p class="line-clamp-2 text-sm font-bold leading-snug" :class="done && 'text-muted'">{{ item.name }}</p>
      <div class="mt-auto flex items-center justify-between gap-1">
        <span class="truncate text-sm font-semibold">{{ price ? money(price, ws.workspace?.currency) : '' }}</span>
        <StatusMenu :status="item.status" :item-name="item.name" @change="setStatus" />
      </div>
    </div>
  </RouterLink>
</template>
