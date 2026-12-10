import { describe, expect, it } from 'vitest'
import { categoryStats, bySide, cheapestOffer, effectivePrice, totals, savingsPlan } from '@/lib/budget'
import { applyFilter, emptyFilter, normalize } from '@/lib/filter'
import { daysUntil, parseMoney, storeNameFromUrl, safeUrl } from '@/lib/format'
import { itemsToCsv } from '@/lib/csv'
import { newItem } from '@/repo/local'
import type { Category, Item, Offer } from '@/types'

const cat = (id: string, limit: number | null = null): Category => ({
  id,
  workspace_id: 'w',
  name: id,
  icon: '📦',
  color: '#fff',
  budget_limit: limit,
  sort_order: 0,
  created_at: '2026-01-01T00:00:00Z',
})
const item = (p: Partial<Item>): Item => ({ ...newItem('w', { name: 'x', category_id: 'c1' }, null), ...p })
const offer = (p: Partial<Offer>): Offer => ({
  id: 'o',
  item_id: 'i',
  workspace_id: 'w',
  store: 'S',
  url: '',
  price: 0,
  note: '',
  is_chosen: false,
  created_at: '2026-01-01T00:00:00Z',
  ...p,
})

describe('etkin fiyat', () => {
  it('gerçek fiyatı, sonra seçili teklifi, sonra planlananı kullanır', () => {
    const it1 = item({ id: 'i', planned_price: 100 })
    expect(effectivePrice(it1)).toBe(100)
    const offers = [offer({ price: 80, is_chosen: true }), offer({ id: 'o2', price: 50 })]
    expect(effectivePrice(it1, offers)).toBe(80)
    expect(effectivePrice({ ...it1, actual_price: 70 }, offers)).toBe(70)
  })
  it('adetle çarpar', () => {
    expect(effectivePrice(item({ planned_price: 25, quantity: 4 }))).toBe(100)
  })
  it('fiyat yoksa 0', () => {
    expect(effectivePrice(item({}))).toBe(0)
  })
})

describe('bütçe toplamları', () => {
  const items = [
    item({ id: 'a', status: 'bought', actual_price: 1000 }),
    item({ id: 'b', status: 'todo', planned_price: 500 }),
    item({ id: 'c', status: 'researching', planned_price: 300, side: 'bride' }),
    item({ id: 'd', status: 'gifted', planned_price: 2000, side: 'groom' }),
  ]
  it('harcanan / planlanan / hediye / kalan', () => {
    const t = totals(items, [], 2000)
    expect(t).toMatchObject({ spent: 1000, planned: 800, gifted: 2000, remaining: 200, doneCount: 2, itemCount: 4, overBudget: false })
    expect(totals(items, [], 1500).overBudget).toBe(true)
    expect(totals(items, [], 0).overBudget).toBe(false)
  })
  it('kategori limit aşımı', () => {
    const [s] = categoryStats([cat('c1', 1500)], items, [])
    expect(s.overLimit).toBe(true)
    const [s2] = categoryStats([cat('c1', 5000)], items, [])
    expect(s2.overLimit).toBe(false)
  })
  it('taraf dağılımı hediyeleri saymaz', () => {
    expect(bySide(items, [])).toEqual({ shared: 1500, bride: 300, groom: 0 })
  })
  it('en ucuz teklif', () => {
    expect(cheapestOffer([offer({ id: 'a', price: 10 }), offer({ id: 'b', price: 5 }), offer({ id: 'c', price: 5 })])?.id).toBe('b')
    expect(cheapestOffer([])).toBeUndefined()
  })
})

describe('para girişi', () => {
  it.each([
    ['1.250,50', 1250.5],
    ['1250.5', 1250.5],
    ['1,250.50', 1250.5],
    ['1.250', 1250],
    ['1.250.000', 1250000],
    ['₺ 3.000', 3000],
    ['12,5', 12.5],
    ['abc', null],
    ['', null],
  ])('%s → %s', (input, out) => {
    expect(parseMoney(input)).toBe(out)
  })
})

