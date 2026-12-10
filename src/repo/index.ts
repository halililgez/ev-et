import { LocalRepository } from './local'
import type { Repository } from './types'

export const supabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)

let instance: Repository | null = null

export async function getRepo(): Promise<Repository> {
  if (instance) return instance
  if (supabaseConfigured) {
    const { SupabaseRepository } = await import('./supabase')
    instance = new SupabaseRepository(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
  } else {
    instance = new LocalRepository()
  }
  return instance
}

/** Senkron erişim: `getRepo()` uygulama açılışında bir kez beklendikten sonra kullanılır. */
export function repo(): Repository {
  if (!instance) throw new Error('Veri katmanı henüz hazır değil.')
  return instance
}

export function isLocal(r: Repository): r is LocalRepository {
  return r.mode === 'local'
}

export type { Repository }
