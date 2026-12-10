import { createStore, del, get, set, type UseStore } from 'idb-keyval'
import type { Backup, Category, Comment, GiftClaim, GiftSnapshot, Item, Member, Offer, SharedSnapshot, Workspace } from '@/types'
import { inviteCode, nowIso, token, uid } from '@/lib/id'
import type { AppUser, Repository, WorkspaceBundle } from './types'

interface LocalDb {
  version: 1
  user: AppUser | null
  /** false: kullanıcı çıkış yaptı ama cihaz kimliği ve verileri korunuyor */
  active?: boolean
  workspaces: Workspace[]
  members: Member[]
  categories: Category[]
  items: Item[]
  offers: Offer[]
  comments: Comment[]
  /** Eski kayıtlarda bulunmayabilir; okunurken tamamlanır */
  gift_claims: GiftClaim[]
}

const emptyDb = (): LocalDb => ({
  version: 1,
  user: null,
  workspaces: [],
  members: [],
  categories: [],
  items: [],
  offers: [],
  comments: [],
  gift_claims: [],
})

/** Hediye listesinden önce kaydedilmiş yerel verilere eksik alanları ekler. */
function upgrade(db: LocalDb): LocalDb {
  db.gift_claims ??= []
  for (const w of db.workspaces) {
    w.gift_token ??= token()
    w.gift_enabled ??= false
    w.gift_show_prices ??= false
  }
  for (const i of db.items) i.gift_listed ??= false
  return db
}

const GIFT_GONE = 'Bu hediye artık listede değil'

const PHOTO_PREFIX = 'local:'

/** Vue proxy'lerini ve tanımsız alanları temizleyip IndexedDB'ye yazılabilir düz nesne üretir. */
function plain<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T)
}

function fail(message: string): never {
  throw new Error(message)
}

/**
 * Tarayıcıda (IndexedDB) çalışan, hesap gerektirmeyen veri katmanı.
 * Tüm yazmalar sıraya alınır; böylece hızlı art arda güncellemeler birbirini ezmez.
 */
export class LocalRepository implements Repository {
  readonly mode = 'local' as const
  private store: UseStore
  private cache: LocalDb | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private authListeners = new Set<(u: AppUser | null) => void>()
  private changeListeners = new Map<string, Set<() => void>>()
  private urlCache = new Map<string, string>()
  private channel: BroadcastChannel | null = null

  constructor(dbName = 'cheasy') {
    this.store = createStore(dbName, 'kv')
    if (typeof BroadcastChannel !== 'undefined') {
      // Aynı cihazdaki diğer sekmeler değişiklikten haberdar olsun
      this.channel = new BroadcastChannel(`${dbName}:changes`)
      this.channel.onmessage = (e: MessageEvent<{ workspaceId: string }>) => {
        this.cache = null
        this.emitChange(e.data.workspaceId, false)
      }
    }
  }

  private async db(): Promise<LocalDb> {
    if (!this.cache) this.cache = upgrade((await get<LocalDb>('db', this.store)) ?? emptyDb())
    return this.cache
  }

  private mutate<T>(fn: (db: LocalDb) => T): Promise<T> {
    const run = this.queue.then(async () => {
      const db = await this.db()
      const result = fn(db)
      await set('db', db, this.store)
      return result
    })
    this.queue = run.catch(() => undefined)
    return run
  }

  /**
   * Bu sekmedeki değişiklikleri yalnızca diğer sekmelere duyurur (bu sekmenin durumu zaten güncel);
   * diğer sekmelerden gelen duyurular dinleyicilere iletilir.
   */
  private emitChange(workspaceId: string, broadcast = true) {
    if (broadcast) this.channel?.postMessage({ workspaceId })
    else this.changeListeners.get(workspaceId)?.forEach((cb) => cb())
  }

  private requireUser(db: LocalDb): AppUser {
    return db.user ?? fail('Önce başlamanız gerekiyor.')
  }

  private wsOf(db: LocalDb, id: string): Workspace {
    return db.workspaces.find((w) => w.id === id) ?? fail('Çeyiz alanı bulunamadı.')
  }

  // ---------- Oturum ----------

  async currentUser() {
    const db = await this.db()
    return db.user && db.active !== false ? { ...db.user } : null
  }

  onAuthChange(cb: (u: AppUser | null) => void) {
    this.authListeners.add(cb)
    return () => this.authListeners.delete(cb)
  }