describe('linkler', () => {
  it('mağaza adı tahmini', () => {
    expect(storeNameFromUrl('https://www.karaca.com/urun/x')).toBe('Karaca')
    expect(storeNameFromUrl('www.trendyol.com/abc')).toBe('Trendyol')
    expect(storeNameFromUrl('https://m.hepsiburada.com')).toBe('Hepsiburada')
    expect(storeNameFromUrl('saçmalık')).toBe('')
  })
  it('güvensiz protokolleri reddeder', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('karaca.com')).toBe('https://karaca.com/')
  })
})

describe('tarih', () => {
  it('kalan gün', () => {
    expect(daysUntil('2026-12-01', new Date(2026, 10, 29, 23, 0))).toBe(2)
    expect(daysUntil(null)).toBeNull()
  })
})

describe('filtreleme', () => {
  const items = [
    item({ id: '1', name: 'Çay bardağı', status: 'todo', priority: 'must', planned_price: 300 }),
    item({ id: '2', name: 'Işıklı ayna', status: 'bought', planned_price: 100 }),
    item({ id: '3', name: 'Tencere', status: 'todo', store: 'Karaca', planned_price: 900 }),
  ]
  it('Türkçe karakter duyarsız arama', () => {
    expect(normalize('IŞIKLI')).toBe(normalize('ışıklı'))
    expect(applyFilter(items, { ...emptyFilter(), q: 'isikli' }).map((i) => i.id)).toEqual(['2'])
    expect(applyFilter(items, { ...emptyFilter(), q: 'cay' }).map((i) => i.id)).toEqual(['1'])
    expect(applyFilter(items, { ...emptyFilter(), q: 'karaca' }).map((i) => i.id)).toEqual(['3'])
  })
  it('durum ve sıralama', () => {
    expect(applyFilter(items, { ...emptyFilter(), statuses: ['todo'], sort: 'price-desc' }).map((i) => i.id)).toEqual(['3', '1'])
    expect(applyFilter(items, { ...emptyFilter(), sort: 'priority' })[0].id).toBe('1')
  })
})

describe('CSV', () => {
  it('BOM, ; ayırıcı ve formül koruması', () => {
    const csv = itemsToCsv([cat('c1')], [item({ name: '=HACK()', notes: 'a;b', planned_price: 1250.5 })], [])
    expect(csv.startsWith('﻿')).toBe(true)
    const row = csv.split('\r\n')[1]
    expect(row).toContain("'=HACK()")
    expect(row).toContain('"a;b"')
    expect(row).toContain('1250,5')
  })
})

describe('birikim planı', () => {
  const base = { workspace_id: 'w', category_id: 'c', created_at: '', updated_at: '', photos: [], notes: '', url: '', store: '', priority: 'nice', side: 'shared', quantity: 1, actual_price: null, planned_price: null, purchased_at: null, sort_order: 0, created_by: null } as unknown as Item
  const mk = (id: string, status: Item['status'], planned: number | null, actual: number | null = null, quantity = 1): Item => ({ ...base, id, name: id, status, planned_price: planned, actual_price: actual, quantity })

  it('tarih yoksa ya da geçtiyse plan yok', () => {
    expect(savingsPlan([], [], 0, null)).toBeNull()
    expect(savingsPlan([], [], 0, 0)).toBeNull()
  })
  it('kalan alışverişi aylara böler, alınanları ve hediyeleri saymaz', () => {
    const items = [mk('a', 'todo', 1000, null, 3), mk('b', 'researching', 2000), mk('c', 'bought', 9999, 5000), mk('d', 'gifted', 4000), mk('e', 'todo', null)]
    const p = savingsPlan(items, [], 20000, 122)!
    expect(p.toSpend).toBe(5000)
    expect(p.unpriced).toBe(1)
    expect(p.months).toBeCloseTo(122 / 30.44)
    expect(p.perMonth).toBe(Math.ceil(5000 / (122 / 30.44)))
    expect(p.budgetLeft).toBe(15000)
  })
  it('bir aydan kısa sürede tamamı bu ay', () => {
    const p = savingsPlan([mk('a', 'todo', 3000)], [], 0, 10)!
    expect(p.perMonth).toBe(3000)
    expect(p.budgetLeft).toBeNull()
  })
})
