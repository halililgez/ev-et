<script setup lang="ts">
import { ref, watch } from 'vue'
import { parseMoney } from '@/lib/format'

const model = defineModel<number | null>({ default: null })
defineProps<{ id?: string; placeholder?: string; ariaLabel?: string }>()
const emit = defineEmits<{ commit: [number | null] }>()

const fmt = (n: number | null) => (n == null ? '' : new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n))
const text = ref(fmt(model.value))
let editing = false

watch(model, (v) => {
  if (!editing) text.value = fmt(v)
})

function onInput(e: Event) {
  editing = true
  text.value = (e.target as HTMLInputElement).value
  model.value = parseMoney(text.value)
}
function onBlur() {
  if (!editing) return
  const value = parseMoney(text.value)
  editing = false
  emit('commit', value)
  text.value = fmt(value)
}
</script>

<template>
  <div class="relative">
    <input
      :id="id"
      class="input pr-10"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      :placeholder="placeholder ?? '0'"
      :aria-label="ariaLabel"
      :value="text"
      @input="onInput"
      @blur="onBlur"
      @keydown.enter="onBlur"
    />
    <span class="pointer-events-none absolute inset-y-0 right-4 flex items-center font-semibold text-muted">₺</span>
  </div>
</template>
