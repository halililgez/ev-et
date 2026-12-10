import { describe, expect, it } from 'vitest'
import { addMonths, formatDateLong, isWithin, monthGrid, parseIsoDate, toIsoDate, weekdayIndex } from '@/lib/date'

describe('tarih yardımcıları', () => {
  it('yerel tarihi UTC kaymadan YYYY-MM-DD yazar', () => {
    expect(toIsoDate(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01')
  })
  it('geçersiz tarihleri reddeder', () => {
    expect(parseIsoDate('2027-02-30')).toBeNull()
    expect(parseIsoDate('')).toBeNull()
    expect(parseIsoDate('2027-06-14')?.getDate()).toBe(14)
  })
  it('ay ızgarası pazartesiyle başlar ve 42 gündür', () => {
    const g = monthGrid(2026, 10) // Kasım 2026 — 1 Kasım pazar
    expect(g).toHaveLength(42)
    expect(weekdayIndex(g[0])).toBe(0)
    expect(toIsoDate(g[0])).toBe('2026-10-26')
    expect(toIsoDate(g[6])).toBe('2026-11-01')
  })
  it('ay eklerken günü ayın sonuna sabitler', () => {
    expect(toIsoDate(addMonths(new Date(2027, 0, 31), 1))).toBe('2027-02-28')
    expect(toIsoDate(addMonths(new Date(2027, 0, 15), -1))).toBe('2026-12-15')
  })
  it('Türkçe uzun tarih ve sınır kontrolü', () => {
    expect(formatDateLong('2027-06-14')).toBe('14 Haziran 2027, Pazartesi')
    expect(isWithin('2026-11-28', '2026-11-29')).toBe(false)
    expect(isWithin('2026-11-29', '2026-11-29')).toBe(true)
  })
})
