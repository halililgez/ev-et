<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'

const model = defineModel<string>({ default: '' })
defineProps<{ id?: string; autocomplete?: string; invalid?: boolean; describedby?: string }>()
const visible = ref(false)
</script>

<template>
  <div class="relative">
    <input
      :id="id"
      v-model="model"
      class="input pr-12"
      :type="visible ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :aria-invalid="invalid || undefined"
      :aria-describedby="describedby"
      autocapitalize="off"
      spellcheck="false"
    />
    <button
      type="button"
      class="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
      :aria-label="visible ? 'Şifreyi gizle' : 'Şifreyi göster'"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <AppIcon :name="visible ? 'eyeOff' : 'eye'" :size="18" />
    </button>
  </div>
</template>
