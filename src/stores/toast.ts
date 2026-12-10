import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
  action?: { label: string; run: () => void }
}

let seq = 0

export const useToast = defineStore('toast', () => {
  const toasts = ref<Toast[]>([])

  function push(message: string, tone: Toast['tone'] = 'info', action?: Toast['action'], ms = 3800) {
    const id = ++seq
    toasts.value.push({ id, message, tone, action })
    setTimeout(() => dismiss(id), action ? ms + 2200 : ms)
    return id
  }

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  const success = (m: string, action?: Toast['action']) => push(m, 'success', action)
  const error = (e: unknown) => push(e instanceof Error ? e.message : String(e), 'error', undefined, 5200)

  return { toasts, push, dismiss, success, error }
})
