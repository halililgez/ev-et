import { useToast } from '@/stores/toast'

export function useShare() {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator

  async function copy(text: string, message = 'Kopyalandı') {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(message)
    } catch {
      // Eski tarayıcılar için yedek yöntem
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      if (ok) toast.success(message)
      else toast.push('Kopyalanamadı, lütfen elle seçip kopyalayın.')
    }
  }

  async function share(data: { title: string; text?: string; url: string }) {
    if (canShare) {
      try {
        await navigator.share(data)
        return
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return
      }
    }
    await copy(data.url, 'Bağlantı kopyalandı')
  }

  return { copy, share, canShare }
}
