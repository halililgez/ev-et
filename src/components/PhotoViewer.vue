<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import PhotoThumb from './PhotoThumb.vue'

const props = defineProps<{ photos: string[]; start: number; alt: string }>()
const emit = defineEmits<{ close: [] }>()
const index = ref(props.start)
const closeBtn = ref<HTMLButtonElement | null>(null)
let touchX: number | null = null

function go(d: number) {
  const n = props.photos.length
  index.value = (index.value + d + n) % n
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'ArrowLeft') go(-1)
}
function onTouchStart(e: TouchEvent) {
  touchX = e.touches[0]?.clientX ?? null
}
function onTouchEnd(e: TouchEvent) {
  if (touchX == null) return
  const dx = (e.changedTouches[0]?.clientX ?? touchX) - touchX
  if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
  touchX = null
}

onMounted(() => {
  document.addEventListener('keydown', onKey)
  document.body.style.overflow = 'hidden'
  closeBtn.value?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[70] flex flex-col bg-black/92"
      role="dialog"
      aria-modal="true"
      :aria-label="`${alt} fotoğrafları`"
      @touchstart.passive="onTouchStart"
      @touchend="onTouchEnd"
    >
      <div class="flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <span class="px-2 text-sm font-semibold opacity-80">{{ index + 1 }} / {{ photos.length }}</span>
        <button ref="closeBtn" class="icon-btn text-white hover:bg-white/10 hover:text-white" aria-label="Kapat" @click="emit('close')">
          <AppIcon name="close" />
        </button>
      </div>
      <div class="relative flex flex-1 items-center justify-center overflow-hidden px-2 pb-6" @click.self="emit('close')">
        <PhotoThumb :key="photos[index]" :path="photos[index]" :alt="`${alt} — fotoğraf ${index + 1}`" class="viewer-img max-h-full max-w-full bg-transparent" />
        <template v-if="photos.length > 1">
          <button class="icon-btn absolute left-3 bg-black/40 text-white hover:bg-black/60 hover:text-white" aria-label="Önceki fotoğraf" @click="go(-1)">
            <AppIcon name="back" />
          </button>
          <button class="icon-btn absolute right-3 bg-black/40 text-white hover:bg-black/60 hover:text-white" aria-label="Sonraki fotoğraf" @click="go(1)">
            <AppIcon name="chevron" />
          </button>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.viewer-img :deep(img) {
  object-fit: contain;
  max-height: 80dvh;
  width: auto;
  height: auto;
}
</style>