  /** Yerel modda "hesapsız başla": cihaz kullanıcısını oluşturur. */
  async startGuest(displayName: string): Promise<AppUser> {
    const user = await this.mutate((db) => {
      db.user = db.user ?? { id: uid(), email: null, display_name: displayName.trim() || 'Ben' }
      db.active = true
      db.user.display_name = displayName.trim() || db.user.display_name
      return { ...db.user }
    })
    this.authListeners.forEach((cb) => cb(user))
    return user
  }

  async signInWithPassword(): Promise<void> {
    fail('Hesapla giriş için Supabase bağlantısı gerekli.')
  }
  async signUp(): Promise<{ needsConfirmation: boolean }> {
    fail('Hesap oluşturmak için Supabase bağlantısı gerekli.')
  }
  async signInWithGoogle(): Promise<void> {
    fail('Google ile giriş için bulut senkronu gerekir.')
  }

  async signInWithMagicLink(): Promise<void> {
    fail('Hesapla giriş için Supabase bağlantısı gerekli.')
  }
  async resetPassword(): Promise<void> {
    fail('Hesapla giriş için Supabase bağlantısı gerekli.')
  }

  async signOut() {
    // Yerel modda çıkış verileri silmez; yalnızca karşılama ekranına döner.
    await this.mutate((db) => {
      db.active = false
    })
    this.authListeners.forEach((cb) => cb(null))
  }

  async updatePassword(): Promise<void> {
    fail('Şifre yalnızca hesapla girişte kullanılır.')
  }

  async updateDisplayName(name: string) {
    await this.mutate((db) => {
      const u = this.requireUser(db)
      u.display_name = name.trim() || u.display_name
      db.members.filter((m) => m.user_id === u.id).forEach((m) => (m.display_name = u.display_name))
    })
  }

  // ---------- Alanlar ----------

  async listWorkspaces() {
    const db = await this.db()
    const ids = new Set(db.members.filter((m) => m.user_id === db.user?.id).map((m) => m.workspace_id))
    return db.workspaces.filter((w) => ids.has(w.id)).map((w) => ({ ...w }))
  }

  async createWorkspace(input: Parameters<Repository['createWorkspace']>[0]) {
    input = plain(input)
    const ws = await this.mutate((db) => {
      const user = this.requireUser(db)
      const w: Workspace = {
        id: uid(),
        name: input.name.trim() || 'Çeyizimiz',
        wedding_date: input.wedding_date || null,
        total_budget: Math.max(0, input.total_budget || 0),
        currency: 'TRY',
        invite_code: inviteCode(),
        share_token: token(),
        share_enabled: false,
        share_show_prices: true,
        gift_token: token(),
        gift_enabled: false,
        gift_show_prices: false,
        owner_id: user.id,
        created_at: nowIso(),
      }
      db.workspaces.push(w)
      db.members.push({
        workspace_id: w.id,
        user_id: user.id,
        role: 'owner',
        display_name: input.display_name.trim() || user.display_name,
        side: input.side,
        joined_at: nowIso(),
      })
      return { ...w }
    })
    return ws
  }

  async updateWorkspace(id: string, patch: Parameters<Repository['updateWorkspace']>[1]) {
    patch = plain(patch)
    const ws = await this.mutate((db) => {
      const w = this.wsOf(db, id)
      Object.assign(w, patch)
      return { ...w }
    })
    this.emitChange(id)
    return ws
  }

  async regenerateInviteCode(id: string) {
    return this.mutate((db) => (this.wsOf(db, id).invite_code = inviteCode()))
  }

  async regenerateShareToken(id: string) {
    return this.mutate((db) => (this.wsOf(db, id).share_token = token()))
  }

  async joinWorkspace(code: string) {
    // Yerel modda veriler tek cihazdadır; aynı cihazdaki bir alana kodla katılmak anlamlı değildir.
    const db = await this.db()
    const w = db.workspaces.find((x) => x.invite_code === code.trim().toUpperCase())
    if (!w) fail('Davet ile eşinize katılmak için iki cihazın da hesapla (bulut modunda) giriş yapması gerekir.')
    return { ...w }
  }

  async removeMember(): Promise<string> {
    fail('Bu cihazda modunda başka üye yoktur.')
  }

  async leaveWorkspace(id: string) {
    await this.deleteWorkspace(id)
  }

