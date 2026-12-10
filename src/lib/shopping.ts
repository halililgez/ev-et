import type { Item, Offer } from '@/types'
import { cheapestOffer, effectivePrice } from './budget'
import { normalize } from './filter'
import { PRIORITY } from './labels'

export interface ShoppingRow {
  item: Item
  /** Adetle çarpılmış etkin fiyat */
  price: number
  /** Ürünün mağazası, yoksa seçili, o da yoksa en ucuz teklifin mağazası */
  store: string
  /** Mağaza teklifin bağlantısından mı geliyor? (ürünün kendisinde yazmıyor) */
  fromOffer: boolean
}

export interface StoreGroup {
  key: string
  /** Boş dize: mağazası belli olmayanlar */
  store: string
  rows: ShoppingRow[]
  total: number
}

/** Ürünün nereden alınacağı: ürüne yazılan mağaza → seçili teklif → en ucuz teklif. */
export function storeOf(item: Item, offers: Offer[]): { store: string; fromOffer: boolean } {
  if (item.store.trim()) return { store: item.store.trim(), fromOffer: false }
  const own = offers.filter((o) => o.item_id === item.id)
  const o = own.find((x) => x.is_chosen) ?? cheapestOffer(own)
  return o?.store.trim() ? { store: o.store.trim(), fromOffer: true } : { store: '', fromOffer: false }
}

/**
 * Açık ürünleri mağazaya göre gruplar. Gruplar ürün sayısına göre azalan sıralanır,
 * mağazası belli olmayanlar en sonda. Grup içinde önce "şart" olanlar, sonra isim.
 * `include` ile durumu değişmiş olsa da listede tutulacak ürünler verilebilir.
 */
export function groupByStore(items: Item[], offers: Offer[], include: ReadonlySet<string> = new Set()): StoreGroup[] {
  const groups = new Map<string, StoreGroup>()
  for (const item of items) {
    const open = item.status === 'todo' || item.status === 'researching'
    if (!open && !include.has(item.id)) continue
    const { store, fromOffer } = storeOf(item, offers)
    const key = normalize(store)
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { key, store, rows: [], total: 0 }))
    const price = effectivePrice(item, offers)
    g.rows.push({ item, price, store, fromOffer })
    if (open) g.total += price
  }
  const out = [...groups.values()]
  for (const g of out) {
    g.rows.sort((a, b) => PRIORITY[a.item.priority].rank - PRIORITY[b.item.priority].rank || a.item.name.localeCompare(b.item.name, 'tr'))
  }
  return out.sort((a, b) => {
    if (!a.store !== !b.store) return a.store ? -1 : 1
    return b.rows.length - a.rows.length || a.store.localeCompare(b.store, 'tr')
  })
}
