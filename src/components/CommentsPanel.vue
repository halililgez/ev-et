<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { useWorkspace } from '@/stores/workspace'
import { useSession } from '@/stores/session'
import { useToast } from '@/stores/toast'
import { relativeTime } from '@/lib/format'
import type { Item } from '@/types'

const props = defineProps<{ item: Item }>()
const ws = useWorkspace()
const session = useSession()
const toast = useToast()
const body = ref('')
const busy = ref(false)
const list = computed(() => ws.commentsFor(props.item.id))

async function send() {
  const text = body.value.trim()
  if (!text) return
  busy.value = true
  try {
    await ws.addComment(props.item.id, text)
    body.value = ''
  } catch (e) {
    toast.error(e)
  } finally {
    busy.value = false
  }
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .join('')
    .slice(0, 2)
    .toLocaleUpperCase('tr-TR')
}
</script>

<template>
  <section class="card p-5">
    <h2 class="flex items-center gap-2 text-lg font-semibold"><AppIcon name="message" :size="20" class="text-rose-strong" /> Yorumlar</h2>
    <p v-if="!list.length" class="mt-2 text-sm text-muted">Bu ürünle ilgili düşüncelerinizi eşinizle paylaşın: renk, ölçü, “bunu mu alsak?”</p>
    <ul class="mt-4 space-y-3">
      <li v-for="c in list" :key="c.id" class="group flex gap-3">
        <span
          class="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
          :class="c.author_id === session.user?.id ? 'bg-rose-soft text-rose-strong' : 'bg-gold-soft text-gold'"
          aria-hidden="true"
        >
          {{ initials(c.author_name || '?') }}
        </span>
        <div class="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5">
          <p class="flex items-baseline gap-2 text-sm">
            <span class="font-bold">{{ c.author_name || 'Biri' }}</span>
            <time class="text-xs text-muted" :datetime="c.created_at">{{ relativeTime(c.created_at) }}</time>
            <span class="flex-1" />
            <button
              v-if="c.author_id === session.user?.id || ws.isOwner"
              class="text-xs font-semibold text-muted opacity-100 hover:text-danger md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
              @click="ws.removeComment(c.id)"
            >
              Sil
            </button>
          </p>
          <p class="mt-0.5 whitespace-pre-wrap break-words">{{ c.body }}</p>
        </div>
      </li>
    </ul>
    <form novalidate class="mt-4 flex items-end gap-2" @submit.prevent="send">
      <label for="cm-body" class="sr-only">Yorum yaz</label>
      <textarea
        id="cm-body"
        v-model="body"
        rows="1"
        class="input min-h-12 flex-1 resize-none"
        placeholder="Bir not yazın…"
        maxlength="2000"
        @keydown.enter.exact.prevent="send"
      />
      <button class="icon-btn size-12 bg-rose-strong text-white hover:bg-rose-strong hover:text-white dark:text-[#2a1b1f]" :disabled="busy || !body.trim()" aria-label="Gönder">
        <AppIcon name="send" :size="20" />
      </button>
    </form>
  </section>
</template>