  async deleteWorkspace(id: string) {
    const photos: string[] = []
    await this.mutate((db) => {
      db.items.filter((i) => i.workspace_id === id).forEach((i) => photos.push(...i.photos))
      db.workspaces = db.workspaces.filter((w) => w.id !== id)
      db.members = db.members.filter((m) => m.workspace_id !== id)
      db.categories = db.categories.filter((c) => c.workspace_id !== id)
      db.items = db.items.filter((i) => i.workspace_id !== id)
      db.offers = db.offers.filter((o) => o.workspace_id !== id)
      db.comments = db.comments.filter((c) => c.workspace_id !== id)
      db.gift_claims = db.gift_claims.filter((g) => g.workspace_id !== id)
    })
    await Promise.all(photos.map((p) => this.deletePhoto(p)))
  }

  async loadWorkspace(id: string): Promise<WorkspaceBundle> {
    const db = await this.db()
    const workspace = this.wsOf(db, id)
    const clone = <T>(arr: T[]) => arr.map((x) => structuredClone(x))
    return {
      workspace: { ...workspace },
      members: clone(db.members.filter((m) => m.workspace_id === id)),
      categories: clone(db.categories.filter((c) => c.workspace_id === id)),
      items: clone(db.items.filter((i) => i.workspace_id === id)),
      offers: clone(db.offers.filter((o) => o.workspace_id === id)),
      comments: clone(db.comments.filter((c) => c.workspace_id === id)),
      gift_claims: clone(db.gift_claims.filter((g) => g.workspace_id === id)),
    }
  }

  async updateMember(workspaceId: string, patch: Partial<Pick<Member, 'display_name' | 'side'>>) {
    patch = plain(patch)
    await this.mutate((db) => {
      const user = this.requireUser(db)
      const m = db.members.find((x) => x.workspace_id === workspaceId && x.user_id === user.id)
      if (m) Object.assign(m, patch)
    })
    this.emitChange(workspaceId)
  }

  // ---------- Kategoriler ----------

  async createCategory(workspaceId: string, input: Parameters<Repository['createCategory']>[1]) {
    input = plain(input)
    const cat = await this.mutate((db) => {
      const max = Math.max(-1, ...db.categories.filter((c) => c.workspace_id === workspaceId).map((c) => c.sort_order))
      const c: Category = {
        id: uid(),
        workspace_id: workspaceId,
        name: input.name.trim(),
        icon: input.icon,
        color: input.color,
        budget_limit: input.budget_limit ?? null,
        sort_order: input.sort_order ?? max + 1,
        created_at: nowIso(),
      }
      db.categories.push(c)
      return { ...c }
    })
    this.emitChange(workspaceId)
    return cat
  }

  async createCategoriesBulk(workspaceId: string, cats: Parameters<Repository['createCategoriesBulk']>[1]) {
    cats = plain(cats)
    await this.mutate((db) => {
      const user = db.user
      let order = Math.max(-1, ...db.categories.filter((c) => c.workspace_id === workspaceId).map((c) => c.sort_order)) + 1
      for (const input of cats) {
        const c: Category = {
          id: uid(),
          workspace_id: workspaceId,
          name: input.name,
          icon: input.icon,
          color: input.color,
          budget_limit: input.budget_limit ?? null,
          sort_order: order++,
          created_at: nowIso(),
        }
        db.categories.push(c)
        input.items.forEach((name, idx) => db.items.push(newItem(workspaceId, { name, category_id: c.id, sort_order: idx }, user?.id ?? null)))
      }
    })
    this.emitChange(workspaceId)
  }

  async updateCategory(id: string, patch: Parameters<Repository['updateCategory']>[1]) {
    patch = plain(patch)
    const cat = await this.mutate((db) => {
      const c = db.categories.find((x) => x.id === id) ?? fail('Kategori bulunamadı.')
      Object.assign(c, patch)
      return { ...c }
    })
    this.emitChange(cat.workspace_id)
    return cat
  }

  async deleteCategory(id: string) {
    const photos: string[] = []
    const wsId = await this.mutate((db) => {
      const c = db.categories.find((x) => x.id === id)
      if (!c) return null
      const itemIds = new Set(db.items.filter((i) => i.category_id === id).map((i) => i.id))
      db.items.filter((i) => itemIds.has(i.id)).forEach((i) => photos.push(...i.photos))
      db.categories = db.categories.filter((x) => x.id !== id)
      db.items = db.items.filter((i) => !itemIds.has(i.id))
      db.offers = db.offers.filter((o) => !itemIds.has(o.item_id))
      db.comments = db.comments.filter((o) => !itemIds.has(o.item_id))
      return c.workspace_id
    })
    await Promise.all(photos.map((p) => this.deletePhoto(p)))
    if (wsId) this.emitChange(wsId)
  }

