import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { LocalRepository } from '@/repo/local'
import { useSession } from '@/stores/session'
import { useWorkspace } from '@/stores/workspace'

let current: LocalRepository
let n = 0

vi.mock('@/repo', () => ({
  supabaseConfigured: false,
  getRepo: async () => current,
  isLocal: () => true,
}))

/** Yeni bir sayfa açılışını taklit eder: taze Pinia, aynı veri deposu */
async function freshPage() {
  setActivePinia(createPinia())
  const session = useSession()
  await session.init()
  return useWorkspace()
}

beforeEach(async () => {
  localStorage.clear()
  current = new LocalRepository(`store-${++n}`)
  await current.startGuest('Ayşe')
})

describe('geri alınabilir silme', () => {
  it('sayfa bekleme süresinde kapanırsa silme bir sonraki açılışta tamamlanır', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const ws = await freshPage()
      await ws.create({ name: 'Liste', wedding_date: null, total_budget: 0, display_name: 'Ayşe', side: 'bride' })
      const cat = await ws.addCategory({ name: 'Mutfak', icon: '🍳', color: '#fff' })
      const item = await ws.addItem({ category_id: cat!.id, name: 'Tava' })
      ws.removeItem(item!.id)
      expect(ws.items).toHaveLength(0)

      // Sayfa kapandı: zamanlayıcı hiç çalışmadı, ağ isteği gitmedi
      vi.clearAllTimers()
      expect((await current.loadWorkspace(ws.workspace!.id)).items).toHaveLength(1)

      const next = await freshPage()
      await next.ensureOpen()
      expect(next.items).toHaveLength(0)
      await vi.waitFor(async () => expect((await current.loadWorkspace(next.workspace!.id)).items).toHaveLength(0))
      await vi.waitFor(() => expect(localStorage.getItem('cheasy:pending-deletes')).toBeNull())
    } finally {
      vi.useRealTimers()
    }
  })

  it('geri alınan silme günlükten çıkar ve ürün kalır', async () => {
    const ws = await freshPage()
    await ws.create({ name: 'Liste', wedding_date: null, total_budget: 0, display_name: 'Ayşe', side: 'bride' })
    const cat = await ws.addCategory({ name: 'Mutfak', icon: '🍳', color: '#fff' })
    const item = await ws.addItem({ category_id: cat!.id, name: 'Tava' })
    ws.removeItem(item!.id)
    ws.undoRemove(item!.id)
    expect(localStorage.getItem('cheasy:pending-deletes')).toBeNull()

    const next = await freshPage()
    await next.ensureOpen()
    expect(next.items.map((i) => i.name)).toEqual(['Tava'])
  })
})

describe('hediye seçimleri', () => {
  it("bundle'daki seçimler store'a gelir; releaseGift seçimi kaldırır ve ürünü todo yapar", async () => {
    const ws = await freshPage()
    await ws.create({ name: 'Liste', wedding_date: null, total_budget: 0, display_name: 'Ayşe', side: 'bride' })
    const cat = await ws.addCategory({ name: 'Mutfak', icon: '🍳', color: '#fff' })
    const item = await ws.addItem({ category_id: cat!.id, name: 'Tava', gift_listed: true })
    await ws.updateWorkspace({ gift_enabled: true })
    await current.claimGift(ws.workspace!.gift_token, item!.id, 'Zeynep', 'Mutluluklar')
    await ws.reload()
    expect(ws.giftClaims).toHaveLength(1)
    expect(ws.claimFor(item!.id)).toMatchObject({ guest_name: 'Zeynep', note: 'Mutluluklar' })
    expect(ws.itemById(item!.id)!.status).toBe('gifted')
    expect(ws.itemById(item!.id)!.purchased_at).not.toBeNull()

    await ws.releaseGift(item!.id)
    expect(ws.giftClaims).toHaveLength(0)
    expect(ws.itemById(item!.id)!.status).toBe('todo')
    expect(ws.itemById(item!.id)!.purchased_at).toBeNull()
    expect((await current.loadWorkspace(ws.workspace!.id)).gift_claims).toHaveLength(0)

    const old = ws.workspace!.gift_token
    await ws.regenerateGift()
    expect(ws.workspace!.gift_token).not.toBe(old)
  })
})
