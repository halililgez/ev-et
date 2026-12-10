import { parseMoney } from './format'
import { normalize } from './filter'

export interface BulkLine {
  name: string
  planned_price: number | null
  quantity: number
}

const BULLET = /^\s*(?:[-*•·▪◦☐✓✔]|\[\s?[xX ]?\s?\]|\d{1,3}[.)])\s+/
/** "- 2.500", ": 2500 TL", "; ₺1.250,50", "| 800" */
const PRICE_SEP = /\s+[-–—:;|=]\s*(?:₺\s*)?(\d[\d.,\s]*\d|\d)\s*(?:₺|tl|try)?\s*$/i
/** Ayraç yoksa para birimi şart: "Tava 1.200 TL", "Tava ₺1.200" */
const PRICE_CUR = /\s+(?:₺\s*(\d[\d.,]*\d|\d)|(\d[\d.,]*\d|\d)\s*(?:₺|tl|try))\s*$/i
const QTY_TAIL = /\s+(?:[x×*]\s*(\d{1,3})|(\d{1,3})\s*(?:adet|tane))\s*$/i
const QTY_HEAD = /^(\d{1,3})\s*(?:adet|tane|[x×])\s+/i

/** Tek satır: "2 adet Tencere seti - 2.500 TL" → { name: 'Tencere seti', quantity: 2, planned_price: 2500 } */
export function parseBulkLine(raw: string): BulkLine | null {
  let s = raw.replace(BULLET, '').trim()
  if (!s) return null

  let price: number | null = null
  const sep = PRICE_SEP.exec(s)
  const cur = sep ? null : PRICE_CUR.exec(s)
  const m = sep ?? cur
  if (m) {
    const value = parseMoney((m[1] ?? m[2] ?? '').replace(/\s/g, ''))
    if (value != null && value > 0) {
      price = value
      s = s.slice(0, m.index).trim()
    }
  }

  let quantity = 1
  const tail = QTY_TAIL.exec(s)
  if (tail) {
    quantity = Number(tail[1] ?? tail[2])
    s = s.slice(0, tail.index).trim()
  } else {
    const head = QTY_HEAD.exec(s)
    if (head) {
      quantity = Number(head[1])
      s = s.slice(head[0].length).trim()
    }
  }
  s = s.replace(/[\s,;:|–—-]+$/, '').trim()
  if (!s) return null
  return { name: s.slice(0, 120), planned_price: price, quantity: Math.min(999, Math.max(1, quantity || 1)) }
}

/** Çok satırlı metni ayrıştırır; aynı isimli satırları (Türkçe büyük/küçük harf duyarsız) bir kez alır. */
export function parseBulk(text: string): BulkLine[] {
  const seen = new Set<string>()
  const out: BulkLine[] = []
  for (const line of text.split(/\r?\n/)) {
    const p = parseBulkLine(line)
    if (!p) continue
    const key = normalize(p.name)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}
