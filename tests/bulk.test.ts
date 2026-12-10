import { describe, expect, it } from 'vitest'
import { parseBulk, parseBulkLine } from '@/lib/bulk'

describe('toplu ekleme ayrıştırıcısı', () => {
  it('yalın isim', () => {
    expect(parseBulkLine('Çaydanlık')).toEqual({ name: 'Çaydanlık', planned_price: null, quantity: 1 })
  })
  it('ayraçlı fiyat (TR biçimi, para birimi isteğe bağlı)', () => {
    expect(parseBulkLine('Tencere seti - 2.500')?.planned_price).toBe(2500)
    expect(parseBulkLine('Tencere seti: 2.500 TL')).toEqual({ name: 'Tencere seti', planned_price: 2500, quantity: 1 })
    expect(parseBulkLine('Kahve makinesi ; ₺1.250,50')?.planned_price).toBe(1250.5)
  })
  it('ayraçsız fiyat için para birimi şart; ürün adındaki sayılar korunur', () => {
    expect(parseBulkLine('Tava 1.200 TL')).toEqual({ name: 'Tava', planned_price: 1200, quantity: 1 })
    expect(parseBulkLine('Bıçak seti 7 parça')).toEqual({ name: 'Bıçak seti 7 parça', planned_price: null, quantity: 1 })
    expect(parseBulkLine("Su bardağı 12'li")?.name).toBe("Su bardağı 12'li")
  })
  it('adet: baştan veya sondan', () => {
    expect(parseBulkLine('2 adet Yastık')).toEqual({ name: 'Yastık', planned_price: null, quantity: 2 })
    expect(parseBulkLine('Havlu x4 - 300')).toEqual({ name: 'Havlu', planned_price: 300, quantity: 4 })
    expect(parseBulkLine('Kırlent 6 tane')?.quantity).toBe(6)
  })
  it('madde işaretlerini temizler, boş satırları ve tekrarları atlar', () => {
    const r = parseBulk('- Ütü\n\n• Ütü masası\n1) Mop\n[ ] ütü\n  \n☐ Kova')
    expect(r.map((x) => x.name)).toEqual(['Ütü', 'Ütü masası', 'Mop', 'Kova'])
  })
  it('Türkçe büyük/küçük harf tekrarlarını bir kez alır', () => {
    expect(parseBulk('IŞIK\nışık').length).toBe(1)
  })
})
