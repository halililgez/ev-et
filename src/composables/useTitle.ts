import { watchEffect } from 'vue'

/** Sayfa başlığını reaktif olarak ayarlar. */
export function useTitle(get: () => string | undefined) {
  watchEffect(() => {
    const t = get()
    if (t) document.title = `${t} · Ev’et`
  })
}
