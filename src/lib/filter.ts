import type { Item, ItemStatus, Offer, Priority, Side } from '@/types'
import { PRIORITY } from './labels'
import { effectivePrice } from './budget'

export type SortKey = 'manual' | 'name' | 'price-asc' | 'price-desc' | 'newest' | 'priority'

export const SORT_LABELS: Record<SortKey, string> = {
  manual: 'Varsayılan',
  priority: 'Önceliğe göre',
  name: 'Ada göre (A–Z)',
  'price-asc': 'Fiyat (artan)',
  'price-desc': 'Fiyat (azalan)',
  newest: 'En yeni',
}

export interface ItemFilter {
  q: string
  statuses: ItemStatus[]
  priorities: Priority[]
  sides: Side[]
  sort: SortKey
}

export const emptyFilter = (): ItemFilter => ({ q: '', statuses: [], priorities: [], sides: [], sort: 'manual' })

/** Türkçe duyarlı, aksan/büyük-küçük harf bağımsız arama anahtarı. */
export function normalize(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

export function applyFilter(items: Item[], f: ItemFilter, offers: Offer[] = []): Item[] {
  const q = normalize(f.q.trim())
  const out = items.filter((it) => {
    if (f.statuses.length && !f.statuses.includes(it.status)) return false
    if (f.priorities.length && !f.priorities.includes(it.priority)) return false
    if (f.sides.length && !f.sides.includes(it.side)) return false
    if (q && !normalize(`${it.name} ${it.store} ${it.notes}`).includes(q)) return false
    return true
  })
  const cmp: Record<SortKey, (a: Item, b: Item) => number> = {
    manual: (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
    name: (a, b) => a.name.localeCompare(b.name, 'tr'),
    'price-asc': (a, b) => effectivePrice(a, offers) - effectivePrice(b, offers),
    'price-desc': (a, b) => effectivePrice(b, offers) - effectivePrice(a, offers),
    newest: (a, b) => b.created_at.localeCompare(a.created_at),
    priority: (a, b) => PRIORITY[a.priority].rank - PRIORITY[b.priority].rank || a.name.localeCompare(b.name, 'tr'),
  }
  return out.sort(cmp[f.sort])
}

export function activeFilterCount(f: ItemFilter): number {
  return f.statuses.length + f.priorities.length + f.sides.length
}
