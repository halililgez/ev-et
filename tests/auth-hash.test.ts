import { describe, expect, it } from 'vitest'
import { isAuthHash } from '@/lib/authHash'

describe('isAuthHash', () => {
  it('Google dönüşündeki oturum anahtarlarını tanır', () => {
    expect(isAuthHash('#access_token=abc&expires_at=1&refresh_token=x&token_type=bearer')).toBe(true)
    expect(isAuthHash('#refresh_token=x')).toBe(true)
    expect(isAuthHash('#provider_token=x&sb=')).toBe(true)
  })

  it('hata dönüşlerini de tanır', () => {
    expect(isAuthHash('#error=access_denied&error_description=iptal')).toBe(true)
  })

  it('sayfa içi bölüm bağlantılarına dokunmaz', () => {
    expect(isAuthHash('')).toBe(false)
    expect(isAuthHash('#sifre')).toBe(false)
    expect(isAuthHash('#paylasim')).toBe(false)
  })
})
