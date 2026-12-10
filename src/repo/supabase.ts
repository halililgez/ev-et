import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { Backup, Category, Comment, GiftClaim, GiftSnapshot, Item, Member, Offer, SharedSnapshot, Workspace } from '@/types'
import { nowIso, uid } from '@/lib/id'
import type { AppUser, Repository, WorkspaceBundle } from './types'

const BUCKET = 'item-photos'

function toUser(u: User | null | undefined): AppUser | null {
  if (!u) return null
  const meta = (u.user_metadata ?? {}) as { display_name?: string; full_name?: string }
  return { id: u.id, email: u.email ?? null, display_name: meta.display_name || meta.full_name || u.email?.split('@')[0] || 'Ben' }
}

/** Supabase hata mesajlarını kullanıcıya uygun Türkçe metne çevirir. */
function tr(error: { message?: string; code?: string } | null): never {
  const msg = error?.message ?? 'Bilinmeyen hata'
  const map: Array<[RegExp, string]> = [
    [/Invalid login credentials/i, 'E-posta veya şifre hatalı.'],
    [/Email not confirmed/i, 'E-posta adresinizi henüz onaylamadınız. Gelen kutunuzu kontrol edin.'],
    [/User already registered/i, 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı deneyin.'],
    [/Password should be at least/i, 'Şifre en az 6 karakter olmalı.'],
    [/rate limit|too many/i, 'Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.'],
    [/Failed to fetch|NetworkError|network/i, 'Bağlantı kurulamadı. İnternetinizi kontrol edin.'],
    [/JWT|not authenticated|Giriş gerekli/i, 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.'],
    [/should be different from the old password/i, 'Yeni şifre eskisiyle aynı olamaz.'],
    [/invalid format|valid email/i, 'E-posta adresi geçersiz görünüyor.'],
    [/Auth session missing/i, 'Oturum bulunamadı. Lütfen tekrar giriş yapın.'],
    [/Davet kodu geçersiz/i, 'Davet kodu geçersiz. Kodu kontrol edip tekrar deneyin.'],
    [/Bu liste dolu/i, 'Bu liste dolu: bir listede en fazla iki kişi (çift) olabilir. Liste sahibinden yer açmasını isteyin.'],
  ]
  const hit = map.find(([re]) => re.test(msg))
  throw new Error(hit ? hit[1] : msg)
}

function num(v: unknown): number | null {
  if (v == null) return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

const normWs = (w: Record<string, unknown>): Workspace => ({ ...(w as unknown as Workspace), total_budget: num(w.total_budget) ?? 0 })
const normCat = (c: Record<string, unknown>): Category => ({ ...(c as unknown as Category), budget_limit: num(c.budget_limit) })
const normItem = (i: Record<string, unknown>): Item => ({
  ...(i as unknown as Item),
  planned_price: num(i.planned_price),
  actual_price: num(i.actual_price),
  photos: (i.photos as string[] | null) ?? [],
  gift_listed: Boolean(i.gift_listed),
})
const normOffer = (o: Record<string, unknown>): Offer => ({ ...(o as unknown as Offer), price: num(o.price) ?? 0 })

export class SupabaseRepository implements Repository {
  readonly mode = 'supabase' as const
  readonly client: SupabaseClient
  private urlCache = new Map<string, { url: string; exp: number }>()

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  }

  private async uidOrThrow(): Promise<string> {
    const { data } = await this.client.auth.getSession()
    const id = data.session?.user.id
    if (!id) throw new Error('Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.')
    return id
  }

  // ---------- Oturum ----------

  async currentUser() {
    const { data } = await this.client.auth.getSession()
    return toUser(data.session?.user)
  }

  onAuthChange(cb: (u: AppUser | null) => void) {
    const { data } = this.client.auth.onAuthStateChange((_e, session) => cb(toUser(session?.user)))
    return () => data.subscription.unsubscribe()
  }

  async signInWithPassword(email: string, password: string) {
    const { error } = await this.client.auth.signInWithPassword({ email, password })
    if (error) tr(error)
  }

  async signUp(email: string, password: string, displayName: string) {
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName }, emailRedirectTo: location.href },
    })
    if (error) tr(error)
    return { needsConfirmation: !data.session }
  }

  async signInWithGoogle(redirectTo: string) {
    const { error } = await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
    if (error) tr(error)
  }

  async signInWithMagicLink(email: string) {
    const { error } = await this.client.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } })
    if (error) tr(error)
  }

  async resetPassword(email: string) {
    const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/ayarlar?sifre=yenile` })
    if (error) tr(error)
  }

  async signOut() {
    const { error } = await this.client.auth.signOut()
    if (error) tr(error)
  }

  async updatePassword(password: string) {
    const { error } = await this.client.auth.updateUser({ password })
    if (error) tr(error)
  }

  async updateDisplayName(name: string) {
    const { error } = await this.client.auth.updateUser({ data: { display_name: name } })
    if (error) tr(error)
    const id = await this.uidOrThrow()
    await this.client.from('members').update({ display_name: name }).eq('user_id', id)
  }

  // ---------- Alanlar ----------

  async listWorkspaces() {
    const { data, error } = await this.client.from('workspaces').select('*').order('created_at')
    if (error) tr(error)
    return (data ?? []).map(normWs)
  }

  async createWorkspace(input: Parameters<Repository['createWorkspace']>[0]) {
    const { data, error } = await this.client.rpc('create_workspace', {
      p_name: input.name,
      p_wedding_date: input.wedding_date || null,
      p_total_budget: input.total_budget || 0,
      p_display_name: input.display_name,
      p_side: input.side,
    })
    if (error) tr(error)
    return normWs(data as Record<string, unknown>)
  }

  async updateWorkspace(id: string, patch: Parameters<Repository['updateWorkspace']>[1]) {
    const { data, error } = await this.client.from('workspaces').update(patch).eq('id', id).select().single()
    if (error) tr(error)
    return normWs(data)
  }

  async regenerateInviteCode(id: string) {
    const { data, error } = await this.client.rpc('regenerate_invite_code', { p_ws: id })
    if (error) tr(error)
    return data as string
  }

  async regenerateShareToken(id: string) {
    const { data, error } = await this.client.rpc('regenerate_share_token', { p_ws: id })
    if (error) tr(error)
    return data as string
  }

  async joinWorkspace(code: string, displayName: string, side: Member['side']) {
    const { data, error } = await this.client.rpc('join_workspace', { p_code: code, p_display_name: displayName, p_side: side })
    if (error) tr(error)
    return normWs(data as Record<string, unknown>)
  }

  async removeMember(workspaceId: string, userId: string) {
    const { data, error } = await this.client.rpc('remove_member', { p_ws: workspaceId, p_user: userId })
    if (error) tr(error)
    return data as string
  }

  async leaveWorkspace(id: string) {
    const me = await this.uidOrThrow()
    const { error } = await this.client.from('members').delete().eq('workspace_id', id).eq('user_id', me)
    if (error) tr(error)
  }

  async deleteWorkspace(id: string) {
    const { data: files } = await this.client.storage.from(BUCKET).list(id, { limit: 1000 })
    if (files?.length) await this.client.storage.from(BUCKET).remove(files.map((f) => `${id}/${f.name}`))
    const { error } = await this.client.from('workspaces').delete().eq('id', id)
    if (error) tr(error)
  }

  async loadWorkspace(id: string): Promise<WorkspaceBundle> {
    const c = this.client
    const [ws, members, categories, items, offers, comments, gifts] = await Promise.all([
      c.from('workspaces').select('*').eq('id', id).single(),
      c.from('members').select('*').eq('workspace_id', id),
      c.from('categories').select('*').eq('workspace_id', id).order('sort_order'),
      c.from('items').select('*').eq('workspace_id', id).order('sort_order'),
      c.from('offers').select('*').eq('workspace_id', id).order('created_at'),
      c.from('comments').select('*').eq('workspace_id', id).order('created_at'),
      c.from('gift_claims').select('*').eq('workspace_id', id).order('created_at'),
    ])
    for (const r of [ws, members, categories, items, offers, comments, gifts]) if (r.error) tr(r.error)
    return {
      workspace: normWs(ws.data),
      members: (members.data ?? []) as Member[],
      categories: (categories.data ?? []).map(normCat),
      items: (items.data ?? []).map(normItem),
      offers: (offers.data ?? []).map(normOffer),
      comments: (comments.data ?? []) as Comment[],
      gift_claims: (gifts.data ?? []) as GiftClaim[],
    }
  }

  async updateMember(workspaceId: string, patch: Partial<Pick<Member, 'display_name' | 'side'>>) {
    const me = await this.uidOrThrow()
    const { error } = await this.client.from('members').update(patch).eq('workspace_id', workspaceId).eq('user_id', me)
    if (error) tr(error)
  }

  // ---------- Kategoriler ----------

  async createCategory(workspaceId: string, input: Parameters<Repository['createCategory']>[1]) {
    let sort = input.sort_order
    if (sort == null) {
      const { data } = await this.client.from('categories').select('sort_order').eq('workspace_id', workspaceId).order('sort_order', { ascending: false }).limit(1)
      sort = ((data?.[0]?.sort_order as number | undefined) ?? -1) + 1
    }
    const { data, error } = await this.client
      .from('categories')
      .insert({ workspace_id: workspaceId, name: input.name.trim(), icon: input.icon, color: input.color, budget_limit: input.budget_limit ?? null, sort_order: sort })
      .select()
      .single()
    if (error) tr(error)
    return normCat(data)
  }

  async createCategoriesBulk(workspaceId: string, cats: Parameters<Repository['createCategoriesBulk']>[1]) {
    const { data: existing } = await this.client.from('categories').select('sort_order').eq('workspace_id', workspaceId).order('sort_order', { ascending: false }).limit(1)
    const start = ((existing?.[0]?.sort_order as number | undefined) ?? -1) + 1
    const rows = cats.map((c, idx) => ({ id: uid(), workspace_id: workspaceId, name: c.name, icon: c.icon, color: c.color, budget_limit: c.budget_limit ?? null, sort_order: start + idx }))
    const { error } = await this.client.from('categories').insert(rows)
    if (error) tr(error)
    const me = await this.uidOrThrow()
    const items = cats.flatMap((c, ci) => c.items.map((name, idx) => ({ workspace_id: workspaceId, category_id: rows[ci].id, name, sort_order: idx, created_by: me })))
    if (items.length) {
      const { error: e2 } = await this.client.from('items').insert(items)
      if (e2) tr(e2)
    }
  }

  async updateCategory(id: string, patch: Parameters<Repository['updateCategory']>[1]) {
    const { data, error } = await this.client.from('categories').update(patch).eq('id', id).select().single()
    if (error) tr(error)
    return normCat(data)
  }

  async deleteCategory(id: string) {
    const { data: items } = await this.client.from('items').select('photos').eq('category_id', id)
    const photos = (items ?? []).flatMap((i) => (i.photos as string[]) ?? [])
    const { error } = await this.client.from('categories').delete().eq('id', id)
    if (error) tr(error)
    if (photos.length) await this.client.storage.from(BUCKET).remove(photos)
  }

  async reorderCategories(_workspaceId: string, orderedIds: string[]) {
    const results = await Promise.all(orderedIds.map((id, idx) => this.client.from('categories').update({ sort_order: idx }).eq('id', id)))
    const failed = results.find((r) => r.error)
    if (failed?.error) tr(failed.error)
  }

  // ---------- Ürünler ----------

  async createItem(workspaceId: string, draft: Parameters<Repository['createItem']>[1]) {
    let sort = draft.sort_order
    if (sort == null) {
      const { data } = await this.client.from('items').select('sort_order').eq('category_id', draft.category_id).order('sort_order', { ascending: false }).limit(1)
      sort = ((data?.[0]?.sort_order as number | undefined) ?? -1) + 1
    }
    const me = await this.uidOrThrow()
    const { data, error } = await this.client
      .from('items')
      .insert({ ...draft, name: draft.name.trim(), workspace_id: workspaceId, sort_order: sort, created_by: me })
      .select()
      .single()
    if (error) tr(error)
    return normItem(data)
  }

  async updateItem(id: string, patch: Parameters<Repository['updateItem']>[1]) {
    const { data, error } = await this.client.from('items').update(patch).eq('id', id).select().single()
    if (error) tr(error)
    return normItem(data)
  }

  async deleteItem(id: string) {
    const { data: it } = await this.client.from('items').select('photos').eq('id', id).maybeSingle()
    const { error } = await this.client.from('items').delete().eq('id', id)
    if (error) tr(error)
    const photos = (it?.photos as string[] | undefined) ?? []
    if (photos.length) await this.client.storage.from(BUCKET).remove(photos)
  }

  // ---------- Teklifler ----------

  async createOffer(workspaceId: string, itemId: string, draft: Parameters<Repository['createOffer']>[2]) {
    const { data, error } = await this.client
      .from('offers')
      .insert({ workspace_id: workspaceId, item_id: itemId, store: draft.store.trim(), url: draft.url?.trim() ?? '', price: draft.price, note: draft.note?.trim() ?? '', is_chosen: false })
      .select()
      .single()
    if (error) tr(error)
    const offer = normOffer(data)
    if (draft.is_chosen) {
      await this.chooseOffer(itemId, offer.id)
      offer.is_chosen = true
    }
    return offer
  }

  async updateOffer(id: string, patch: Parameters<Repository['updateOffer']>[1]) {
    const { data, error } = await this.client.from('offers').update(patch).eq('id', id).select().single()
    if (error) tr(error)
    return normOffer(data)
  }

  async deleteOffer(id: string) {
    const { error } = await this.client.from('offers').delete().eq('id', id)
    if (error) tr(error)
  }

  async chooseOffer(itemId: string, offerId: string | null) {
    const { error } = await this.client.from('offers').update({ is_chosen: false }).eq('item_id', itemId).neq('id', offerId ?? '00000000-0000-0000-0000-000000000000')
    if (error) tr(error)
    if (offerId) {
      const { error: e2 } = await this.client.from('offers').update({ is_chosen: true }).eq('id', offerId)
      if (e2) tr(e2)
    }
  }

  // ---------- Yorumlar ----------

  async createComment(workspaceId: string, itemId: string, body: string, authorName: string) {
    const me = await this.uidOrThrow()
    const { data, error } = await this.client
      .from('comments')
      .insert({ workspace_id: workspaceId, item_id: itemId, body: body.trim(), author_name: authorName, author_id: me })
      .select()
      .single()
    if (error) tr(error)
    return data as Comment
  }

  async deleteComment(id: string) {
    const { error } = await this.client.from('comments').delete().eq('id', id)
    if (error) tr(error)
  }

  // ---------- Fotoğraflar ----------

  async uploadPhoto(workspaceId: string, file: Blob) {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${workspaceId}/${uid()}.${ext}`
    const { error } = await this.client.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'image/jpeg', cacheControl: '31536000' })
    if (error) tr(error)
    return path
  }

  async photoUrl(path: string) {
    if (/^https?:/.test(path)) return path
    const hit = this.urlCache.get(path)
    if (hit && hit.exp > Date.now()) return hit.url
    const { data, error } = await this.client.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 6)
    if (error || !data) return ''
    this.urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 1000 * 60 * 60 * 5 })
    return data.signedUrl
  }

  async deletePhoto(path: string) {
    if (/^https?:/.test(path)) return
    await this.client.storage.from(BUCKET).remove([path])
    this.urlCache.delete(path)
  }

  // ---------- Paylaşım ----------

  async getShared(token: string): Promise<SharedSnapshot | null> {
    const { data, error } = await this.client.rpc('get_shared_workspace', { p_token: token })
    if (error) tr(error)
    if (!data) return null
    const d = data as { workspace: SharedSnapshot['workspace']; categories: Record<string, unknown>[]; items: Record<string, unknown>[] }
    return { workspace: d.workspace, categories: d.categories.map(normCat), items: d.items.map(normItem) }
  }

  // ---------- Hediye listesi ----------

  async regenerateGiftToken(id: string) {
    const { data, error } = await this.client.rpc('regenerate_gift_token', { p_ws: id })
    if (error) tr(error)
    return data as string
  }

  async getGiftList(token: string): Promise<GiftSnapshot | null> {
    const { data, error } = await this.client.rpc('get_gift_list', { p_token: token })
    if (error) tr(error)
    if (!data) return null
    const d = data as GiftSnapshot
    return { ...d, items: d.items.map((i) => ({ ...i, price: num(i.price) })) }
  }

  async claimGift(token: string, itemId: string, guestName: string, note: string) {
    const { error } = await this.client.rpc('claim_gift', { p_token: token, p_item: itemId, p_name: guestName, p_note: note })
    if (error) tr(error)
  }

  async releaseGift(itemId: string) {
    const { error } = await this.client.rpc('release_gift', { p_item: itemId })
    if (error) tr(error)
  }

  // ---------- Gerçek zamanlı ----------

  subscribe(workspaceId: string, onChange: () => void) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const fire = () => {
      clearTimeout(timer)
      timer = setTimeout(onChange, 350)
    }
    const ch = this.client.channel(`ws:${workspaceId}`)
    for (const table of ['categories', 'items', 'offers', 'comments', 'members', 'gift_claims']) {
      ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `workspace_id=eq.${workspaceId}` }, fire)
      ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `workspace_id=eq.${workspaceId}` }, fire)
      // Silme olayları filtrelenemez; RLS nedeniyle yalnızca birincil anahtar gelir.
      ch.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, fire)
    }
    ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'workspaces', filter: `id=eq.${workspaceId}` }, fire)
    ch.subscribe()
    return () => {
      clearTimeout(timer)
      void this.client.removeChannel(ch)
    }
  }

  // ---------- Yedek ----------

  async exportBackup(workspaceId: string): Promise<Backup> {
    const b = await this.loadWorkspace(workspaceId)
    return { app: 'cheasy', version: 1, exported_at: nowIso(), ...b }
  }

  async importBackup(backup: Backup): Promise<Workspace> {
    if (backup?.app !== 'cheasy' || backup.version !== 1 || !backup.workspace) throw new Error('Bu dosya geçerli bir Ev’et yedeği değil.')
    const user = await this.currentUser()
    const ws = await this.createWorkspace({
      name: backup.workspace.name,
      wedding_date: backup.workspace.wedding_date,
      total_budget: backup.workspace.total_budget,
      display_name: user?.display_name ?? '',
      side: null,
    })
    const map = new Map<string, string>()
    const re = (id: string) => {
      if (!map.has(id)) map.set(id, uid())
      return map.get(id)!
    }
    const ins = async (table: string, rows: object[]) => {
      if (!rows.length) return
      const { error } = await this.client.from(table).insert(rows)
      if (error) tr(error)
    }
    await ins('categories', backup.categories.map((c) => ({ ...c, id: re(c.id), workspace_id: ws.id })))
    await ins(
      'items',
      backup.items.map(({ created_by: _cb, ...i }) => ({ ...i, id: re(i.id), workspace_id: ws.id, category_id: re(i.category_id), photos: i.photos.filter((p) => /^https?:/.test(p)) })),
    )
    await ins('offers', backup.offers.map((o) => ({ ...o, id: re(o.id), workspace_id: ws.id, item_id: re(o.item_id) })))
    await ins('comments', backup.comments.map(({ author_id: _a, ...c }) => ({ ...c, id: re(c.id), workspace_id: ws.id, item_id: re(c.item_id), author_id: user?.id })))
    return ws
  }
}
