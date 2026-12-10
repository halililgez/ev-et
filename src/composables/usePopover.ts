import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'

/**
 * Bir tetikleyiciye bağlı, body'ye ışınlanan açılır panel.
 * BottomSheet gibi taşma gizleyen kapların içinde kırpılmaması için `position: fixed` ile konumlanır;
 * altta yer yoksa yukarı açılır, yatayda ekrana sığdırılır.
 */
export function usePopover(anchor: Ref<HTMLElement | null>, panel: Ref<HTMLElement | null>, opts: { gap?: number; matchWidth?: boolean; align?: 'start' | 'end' } = {}) {
  const open = ref(false)
  const style = ref<Record<string, string>>({})
  const placement = ref<'bottom' | 'top'>('bottom')
  const gap = opts.gap ?? 6

  function place() {
    const a = anchor.value
    const p = panel.value
    if (!a || !p) return
    const r = a.getBoundingClientRect()
    // clientWidth kaydırma çubuğunu dışarıda bırakır
    const vw = document.documentElement.clientWidth
    const vh = window.innerHeight
    const margin = 8
    const width = opts.matchWidth ? r.width : p.offsetWidth
    const height = p.offsetHeight
    const below = vh - r.bottom - gap - margin
    const above = r.top - gap - margin
    placement.value = below >= height || below >= above ? 'bottom' : 'top'
    const top = placement.value === 'bottom' ? r.bottom + gap : Math.max(margin, r.top - gap - height)
    const start = opts.align === 'end' ? r.right - width : r.left
    const left = Math.min(Math.max(margin, start), vw - width - margin)
    style.value = {
      top: `${Math.round(top)}px`,
      left: `${Math.round(Math.max(margin, left))}px`,
      ...(opts.matchWidth ? { width: `${Math.round(r.width)}px` } : {}),
      maxHeight: `${Math.round(Math.max(160, placement.value === 'bottom' ? below : above))}px`,
    }
  }

  function onOutside(e: Event) {
    const t = e.target as Node
    if (anchor.value?.contains(t) || panel.value?.contains(t)) return
    close()
  }
  function onViewport() {
    if (open.value) place()
  }

  function show() {
    open.value = true
  }
  function close() {
    open.value = false
  }
  function toggle() {
    open.value = !open.value
  }

  watch(open, async (v) => {
    if (v) {
      await nextTick()
      place()
      document.addEventListener('pointerdown', onOutside, true)
      // Odak başka bir alana geçerse (Tab, programatik odak) de kapan
      document.addEventListener('focusin', onOutside, true)
      window.addEventListener('resize', onViewport)
      window.addEventListener('scroll', onViewport, true)
    } else {
      cleanup()
    }
  })

  function cleanup() {
    document.removeEventListener('pointerdown', onOutside, true)
    document.removeEventListener('focusin', onOutside, true)
    window.removeEventListener('resize', onViewport)
    window.removeEventListener('scroll', onViewport, true)
  }
  onBeforeUnmount(cleanup)

  return { open, style, placement, show, close, toggle, place }
}