  async reorderCategories(workspaceId: string, orderedIds: string[]) {
    await this.mutate((db) => {
      orderedIds.forEach((id, idx) => {
        const c = db.categories.find((x) => x.id === id && x.workspace_id === workspaceId)
        if (c) c.sort_order = idx
      })
    })
    this.emitChange(workspaceId)
  }

  // ---------- Ürünler ----------

  async createItem(workspaceId: string, draft: Parameters<Repository['createItem']>[1]) {
    draft = plain(draft)
    const item = await this.mutate((db) => {
      if (!db.categories.some((c) => c.id === draft.category_id)) fail('Kategori bulunamadı.')
      const max = Math.max(-1, ...db.items.filter((i) => i.category_id === draft.category_id).map((i) => i.sort_order))
      const it = newItem(workspaceId, { sort_order: max + 1, ...draft }, db.user?.id ?? null)
      db.items.push(it)
      return structuredClone(it)
    })
    this.emitChange(workspaceId)
    return item
  }

  async updateItem(id: string, patch: Parameters<Repository['updateItem']>[1]) {
    patch = plain(patch)
    const item = await this.mutate((db) => {
      const it = db.items.find((x) => x.id === id) ?? fail('Ürün bulunamadı.')
      Object.assign(it, patch, { updated_at: nowIso() })
      return structuredClone(it)
    })
    this.emitChange(item.workspace_id)
    return item
  }

  async deleteItem(id: string) {
    let photos: string[] = []
    const wsId = await this.mutate((db) => {
      const it = db.items.find((x) => x.id === id)
      if (!it) return null
      photos = it.photos
      db.items = db.items.filter((x) => x.id !== id)
      db.offers = db.offers.filter((o) => o.item_id !== id)
      db.comments = db.comments.filter((c) => c.item_id !== id)
      db.gift_claims = db.gift_claims.filter((g) => g.item_id !== id)
      return it.workspace_id
    })
    await Promise.all(photos.map((p) => this.deletePhoto(p)))
    if (wsId) this.emitChange(wsId)
  }

  // ---------- Teklifler ----------

  async createOffer(workspaceId: string, itemId: string, draft: Parameters<Repository['createOffer']>[2]) {
    draft = plain(draft)
    const offer = await this.mutate((db) => {
      const o: Offer = {
        id: uid(),
        item_id: itemId,
        workspace_id: workspaceId,
        store: draft.store.trim(),
        url: draft.url?.trim() ?? '',
        price: draft.price,
        note: draft.note?.trim() ?? '',
        is_chosen: false,
        created_at: nowIso(),
      }
      db.offers.push(o)
      return { ...o }
    })
    if (draft.is_chosen) await this.chooseOffer(itemId, offer.id)
    else this.emitChange(workspaceId)
    return { ...offer, is_chosen: !!draft.is_chosen }
  }

  async updateOffer(id: string, patch: Parameters<Repository['updateOffer']>[1]) {
    patch = plain(patch)
    const offer = await this.mutate((db) => {
      const o = db.offers.find((x) => x.id === id) ?? fail('Teklif bulunamadı.')
      Object.assign(o, patch)
      return { ...o }
    })
    this.emitChange(offer.workspace_id)
    return offer
  }

  async deleteOffer(id: string) {
    const wsId = await this.mutate((db) => {
      const o = db.offers.find((x) => x.id === id)
      db.offers = db.offers.filter((x) => x.id !== id)
      return o?.workspace_id ?? null
    })
    if (wsId) this.emitChange(wsId)
  }

  async chooseOffer(itemId: string, offerId: string | null) {
    const wsId = await this.mutate((db) => {
      let ws: string | null = null
      db.offers
        .filter((o) => o.item_id === itemId)
        .forEach((o) => {
          o.is_chosen = o.id === offerId
          ws = o.workspace_id
        })
      return ws
    })
    if (wsId) this.emitChange(wsId)
  }

  // ---------- Yorumlar ----------

