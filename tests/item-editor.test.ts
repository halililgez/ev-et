import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { LocalRepository } from '@/repo/local'
import { useSession } from '@/stores/session'
import { useWorkspace } from '@/stores/workspace'
import { useUi } from '@/stores/ui'
import ItemEditor from '@/components/ItemEditor.vue'

let current: LocalRepository

vi.mock('@/repo', () => ({
  supabaseConfigured: false,
  getRepo: async () => current,
  isLocal: () => true,
}))

describe('ürün düzenleyici', () => {
  it('açıkken bir misafir seçerse, durumu değiştirmeden kaydetmek seçimi ezmez', async () => {
    current = new LocalRepository('editor-1')
    await current.startGuest('Ayşe')
    const pinia = createPinia()
    setActivePinia(pinia)
    await useSession().init()
    const ws = useWorkspace()
    await ws.create({ name: 'Liste', wedding_date: null, total_budget: 0, display_name: 'Ayşe', side: 'bride' })
    const cat = await ws.addCategory({ name: 'Mutfak', icon: '🍳', color: '#fff' })
    const item = await ws.addItem({ category_id: cat!.id, name: 'Tava', gift_listed: true })
    await ws.updateWorkspace({ gift_enabled: true })

    useUi().openItemEditor({ itemId: item!.id })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
    const w = mount(ItemEditor, { global: { plugins: [pinia, router] }, attachTo: document.body })
    await flushPromises()

    await current.claimGift(ws.workspace!.gift_token, item!.id, 'Zeynep', '')
    await ws.reload()
    expect(ws.itemById(item!.id)!.status).toBe('gifted')

    document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    const saved = (await current.loadWorkspace(ws.workspace!.id)).items.find((i) => i.id === item!.id)!
    expect(saved.status).toBe('gifted')
    expect(saved.purchased_at).not.toBeNull()
    w.unmount()
  })
})
