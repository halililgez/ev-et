import { defineStore } from 'pinia'
import { ref } from 'vue'

interface ConfirmRequest {
  title: string
  message?: string
  confirmLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}

export const useUi = defineStore('ui', () => {
  /** Ürün düzenleyici: null kapalı; { itemId? , categoryId? } açık */
  const itemEditor = ref<{ itemId?: string; categoryId?: string } | null>(null)
  const categoryEditor = ref<{ categoryId?: string } | null>(null)
  const confirmState = ref<ConfirmRequest | null>(null)
  const dark = ref(document.documentElement.classList.contains('dark'))

  /** Her açılışta artar; düzenleyici bileşeninin taze durumla yeniden kurulmasını sağlar. */
  const editorKey = ref(0)

  function openItemEditor(opts: { itemId?: string; categoryId?: string } = {}) {
    editorKey.value++
    itemEditor.value = opts
  }
  function closeItemEditor() {
    itemEditor.value = null
  }
  function openCategoryEditor(categoryId?: string) {
    categoryEditor.value = { categoryId }
  }
  function closeCategoryEditor() {
    categoryEditor.value = null
  }

  function confirm(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => {
      confirmState.value = { ...opts, resolve }
    })
  }
  function answerConfirm(ok: boolean) {
    confirmState.value?.resolve(ok)
    confirmState.value = null
  }

  function toggleDark(value = !dark.value) {
    dark.value = value
    document.documentElement.classList.toggle('dark', value)
    localStorage.setItem('cheasy:theme', value ? 'dark' : 'light')
  }

  return {
    editorKey,
    itemEditor,
    categoryEditor,
    confirmState,
    dark,
    openItemEditor,
    closeItemEditor,
    openCategoryEditor,
    closeCategoryEditor,
    confirm,
    answerConfirm,
    toggleDark,
  }
})
