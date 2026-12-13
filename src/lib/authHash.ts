const AUTH_KEYS = ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'error', 'error_description']

/**
 * Supabase'in giriş dönüşünde adrese eklediği karma (`#access_token=…`) mı?
 * Bu karma oturum anahtarlarını taşır; adres çubuğunda ve geçmişte kalmamalı.
 */
export function isAuthHash(hash: string): boolean {
  if (!hash || hash === '#') return false
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  return AUTH_KEYS.some((k) => params.has(k))
}
