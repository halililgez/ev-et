<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{ value: number; max?: number; color?: string; danger?: boolean; label?: string }>(), { max: 100 })
const pct = computed(() => (props.max > 0 ? Math.min(100, Math.max(0, (props.value / props.max) * 100)) : 0))
</script>

<template>
  <div
    class="h-2 w-full overflow-hidden rounded-full bg-surface-2"
    role="progressbar"
    :aria-valuenow="Math.round(pct)"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-label="label"
  >
    <div
      class="h-full rounded-full transition-[width] duration-500"
      :style="{ width: `${pct}%`, background: danger ? 'var(--c-danger)' : (color ?? 'var(--c-rose-strong)') }"
    />
  </div>
</template>
