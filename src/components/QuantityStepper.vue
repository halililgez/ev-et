<script setup lang="ts">
import { ref, watch } from 'vue'

const model = defineModel<number>({ default: 1 })
const props = withDefaults(defineProps<{ id?: string; min?: number; max?: number; ariaLabel?: string }>(), { min: 1, max: 999 })

const text = ref(String(model.value))
watch(model, (v) => (text.value = String(v)))

const clamp = (n: number) => Math.min(props.max, Math.max(props.min, Math.round(n)))

function step(d: number) {
  model.value = clamp((model.value || props.min) + d)
}
function commit() {
  const n = Number(text.value.replace(/\D/g, ''))
  model.value = clamp(Number.isFinite(n) && n > 0 ? n : props.min)
  text.value = String(model.value)
}
</script>

<template>
  <div class="flex min-h-12 items-center rounded-2xl border border-line bg-surface focus-within:border-rose-strong focus-within:ring-4 focus-within:ring-rose/25">
    <button
      type="button"
      class="flex size-10 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-rose-strong hover:bg-rose-soft disabled:opacity-30"
      aria-label="Azalt"
      :disabled="model <= min"
      @click="step(-1)"
    >
      −
    </button>
    <input
      :id="id"
      v-model="text"
      class="w-full min-w-0 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
      inputmode="numeric"
      role="spinbutton"
      :aria-label="ariaLabel"
      :aria-valuenow="model"
      :aria-valuemin="min"
      :aria-valuemax="max"
      @blur="commit"
      @keydown.enter.prevent="commit"
      @keydown.up.prevent="step(1)"
      @keydown.down.prevent="step(-1)"
    />
    <button
      type="button"
      class="flex size-10 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-rose-strong hover:bg-rose-soft disabled:opacity-30"
      aria-label="Artır"
      :disabled="model >= max"
      @click="step(1)"
    >
      +
    </button>
  </div>
</template>
