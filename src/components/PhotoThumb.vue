<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import { useSession } from '@/stores/session'

const props = withDefaults(defineProps<{ path?: string | null; alt?: string; fallback?: string }>(), { alt: '', fallback: '' })
const session = useSession()
const src = ref('')
const failed = ref(false)

watchEffect(async () => {
  failed.value = false
  const p = props.path
  if (!p) {
    src.value = ''
    return
  }
  try {
    src.value = await session.r().photoUrl(p)
  } catch {
    src.value = ''
  }
})
</script>

<template>
  <div class="relative overflow-hidden bg-surface-2">
    <img v-if="src && !failed" :src="src" :alt="alt" loading="lazy" decoding="async" class="size-full object-cover" @error="failed = true" />
    <div v-else class="flex size-full items-center justify-center text-2xl" aria-hidden="true">{{ fallback }}</div>
  </div>
</template>
