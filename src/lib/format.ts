const formatters = new Map<string, Intl.NumberFormat>()

export function money(value: number | null | undefined, currency = 'TRY'): string {
  if (value == null || Number.isNaN(value)) return '—'
  const key = `${currency}:${value % 1 === 0 ? 0 : 2}`
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: value % 1 === 0 ? 0 : 2 })
    formatters.set(key, f)
  }
  return f.format(value)
}

export function compactMoney(value: number, currency = 'TRY'): string {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function percent(part: number, whole: number): number {
  if (!whole) return 0
  return Math.round((part / whole) * 100)
}

export function dateLong(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function relativeTime(iso: string, now = Date.now()): string {
  const diff = Math.round((new Date(iso).getTime() - now) / 1000)
  const rtf = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return 'az önce'
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day')
  return dateLong(iso)
}

/** Bugünden hedef tarihe kalan tam gün sayısı (geçmişse negatif). */
export function daysUntil(iso: string | null | undefined, now = new Date()): number | null {
  if (!iso) return null
  const target = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  const t = new Date(target.getFullYear(), target.getMonth(), target.getDate())
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((t.getTime() - today.getTime()) / 86400000)
}

/** "1.250,50" / "1250.5" / "1 250" / "₺ 3.000" gibi girdileri sayıya çevirir. */
export function parseMoney(input: string | number | null | undefined): number | null {
  if (input == null) return null
  if (typeof input === 'number') return Number.isFinite(input) ? input : null
  let s = input.replace(/[^\d.,]/g, '')
  if (!s) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > lastDot) {
    // Türkçe biçim: 1.250,50
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (lastComma !== -1 && lastDot > lastComma) {
    // İngilizce biçim: 1,250.50
    s = s.replace(/,/g, '')
  } else if (lastComma === -1 && lastDot !== -1) {
    const dots = s.split('.').length - 1
    const decimals = s.length - lastDot - 1
    // "1.250" veya "1.250.000" binlik ayracıdır; "12.5" ondalıktır
    if (dots > 1 || decimals === 3) s = s.replace(/\./g, '')
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function hostFromUrl(url: string): string {
  const raw = url.trim()
  if (!raw) return ''
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    if (!u.hostname.includes('.')) return ''
    return u.hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const GENERIC_PARTS = new Set(['com', 'tr', 'net', 'org', 'co', 'shop', 'store', 'www', 'm'])

export function storeNameFromUrl(url: string): string {
  const host = hostFromUrl(url)
  if (!host) return ''
  const parts = host.split('.')
  const main = parts.find((p) => !GENERIC_PARTS.has(p)) ?? parts[0]
  return main.charAt(0).toLocaleUpperCase('tr-TR') + main.slice(1)
}

export function safeUrl(url: string): string {
  const raw = url.trim()
  if (!raw) return ''
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const u = new URL(withProto)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : ''
  } catch {
    return ''
  }
}
