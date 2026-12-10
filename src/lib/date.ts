/** Takvim için saf tarih yardımcıları. Tarihler yerel saatle "YYYY-MM-DD" olarak tutulur. */

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
export const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
/** Pazartesiyle başlayan hafta */
export const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
export const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']

const pad = (n: number) => String(n).padStart(2, '0')

/** Date → "YYYY-MM-DD" (yerel saat; toISOString gibi UTC'ye kaymaz) */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "YYYY-MM-DD" → yerel gece yarısı Date; geçersizse null */
export function parseIsoDate(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.slice(0, 10))
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getMonth() === Number(m[2]) - 1 ? d : null
}

export function todayIso(now = new Date()): string {
  return toIsoDate(now)
}

/** Pazartesi=0 … Pazar=6 */
export function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

/** Ay ekler; gün taşarsa ayın son gününe sabitler (31 Ocak + 1 ay → 28/29 Şubat) */
export function addMonths(d: Date, n: number): Date {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last))
}

/** Ay görünümü için 6×7 = 42 günlük ızgara (önceki/sonraki aydan taşan günler dahil) */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1)
  const start = addDays(first, -weekdayIndex(first))
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

/** "14 Haziran 2027, Pazartesi" */
export function formatDateLong(iso: string | null | undefined): string {
  const d = parseIsoDate(iso)
  if (!d) return ''
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${WEEKDAYS[weekdayIndex(d)]}`
}

/** Sınırlar dahil; boş sınır yok sayılır. ISO dizgeleri sözlük sırasıyla karşılaştırılabilir. */
export function isWithin(iso: string, min?: string | null, max?: string | null): boolean {
  if (min && iso < min) return false
  if (max && iso > max) return false
  return true
}