  async createComment(workspaceId: string, itemId: string, body: string, authorName: string) {
    const c = await this.mutate((db) => {
      const comment: Comment = {
        id: uid(),
        item_id: itemId,
        workspace_id: workspaceId,
        author_id: db.user?.id ?? null,
        author_name: authorName,
        body: body.trim(),
        created_at: nowIso(),
      }
      db.comments.push(comment)
      return { ...comment }
    })
    this.emitChange(workspaceId)
    return c
  }

  async deleteComment(id: string) {
    const wsId = await this.mutate((db) => {
      const c = db.comments.find((x) => x.id === id)
      db.comments = db.comments.filter((x) => x.id !== id)
      return c?.workspace_id ?? null
    })
    if (wsId) this.emitChange(wsId)
  }

  // ---------- Fotoğraflar ----------

  async uploadPhoto(_workspaceId: string, file: Blob) {
    const id = uid()
    await set(`photo:${id}`, file, this.store)
    return `${PHOTO_PREFIX}${id}`
  }

  async photoUrl(path: string) {
    if (!path.startsWith(PHOTO_PREFIX)) return path
    const cached = this.urlCache.get(path)
    if (cached) return cached
    const blob = await get<Blob>(`photo:${path.slice(PHOTO_PREFIX.length)}`, this.store)
    if (!blob) return ''
    const url = URL.createObjectURL(blob)
    this.urlCache.set(path, url)
    return url
  }

  async deletePhoto(path: string) {
    if (!path.startsWith(PHOTO_PREFIX)) return
    await del(`photo:${path.slice(PHOTO_PREFIX.length)}`, this.store)
    const cached = this.urlCache.get(path)
    if (cached) URL.revokeObjectURL(cached)
    this.urlCache.delete(path)
  }

  // ---------- Paylaşım ----------

  async getShared(shareToken: string): Promise<SharedSnapshot | null> {
    const db = await this.db()
    const w = db.workspaces.find((x) => x.share_token === shareToken && x.share_enabled)
    if (!w) return null
    const hide = !w.share_show_prices
    return {
      workspace: { name: w.name, wedding_date: w.wedding_date, currency: w.currency, share_show_prices: w.share_show_prices },
      categories: db.categories.filter((c) => c.workspace_id === w.id).map((c) => ({ ...c, budget_limit: hide ? null : c.budget_limit })),
      items: db.items
        .filter((i) => i.workspace_id === w.id)
        .map((i) => ({ ...i, planned_price: hide ? null : i.planned_price, actual_price: hide ? null : i.actual_price, notes: '' })),
    }
  }

  // ---------- Hediye listesi ----------

  async regenerateGiftToken(id: string) {
    const t = await this.mutate((db) => (this.wsOf(db, id).gift_token = token()))
    this.emitChange(id)
    return t
  }

  async getGiftList(giftToken: string): Promise<GiftSnapshot | null> {
    const db = await this.db()
    const w = db.workspaces.find((x) => x.gift_token === giftToken && x.gift_enabled)
    if (!w) return null
    const items = db.items.filter((i) => i.workspace_id === w.id && i.gift_listed).sort((a, b) => a.sort_order - b.sort_order)
    const catIds = new Set(items.map((i) => i.category_id))
    const claimed = new Set(db.gift_claims.map((g) => g.item_id))
    return {
      workspace: { name: w.name, wedding_date: w.wedding_date, currency: w.currency, gift_show_prices: w.gift_show_prices },
      categories: db.categories
        .filter((c) => catIds.has(c.id))
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(({ id, name, icon, color, sort_order }) => ({ id, name, icon, color, sort_order })),
      items: items.map((i) => ({
        id: i.id,
        category_id: i.category_id,
        name: i.name,
        quantity: i.quantity,
        url: i.url,
        sort_order: i.sort_order,
        price: w.gift_show_prices ? (i.actual_price ?? i.planned_price) : null,
        claimed: claimed.has(i.id) || i.status === 'bought' || i.status === 'gifted',
      })),
    }
  }

  async claimGift(giftToken: string, itemId: string, guestName: string, note: string) {
    const name = guestName.trim()
    const text = note.trim()
    if (name.length < 1 || name.length > 80) fail('Lütfen adınızı yazın')
    if (text.length > 1000) fail('Not çok uzun')
    const wsId = await this.mutate((db) => {
      const w = db.workspaces.find((x) => x.gift_token === giftToken && x.gift_enabled)
      const it = w && db.items.find((i) => i.id === itemId && i.workspace_id === w.id && i.gift_listed)
      if (!w || !it) fail(GIFT_GONE)
      if (db.gift_claims.some((g) => g.item_id === itemId) || it.status === 'bought' || it.status === 'gifted') fail('Bu hediye az önce seçildi')
      db.gift_claims.push({ id: uid(), item_id: itemId, workspace_id: w.id, guest_name: name, note: text, created_at: nowIso() })
      Object.assign(it, { status: 'gifted', purchased_at: it.purchased_at ?? nowIso(), updated_at: nowIso() })
      return w.id
    })
    this.emitChange(wsId)
  }

