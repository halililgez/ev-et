import { describe, expect, it } from 'vitest'
import { groupByStore, storeOf } from '@/lib/shopping'
import type { Item, Offer } from '@/types'

const base = { workspace_id: 'w', category_id: 'c', created_at: '', updated_at: '', photos: [], notes: '', url: '', store: '', priority: 'nice', side: 'shared', quantity: 1, actual_price: null, planned_price: null, purchased_at: null, sort_order: 0, created_by: null, status: 'todo' } as unknown as Item
const mk = (id: string, p: Partial<Item> = {}): Item => ({ ...base, id, name: id, ...p })
const offer = (item_id: string, store: string, price: number, is_chosen = false): Offer => ({ id: `${item_id}-${store}`, workspace_id: 'w', item_id, store, price, url: '', note: '', is_chosen, created_at: '' }) as Offer

describe('mağazaya göre alışveriş listesi', () => {
  it('mağaza: ürün → seçili teklif → en ucuz teklif', () => {
    const offers = [offer('b', 'Karaca', 900), offer('b', 'Paşabahçe', 700), offer('c', 'Karaca', 500), offer('c', 'Emsan', 800, true)]
    expect(storeOf(mk('a', { store: 'IKEA' }), offers)).toEqual({ store: 'IKEA', fromOffer: false })
    expect(storeOf(mk('b'), offers)).toEqual({ store: 'Paşabahçe', fromOffer: true })
    expect(storeOf(mk('c'), offers)).toEqual({ store: 'Emsan', fromOffer: true })
    expect(storeOf(mk('d'), offers)).toEqual({ store: '', fromOffer: false })
  })
  it('yalnızca açık ürünleri gruplar; büyük/küçük harf farkını birleştirir; belirsizler sonda', () => {
    const items = [
      mk('Tava', { store: 'karaca', planned_price: 100, quantity: 2 }),
      mk('Tencere', { store: 'Karaca', priority: 'must', planned_price: 300 }),
      mk('Ütü', { store: 'Arçelik', status: 'researching' }),
      mk('Kova'),
      mk('Halı', { store: 'IKEA', status: 'bought' }),
    ]
    const g = groupByStore(items, [])
    expect(g.map((x) => [x.store, x.rows.map((r) => r.item.name)])).toEqual([
      ['karaca', ['Tencere', 'Tava']],
      ['Arçelik', ['Ütü']],
      ['', ['Kova']],
    ])
    expect(g[0].total).toBe(500)
  })
  it('az önce alınanlar istenirse listede kalır ama toplama girmez', () => {
    const items = [mk('Halı', { store: 'IKEA', status: 'bought', planned_price: 1000 }), mk('Lamba', { store: 'IKEA', planned_price: 200 })]
    const g = groupByStore(items, [], new Set(['Halı']))
    expect(g[0].rows.map((r) => r.item.name)).toEqual(['Halı', 'Lamba'])
    expect(g[0].total).toBe(200)
  })
})
