import type { Category, Item, Offer, Side } from '@/types'

/** Tek bir adetin fiyatı: gerçek → seçili teklif → planlanan → 0 */
export function unitPrice(item: Item, offers: Offer[] = []): number {
  if (item.actual_price != null) return item.actual_price
  const chosen = offers.find((o) => o.item_id === item.id && o.is_chosen)
  if (chosen) return chosen.price
  if (item.planned_price != null) return item.planned_price
  return 0
}

export function effectivePrice(item: Item, offers: Offer[] = []): number {
  return unitPrice(item, offers) * Math.max(1, item.quantity || 1)
}

export interface Totals {
  spent: number
  planned: number
  gifted: number
  remaining: number
  total: number
  itemCount: number
  doneCount: number
  overBudget: boolean
}

export function totals(items: Item[], offers: Offer[], totalBudget: number): Totals {
  let spent = 0
  let planned = 0
  let gifted = 0
  let doneCount = 0
  for (const it of items) {
    const p = effectivePrice(it, offers)
    if (it.status === 'bought') {
      spent += p
      doneCount++
    } else if (it.status === 'gifted') {
      gifted += p
      doneCount++
    } else {
      planned += p
    }
  }
  const remaining = totalBudget - spent - planned
  return {
    spent,
    planned,
    gifted,
    remaining,
    total: totalBudget,
    itemCount: items.length,
    doneCount,
    overBudget: totalBudget > 0 && remaining < 0,
  }
}

export interface CategoryStats extends Totals {
  category: Category
  limit: number | null
  overLimit: boolean
}

export function categoryStats(categories: Category[], items: Item[], offers: Offer[]): CategoryStats[] {
  return categories.map((c) => {
    const own = items.filter((i) => i.category_id === c.id)
    const limit = c.budget_limit ?? null
    const t = totals(own, offers, limit ?? 0)
    return { ...t, category: c, limit, overLimit: limit != null && limit > 0 && t.spent + t.planned > limit }
  })
}

export function bySide(items: Item[], offers: Offer[]): Record<Side, number> {
  const out: Record<Side, number> = { bride: 0, groom: 0, shared: 0 }
  for (const it of items) {
    if (it.status === 'gifted') continue
    out[it.side] += effectivePrice(it, offers)
  }
  return out
}

/** Teklifler arasında en ucuzu (eşitlikte ilk eklenen). */
export function cheapestOffer(offers: Offer[]): Offer | undefined {
  return offers.reduce<Offer | undefined>((best, o) => (!best || o.price < best.price ? o : best), undefined)
}

export interface SavingsPlan {
  /** Düğüne kalan gün (geçmişse null) */
  days: number
  /** Hesapta kullanılan ay sayısı (en az 1) */
  months: number
  /** Alınacak/bakılan ürünlerin toplamı */
  toSpend: number
  /** Ayda ayrılması gereken tutar */
  perMonth: number
  /** Haftada ayrılması gereken tutar */
  perWeek: number
  /** Toplam bütçe varsa: harcanabilecek kalan ve aylık tavan */
  budgetLeft: number | null
  budgetPerMonth: number | null
  /** Fiyatı girilmemiş açık ürün sayısı (hesap eksik kalır) */
  unpriced: number
}

/**
 * Düğün tarihine kadar kalan alışverişin aylık/haftalık birikim karşılığı.
 * Tarih yoksa ya da geçmişse null döner.
 */
export function savingsPlan(items: Item[], offers: Offer[], totalBudget: number, days: number | null): SavingsPlan | null {
  if (days == null || days <= 0) return null
  let toSpend = 0
  let spent = 0
  let unpriced = 0
  for (const it of items) {
    const p = effectivePrice(it, offers)
    if (it.status === 'bought') spent += p
    else if (it.status === 'todo' || it.status === 'researching') {
      toSpend += p
      if (p === 0) unpriced++
    }
  }
  const months = Math.max(1, days / 30.44)
  const weeks = Math.max(1, days / 7)
  const budgetLeft = totalBudget > 0 ? totalBudget - spent : null
  return {
    days,
    months,
    toSpend,
    perMonth: Math.ceil(toSpend / months),
    perWeek: Math.ceil(toSpend / weeks),
    budgetLeft,
    budgetPerMonth: budgetLeft == null ? null : Math.max(0, Math.floor(budgetLeft / months)),
    unpriced,
  }
}