  async releaseGift(itemId: string) {
    const wsId = await this.mutate((db) => {
      const it = db.items.find((i) => i.id === itemId) ?? fail('Ürün bulunamadı.')
      const before = db.gift_claims.length
      db.gift_claims = db.gift_claims.filter((g) => g.item_id !== itemId)
      if (db.gift_claims.length !== before) Object.assign(it, { status: 'todo', purchased_at: null, updated_at: nowIso() })
      return it.workspace_id
    })
    this.emitChange(wsId)
  }

  // ---------- Gerçek zamanlı ----------

  subscribe(workspaceId: string, onChange: () => void) {
    let set = this.changeListeners.get(workspaceId)
    if (!set) this.changeListeners.set(workspaceId, (set = new Set()))
    set.add(onChange)
    return () => set!.delete(onChange)
  }

  // ---------- Yedek ----------

  async exportBackup(workspaceId: string): Promise<Backup> {
    const b = await this.loadWorkspace(workspaceId)
    return { app: 'cheasy', version: 1, exported_at: nowIso(), ...b }
  }

  async importBackup(backup: Backup): Promise<Workspace> {
    backup = plain(backup)
    if (backup?.app !== 'cheasy' || backup.version !== 1 || !backup.workspace) fail('Bu dosya geçerli bir Ev’et yedeği değil.')
    return this.mutate((db) => {
      const user = this.requireUser(db)
      // Çakışmayı önlemek için tüm kimlikler yenilenir.
      const map = new Map<string, string>()
      const re = (id: string) => {
        if (!map.has(id)) map.set(id, uid())
        return map.get(id)!
      }
      const wsId = re(backup.workspace.id)
      const ws: Workspace = {
        ...backup.workspace,
        id: wsId,
        owner_id: user.id,
        invite_code: inviteCode(),
        share_token: token(),
        share_enabled: false,
        gift_token: token(),
        gift_enabled: false,
        gift_show_prices: backup.workspace.gift_show_prices ?? false,
      }
      db.workspaces.push(ws)
      db.members.push({ workspace_id: wsId, user_id: user.id, role: 'owner', display_name: user.display_name, side: null, joined_at: nowIso() })
      backup.categories.forEach((c) => db.categories.push({ ...c, id: re(c.id), workspace_id: wsId }))
      backup.items.forEach((i) =>
        db.items.push({ ...i, gift_listed: i.gift_listed ?? false, id: re(i.id), workspace_id: wsId, category_id: re(i.category_id), photos: i.photos.filter((p) => /^https?:/.test(p)) }),
      )
      backup.offers.forEach((o) => db.offers.push({ ...o, id: re(o.id), workspace_id: wsId, item_id: re(o.item_id) }))
      backup.comments.forEach((c) => db.comments.push({ ...c, id: re(c.id), workspace_id: wsId, item_id: re(c.item_id) }))
      return { ...ws }
    })
  }
}

export function newItem(workspaceId: string, draft: Parameters<Repository['createItem']>[1], userId: string | null): Item {
  const now = nowIso()
  return {
    id: uid(),
    workspace_id: workspaceId,
    category_id: draft.category_id,
    name: draft.name.trim(),
    status: draft.status ?? 'todo',
    priority: draft.priority ?? 'nice',
    side: draft.side ?? 'shared',
    quantity: Math.max(1, draft.quantity ?? 1),
    planned_price: draft.planned_price ?? null,
    actual_price: draft.actual_price ?? null,
    store: draft.store?.trim() ?? '',
    url: draft.url?.trim() ?? '',
    notes: draft.notes?.trim() ?? '',
    photos: draft.photos ?? [],
    purchased_at: draft.purchased_at ?? null,
    sort_order: draft.sort_order ?? 0,
    gift_listed: draft.gift_listed ?? false,
    created_by: draft.created_by ?? userId,
    created_at: now,
    updated_at: now,
  }
}
