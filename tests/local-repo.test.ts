import { beforeEach, describe, expect, it } from 'vitest'
import { LocalRepository } from '@/repo/local'

let n = 0
let repo: LocalRepository

beforeEach(async () => {
  repo = new LocalRepository(`test-${++n}`)
  await repo.startGuest('Ayşe')
})

async function setup() {
  const ws = await repo.createWorkspace({ name: 'Ayşe & Mehmet', wedding_date: '2027-06-01', total_budget: 100000, display_name: 'Ayşe', side: 'bride' })
  const cat = await repo.createCategory(ws.id, { name: 'Mutfak', icon: '🍳', color: '#fff' })
  return { ws, cat }
}

describe('LocalRepository', () => {
  it('alan oluşturur ve kurucuyu sahip yapar', async () => {
    const { ws } = await setup()
    const b = await repo.loadWorkspace(ws.id)
    expect(b.members).toHaveLength(1)
    expect(b.members[0]).toMatchObject({ role: 'owner', display_name: 'Ayşe', side: 'bride' })
    expect(ws.invite_code).toMatch(/^[A-Z2-9]{7}$/)
    expect(await repo.listWorkspaces()).toHaveLength(1)
  })

  it('ürün CRUD ve kategori silince ürünler de silinir', async () => {
    const { ws, cat } = await setup()
    const it1 = await repo.createItem(ws.id, { name: ' Tencere ', category_id: cat.id, planned_price: 900 })
    expect(it1.name).toBe('Tencere')
    expect(it1.status).toBe('todo')
    await repo.updateItem(it1.id, { status: 'bought', actual_price: 850 })
    let b = await repo.loadWorkspace(ws.id)
    expect(b.items[0]).toMatchObject({ status: 'bought', actual_price: 850 })
    await repo.createOffer(ws.id, it1.id, { store: 'Karaca', price: 800 })
    await repo.createComment(ws.id, it1.id, 'Bunu alalım', 'Ayşe')
    await repo.deleteCategory(cat.id)
    b = await repo.loadWorkspace(ws.id)
    expect(b.categories).toHaveLength(0)
    expect(b.items).toHaveLength(0)
    expect(b.offers).toHaveLength(0)
    expect(b.comments).toHaveLength(0)
  })

  it('teklif seçimi tektir', async () => {
    const { ws, cat } = await setup()
    const it1 = await repo.createItem(ws.id, { name: 'Ütü', category_id: cat.id })
    const a = await repo.createOffer(ws.id, it1.id, { store: 'A', price: 100, is_chosen: true })
    const b = await repo.createOffer(ws.id, it1.id, { store: 'B', price: 90 })
    await repo.chooseOffer(it1.id, b.id)
    const offers = (await repo.loadWorkspace(ws.id)).offers
    expect(offers.find((o) => o.id === a.id)?.is_chosen).toBe(false)
    expect(offers.find((o) => o.id === b.id)?.is_chosen).toBe(true)
  })

  it('şablonu toplu ekler', async () => {
    const { ws } = await setup()
    await repo.createCategoriesBulk(ws.id, [{ name: 'Banyo', icon: '🛁', color: '#fff', items: ['Havlu', 'Bornoz'] }])
    const b = await repo.loadWorkspace(ws.id)
    expect(b.categories.map((c) => c.name)).toEqual(['Mutfak', 'Banyo'])
    expect(b.items.map((i) => i.name)).toEqual(['Havlu', 'Bornoz'])
  })

  it('paylaşım yalnızca açıkken çalışır ve fiyatları gizleyebilir', async () => {
    const { ws, cat } = await setup()
    await repo.createItem(ws.id, { name: 'Halı', category_id: cat.id, planned_price: 5000, notes: 'gizli not' })
    expect(await repo.getShared(ws.share_token)).toBeNull()
    await repo.updateWorkspace(ws.id, { share_enabled: true, share_show_prices: false })
    const snap = await repo.getShared(ws.share_token)
    expect(snap?.items[0].planned_price).toBeNull()
    expect(snap?.items[0].notes).toBe('')
    await repo.regenerateShareToken(ws.id)
    expect(await repo.getShared(ws.share_token)).toBeNull()
  })

  it('yedek alıp yeni kimliklerle geri yükler', async () => {
    const { ws, cat } = await setup()
    const it1 = await repo.createItem(ws.id, { name: 'Yorgan', category_id: cat.id })
    await repo.createOffer(ws.id, it1.id, { store: 'X', price: 10 })
    const backup = await repo.exportBackup(ws.id)
    const restored = await repo.importBackup(JSON.parse(JSON.stringify(backup)))
    expect(restored.id).not.toBe(ws.id)
    const b = await repo.loadWorkspace(restored.id)
    expect(b.items[0].name).toBe('Yorgan')
    expect(b.items[0].id).not.toBe(it1.id)
    expect(b.offers[0].item_id).toBe(b.items[0].id)
    expect(b.items[0].category_id).toBe(b.categories[0].id)
    await expect(repo.importBackup({} as never)).rejects.toThrow('geçerli')
  })

  it('aynı anda yapılan güncellemeler birbirini ezmez', async () => {
    const { ws, cat } = await setup()
    await Promise.all(Array.from({ length: 20 }, (_, i) => repo.createItem(ws.id, { name: `Ürün ${i}`, category_id: cat.id })))
    expect((await repo.loadWorkspace(ws.id)).items).toHaveLength(20)
  })

  it('çıkış yapıp tekrar başlayınca eski liste kaybolmaz', async () => {
    const { ws } = await setup()
    await repo.signOut()
    expect(await repo.currentUser()).toBeNull()
    await repo.startGuest('Ayşe')
    expect((await repo.listWorkspaces()).map((w) => w.id)).toEqual([ws.id])
  })

  it('alanı silince her şey gider', async () => {
    const { ws, cat } = await setup()
    await repo.createItem(ws.id, { name: 'A', category_id: cat.id })
    await repo.deleteWorkspace(ws.id)
    expect(await repo.listWorkspaces()).toHaveLength(0)
  })

  describe('hediye listesi', () => {
    async function giftSetup() {
      const { ws, cat } = await setup()
      const a = await repo.createItem(ws.id, { name: 'Tencere', category_id: cat.id, planned_price: 900, notes: 'gizli not' })
      const b = await repo.createItem(ws.id, { name: 'Tava', category_id: cat.id })
      await repo.updateItem(a.id, { gift_listed: true })
      return { ws, a, b }
    }

    it('yalnız açıkken ve yalnız işaretli ürünleri gösterir', async () => {
      const { ws, a } = await giftSetup()
      expect(ws.gift_enabled).toBe(false)
      expect(await repo.getGiftList(ws.gift_token)).toBeNull()
      await repo.updateWorkspace(ws.id, { gift_enabled: true })
      const s = (await repo.getGiftList(ws.gift_token))!
      expect(s.items.map((i) => i.id)).toEqual([a.id])
      expect(s.items[0]).toMatchObject({ price: null, claimed: false })
      expect(s.categories).toHaveLength(1)
      expect(JSON.stringify(s)).not.toMatch(/gizli not/)
      await repo.updateWorkspace(ws.id, { gift_show_prices: true })
      expect((await repo.getGiftList(ws.gift_token))!.items[0].price).toBe(900)
    })

    it('misafir seçer, ekip adı ve notu görür, ikinci seçim reddedilir', async () => {
      const { ws, a } = await giftSetup()
      await repo.updateWorkspace(ws.id, { gift_enabled: true })
      await repo.claimGift(ws.gift_token, a.id, ' Zeynep ', 'Not')
      const bundle = await repo.loadWorkspace(ws.id)
      expect(bundle.gift_claims).toHaveLength(1)
      expect(bundle.gift_claims[0]).toMatchObject({ item_id: a.id, guest_name: 'Zeynep', note: 'Not' })
      expect(bundle.items.find((i) => i.id === a.id)!.status).toBe('gifted')
      const s = (await repo.getGiftList(ws.gift_token))!
      expect(s.items[0].claimed).toBe(true)
      expect(JSON.stringify(s)).not.toMatch(/Zeynep/)
      await expect(repo.claimGift(ws.gift_token, a.id, 'Ali', '')).rejects.toThrow(/az önce seçildi/)
    })

    it('boş ad ve listede olmayan ürün reddedilir', async () => {
      const { ws, a, b } = await giftSetup()
      await repo.updateWorkspace(ws.id, { gift_enabled: true })
      await expect(repo.claimGift(ws.gift_token, a.id, '   ', '')).rejects.toThrow(/adınızı/)
      await expect(repo.claimGift(ws.gift_token, b.id, 'Ali', '')).rejects.toThrow(/listede değil/)
    })

    it('seçim kaldırılınca ürün todo olur; token yenilenince eski link ölür', async () => {
      const { ws, a } = await giftSetup()
      await repo.updateWorkspace(ws.id, { gift_enabled: true })
      await repo.claimGift(ws.gift_token, a.id, 'Zeynep', '')
      await repo.releaseGift(a.id)
      const bundle = await repo.loadWorkspace(ws.id)
      expect(bundle.gift_claims).toHaveLength(0)
      expect(bundle.items.find((i) => i.id === a.id)!.status).toBe('todo')
      const t = await repo.regenerateGiftToken(ws.id)
      expect(t).not.toBe(ws.gift_token)
      expect(await repo.getGiftList(ws.gift_token)).toBeNull()
      expect(await repo.getGiftList(t)).not.toBeNull()
    })

    it('seçim purchased_at doldurur, kaldırma temizler; alınmış ürün seçilemez', async () => {
      const { ws, a, b } = await giftSetup()
      await repo.updateWorkspace(ws.id, { gift_enabled: true })
      await repo.claimGift(ws.gift_token, a.id, 'Zeynep', '')
      let items = (await repo.loadWorkspace(ws.id)).items
      expect(items.find((i) => i.id === a.id)!.purchased_at).not.toBeNull()
      await repo.releaseGift(a.id)
      items = (await repo.loadWorkspace(ws.id)).items
      expect(items.find((i) => i.id === a.id)).toMatchObject({ status: 'todo', purchased_at: null })
      await repo.updateItem(b.id, { gift_listed: true, status: 'bought' })
      expect((await repo.getGiftList(ws.gift_token))!.items.find((i) => i.id === b.id)!.claimed).toBe(true)
      await expect(repo.claimGift(ws.gift_token, b.id, 'Ali', '')).rejects.toThrow(/az önce seçildi/)
    })

    it('ürün silinince seçimi de silinir', async () => {
      const { ws, a } = await giftSetup()
      await repo.updateWorkspace(ws.id, { gift_enabled: true })
      await repo.claimGift(ws.gift_token, a.id, 'Zeynep', '')
      await repo.deleteItem(a.id)
      expect((await repo.loadWorkspace(ws.id)).gift_claims).toHaveLength(0)
    })
  })
})
