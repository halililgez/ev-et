<script setup lang="ts">
defineProps<{ emoji?: string; title: string; text?: string }>()
</script>

<template>
  <div class="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line px-6 py-10 text-center">
    <div v-if="emoji" class="mb-3 flex size-16 items-center justify-center rounded-full bg-rose-soft text-3xl" aria-hidden="true">{{ emoji }}</div>
    <h3 class="text-lg font-semibold">{{ title }}</h3>
    <p v-if="text" class="mt-1 max-w-sm text-sm text-muted">{{ text }}</p>
    <div v-if="$slots.default" class="mt-4 flex flex-wrap justify-center gap-2"><slot /></div>
  </div>
</template>
