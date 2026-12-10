<script setup lang="ts">
import type { ItemStatus } from '@/types'
import { STATUS } from '@/lib/labels'
defineProps<{ status: ItemStatus }>()
</script>

<template>
  <span class="badge" :class="STATUS[status].tone">{{ STATUS[status].short }}</span>
</template>
