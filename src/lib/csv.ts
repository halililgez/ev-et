import type { Category, Item, Offer } from '@/types'
import { effectivePrice } from './budget'
import { PRIORITY, SIDE, STATUS } from './labels'

function cell(v: unknown): string {
  const s = v == null ? '' : String(v)
  // Excel formül enjeksiyonunu önle
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

const num = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('tr-TR', { maximumFractionDigits: 2, useGrouping: false }))

/**
 * Excel'in Türkçe ayarlarıyla doğrudan açılabilen CSV üretir:
 * UTF-8 BOM, ";" ayırıcı, virgüllü ondalık.
 */
export function itemsToCsv(categories: Category[], items: Item[], offers: Offer[]): string {
  const header = ['Kategori', 'Ürün', 'Durum', 'Öncelik', 'Kim alıyor', 'Adet', 'Planlanan fiyat', 'Ödenen fiyat', 'Toplam', 'Mağaza', 'Link', 'Not']
  const catOrder = new Map(categories.map((c, i) => [c.id, i]))
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const sorted = [...items].sort(
    (a, b) => (catOrder.get(a.category_id) ?? 0) - (catOrder.get(b.category_id) ?? 0) || a.sort_order - b.sort_order,
  )
  const rows = sorted.map((i) => [
    catName.get(i.category_id) ?? '',
    i.name,
    STATUS[i.status].label,
    PRIORITY[i.priority].label,
    SIDE[i.side].label,
    i.quantity,
    num(i.planned_price),
    num(i.actual_price),
    num(effectivePrice(i, offers)),
    i.store,
    i.url,
    i.notes,
  ])
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')
}

export function downloadFile(filename: string, content: BlobPart, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function slug(s: string): string {
  return (
    s
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'ceyiz'
  )
}
