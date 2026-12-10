import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Category, Comment, GiftClaim, Item, ItemDraft, ItemStatus, Member, NewCategory, Offer, OfferDraft, Workspace } from '@/types'
import type { NewWorkspace, WorkspacePatch } from '@/repo/types'
import { bySide, categoryStats, effectivePrice, totals } from '@/lib/budget'
import { nowIso } from '@/lib/id'
import { useSession } from './session'
import { useToast } from './toast'

const LAST_KEY = 'cheasy:workspace'

export const useWorkspace = defineStore('workspace', () => {
  const session = useSession()
  const toast = useToast()

  const list = ref<Workspace[]>([])
  const workspace = ref<Workspace | null>(null)
  const members = ref<Member[]>([])
  const categories = ref<Category[]>([])
  const items = ref<Item[]>([])
  const offers = ref<Offer[]>([])
  const comments = ref<Comment[]>([])
  const giftClaims = ref<GiftClaim[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  let unsubscribe: (() => void) | null = null
  let pending = 0

  const repo = () => session.r()
  const wsId = () => workspace.value?.id ?? (() => { throw new Error('Çeyiz alanı seçilmedi.') })()

  // ---------- Türetilmiş veriler ----------

  const sortedCategories = computed(() => [...categories.value].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)))
  const summary = computed(() => totals(items.value, offers.value, workspace.value?.total_budget ?? 0))
  const perCategory = computed(() => categoryStats(sortedCategories.value, items.value, offers.value))
  const sideSplit = computed(() => bySide(items.value, offers.value))
  const me = computed(() => members.value.find((m) => m.user_id === session.user?.id) ?? null)
  const isOwner = computed(() => me.value?.role === 'owner')
  /** Bir listede en fazla 2 kişi olur (veritabanında da zorunlu) */
  const MAX_MEMBERS = 2
  const isFull = computed(() => members.value.length >= MAX_MEMBERS)
  const partner = computed(() => members.value.find((m) => m.user_id !== session.user?.id) ?? null)
  const priceOf = (it: Item) => effectivePrice(it, offers.value)
  const itemById = (id: string) => items.value.find((i) => i.id === id)
  const categoryById = (id: string) => categories.value.find((c) => c.id === id)
  const offersFor = (itemId: string) => offers.value.filter((o) => o.item_id === itemId).sort((a, b) => a.price - b.price)
  const commentsFor = (itemId: string) => comments.value.filter((c) => c.item_id === itemId).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const claimFor = (itemId: string) => giftClaims.value.find((g) => g.item_id === itemId)
  const itemsIn = (categoryId: string) => items.value.filter((i) => i.category_id === categoryId)

  // ---------- Yükleme ----------

  async function refreshList() {
    list.value = await repo().listWorkspaces()
    return list.value
  }

  async function open(id: string) {
    loading.value = true
    try {
      const b = await repo().loadWorkspace(id)
      // Önceki oturumda "Geri al" süresi dolmadan sayfa kapandıysa silmeler yarım kalmış olabilir
      const unfinished = new Set(journal().filter((j) => j.ws === id).map((j) => j.id))
      workspace.value = b.workspace
      members.value = b.members
      categories.value = b.categories
      items.value = b.items.filter((i) => !unfinished.has(i.id))
      offers.value = b.offers.filter((o) => !unfinished.has(o.item_id))
      comments.value = b.comments.filter((c) => !unfinished.has(c.item_id))
      giftClaims.value = b.gift_claims
      loaded.value = true
      for (const itemId of unfinished) void commitDelete(itemId).catch(() => {})
      localStorage.setItem(LAST_KEY, id)
      unsubscribe?.()
      unsubscribe = repo().subscribe(id, () => {
        if (pending === 0) void reload()
      })
    } finally {
      loading.value = false
    }
  }

  async function reload() {
    if (!workspace.value) return
    try {
      const b = await repo().loadWorkspace(workspace.value.id)
      if (pending > 0) return
      const hidden = (itemId: string) => pendingDeletes.has(itemId)
      workspace.value = b.workspace
      members.value = b.members
      categories.value = b.categories
      items.value = b.items.filter((i) => !hidden(i.id))
      offers.value = b.offers.filter((o) => !hidden(o.item_id))
      comments.value = b.comments.filter((c) => !hidden(c.item_id))
      giftClaims.value = b.gift_claims
    } catch {
      /* arka plan yenilemesi sessizce başarısız olabilir */
    }
  }

  /** Son açılan alanı veya ilk alanı açar. Alan yoksa false döner. */
  async function ensureOpen(): Promise<boolean> {
    if (workspace.value && loaded.value) return true
    const all = await refreshList()
    if (!all.length) return false
    const last = localStorage.getItem(LAST_KEY)
    await open(all.find((w) => w.id === last)?.id ?? all[0].id)
    return true
  }

  function reset() {
    unsubscribe?.()
    unsubscribe = null
    workspace.value = null
    members.value = []
    categories.value = []
    items.value = []
    offers.value = []
    comments.value = []
    giftClaims.value = []
    loaded.value = false
    list.value = []
  }

  /** İyimser güncelleme: önce ekranı değiştir, hata olursa geri al. */
  async function optimistic<T>(apply: () => () => void, run: () => Promise<T>, errorPrefix?: string): Promise<T | undefined> {
    const rollback = apply()
    pending++
    try {
      return await run()
    } catch (e) {
      rollback()
      toast.error(errorPrefix ? `${errorPrefix}: ${(e as Error).message}` : e)
      return undefined
    } finally {
      pending--
    }
  }

  // ---------- Alan ----------

  async function create(input: NewWorkspace) {
    const w = await repo().createWorkspace(input)
    await refreshList()
    await open(w.id)
    return w
  }

  async function updateWorkspace(patch: WorkspacePatch) {
    const prev = workspace.value ? { ...workspace.value } : null
    return optimistic(
      () => {
        if (workspace.value) Object.assign(workspace.value, patch)
        return () => (workspace.value = prev)
      },
      async () => {
        const w = await repo().updateWorkspace(wsId(), patch)
        workspace.value = w
        const idx = list.value.findIndex((x) => x.id === w.id)
        if (idx >= 0) list.value[idx] = w
        return w
      },
    )
  }

  async function regenerateInvite() {
    const code = await repo().regenerateInviteCode(wsId())
    if (workspace.value) workspace.value.invite_code = code
    return code
  }

  async function removeMember(userId: string) {
    const code = await repo().removeMember(wsId(), userId)
    members.value = members.value.filter((m) => m.user_id !== userId)
    if (workspace.value) workspace.value.invite_code = code
  }

  async function regenerateShare() {
    const t = await repo().regenerateShareToken(wsId())
    if (workspace.value) workspace.value.share_token = t
    return t
  }

  async function regenerateGift() {
    const t = await repo().regenerateGiftToken(wsId())
    if (workspace.value) workspace.value.gift_token = t
    return t
  }

  /** Bir misafirin seçimini kaldırır; ürün yeniden seçilebilir ve "Alınacak" olur. */
  async function releaseGift(itemId: string) {
    const prevClaims = giftClaims.value
    const item = itemById(itemId)
    const prev = item && { status: item.status, purchased_at: item.purchased_at }
    return optimistic(
      () => {
        giftClaims.value = giftClaims.value.filter((g) => g.item_id !== itemId)
        if (item) Object.assign(item, { status: 'todo', purchased_at: null })
        return () => {
          giftClaims.value = prevClaims
          if (item && prev) Object.assign(item, prev)
        }
      },
      () => repo().releaseGift(itemId),
    )
  }

  async function join(code: string, name: string, side: Member['side']) {
    const w = await repo().joinWorkspace(code, name, side)
    await refreshList()
    await open(w.id)
    return w
  }

  async function updateMe(patch: Partial<Pick<Member, 'display_name' | 'side'>>) {
    await repo().updateMember(wsId(), patch)
    if (me.value) Object.assign(me.value, patch)
  }

  async function removeWorkspace() {
    const id = wsId()
    if (isOwner.value) await repo().deleteWorkspace(id)
    else await repo().leaveWorkspace(id)
    localStorage.removeItem(LAST_KEY)
    reset()
  }

  // ---------- Kategoriler ----------

  async function addCategory(input: NewCategory) {
    const c = await repo().createCategory(wsId(), input)
    categories.value.push(c)
    return c
  }

  async function addTemplate(cats: Array<NewCategory & { items: string[] }>) {
    await repo().createCategoriesBulk(wsId(), cats)
    await reload()
  }

  async function updateCategory(id: string, patch: Partial<Category>) {
    const c = categoryById(id)
    const prev = c ? { ...c } : null
    return optimistic(
      () => {
        if (c) Object.assign(c, patch)
        return () => c && prev && Object.assign(c, prev)
      },
      () => repo().updateCategory(id, patch),
    )
  }

  async function removeCategory(id: string) {
    const prevCats = categories.value
    const prevItems = items.value
    return optimistic(
      () => {
        const ids = new Set(items.value.filter((i) => i.category_id === id).map((i) => i.id))
        categories.value = categories.value.filter((c) => c.id !== id)
        items.value = items.value.filter((i) => i.category_id !== id)
        offers.value = offers.value.filter((o) => !ids.has(o.item_id))
        comments.value = comments.value.filter((o) => !ids.has(o.item_id))
        return () => {
          categories.value = prevCats
          items.value = prevItems
        }
      },
      () => repo().deleteCategory(id),
    )
  }

  async function reorderCategories(orderedIds: string[]) {
    const prev = categories.value.map((c) => ({ id: c.id, sort_order: c.sort_order }))
    return optimistic(
      () => {
        orderedIds.forEach((id, idx) => {
          const c = categoryById(id)
          if (c) c.sort_order = idx
        })
        return () => prev.forEach((p) => { const c = categoryById(p.id); if (c) c.sort_order = p.sort_order })
      },
      () => repo().reorderCategories(wsId(), orderedIds),
    )
  }

  // ---------- Ürünler ----------

  async function addItem(draft: ItemDraft) {
    const it = await repo().createItem(wsId(), draft)
    items.value.push(it)
    return it
  }

  async function updateItem(id: string, patch: Partial<Item>) {
    const it = itemById(id)
    const prev = it ? (JSON.parse(JSON.stringify(it)) as Item) : null
    return optimistic(
      () => {
        if (it) Object.assign(it, patch, { updated_at: nowIso() })
        return () => it && prev && Object.assign(it, prev)
      },
      async () => {
        const saved = await repo().updateItem(id, patch)
        if (it) Object.assign(it, saved)
        return saved
      },
    )
  }

  function setStatus(id: string, status: ItemStatus) {
    const patch: Partial<Item> = { status }
    const it = itemById(id)
    if ((status === 'bought' || status === 'gifted') && !it?.purchased_at) patch.purchased_at = nowIso()
    if (status === 'todo' || status === 'researching') patch.purchased_at = null
    return updateItem(id, patch)
  }

  /** Silme kısa bir süre bekletilir; bu sürede "Geri al" ile vazgeçilebilir. */
  const pendingDeletes = new Map<string, { timer: ReturnType<typeof setTimeout>; restore: () => void }>()
  const UNDO_MS = 5000

  /**
   * Bekleyen silmelerin kalıcı günlüğü. Sayfa bekleme süresi içinde kapanırsa ağ isteği yarıda kalır;
   * günlükteki silmeler alan bir sonraki açılışta tamamlanır.
   */
  const JOURNAL_KEY = 'cheasy:pending-deletes'
  type JournalEntry = { id: string; ws: string }
  function journal(): JournalEntry[] {
    try {
      const v = JSON.parse(localStorage.getItem(JOURNAL_KEY) ?? '[]')
      return Array.isArray(v) ? v : []
    } catch {
      return []
    }
  }
  function setJournal(list: JournalEntry[]) {
    if (list.length) localStorage.setItem(JOURNAL_KEY, JSON.stringify(list))
    else localStorage.removeItem(JOURNAL_KEY)
  }
  function unjournal(id: string) {
    setJournal(journal().filter((j) => j.id !== id))
  }
  async function commitDelete(id: string) {
    await repo().deleteItem(id)
    unjournal(id)
  }

  function removeItem(id: string) {
    const item = itemById(id)
    if (!item) return
    const snapshot = {
      item,
      offers: offers.value.filter((o) => o.item_id === id),
      comments: comments.value.filter((c) => c.item_id === id),
    }
    items.value = items.value.filter((i) => i.id !== id)
    offers.value = offers.value.filter((o) => o.item_id !== id)
    comments.value = comments.value.filter((c) => c.item_id !== id)
    const restore = () => {
      items.value.push(snapshot.item)
      offers.value.push(...snapshot.offers)
      comments.value.push(...snapshot.comments)
    }
    const timer = setTimeout(async () => {
      pendingDeletes.delete(id)
      try {
        await commitDelete(id)
      } catch (e) {
        unjournal(id)
        restore()
        toast.error(e)
      }
    }, UNDO_MS)
    pendingDeletes.set(id, { timer, restore })
    setJournal([...journal().filter((j) => j.id !== id), { id, ws: item.workspace_id }])
    toast.push(`“${item.name}” silindi`, 'info', { label: 'Geri al', run: () => undoRemove(id) }, UNDO_MS - 2200)
  }

  function undoRemove(id: string) {
    const p = pendingDeletes.get(id)
    if (!p) return
    clearTimeout(p.timer)
    pendingDeletes.delete(id)
    unjournal(id)
    p.restore()
  }

  /** Bekleyen silmeleri hemen uygular (ör. sayfa kapanırken). */
  function flushDeletes() {
    for (const [id, p] of pendingDeletes) {
      clearTimeout(p.timer)
      // En iyi çaba: istek yarıda kalırsa günlük bir sonraki açılışta tamamlar
      void commitDelete(id).catch(() => {})
    }
    pendingDeletes.clear()
  }
  if (typeof window !== 'undefined') window.addEventListener('pagehide', flushDeletes)

  async function duplicateItem(id: string) {
    const it = itemById(id)
    if (!it) return
    const { id: _id, workspace_id: _w, created_at: _c, updated_at: _u, photos: _p, ...rest } = it
    return addItem({ ...rest, name: `${it.name} (kopya)`, status: 'todo', purchased_at: null, actual_price: null, photos: [] })
  }

  // ---------- Teklifler ----------

  async function addOffer(itemId: string, draft: OfferDraft) {
    const o = await repo().createOffer(wsId(), itemId, draft)
    if (o.is_chosen) offers.value.forEach((x) => x.item_id === itemId && (x.is_chosen = false))
    offers.value.push(o)
    return o
  }

  async function updateOffer(id: string, patch: Partial<Offer>) {
    const o = offers.value.find((x) => x.id === id)
    const prev = o ? { ...o } : null
    return optimistic(
      () => {
        if (o) Object.assign(o, patch)
        return () => o && prev && Object.assign(o, prev)
      },
      () => repo().updateOffer(id, patch),
    )
  }

  async function removeOffer(id: string) {
    const prev = offers.value
    return optimistic(
      () => {
        offers.value = offers.value.filter((o) => o.id !== id)
        return () => (offers.value = prev)
      },
      () => repo().deleteOffer(id),
    )
  }

  async function chooseOffer(itemId: string, offerId: string | null) {
    const prev = offers.value.map((o) => ({ ...o }))
    return optimistic(
      () => {
        offers.value.forEach((o) => {
          if (o.item_id === itemId) o.is_chosen = o.id === offerId
        })
        return () => (offers.value = prev)
      },
      () => repo().chooseOffer(itemId, offerId),
    )
  }

  // ---------- Yorumlar ----------

  async function addComment(itemId: string, body: string) {
    const name = me.value?.display_name || session.user?.display_name || 'Ben'
    const c = await repo().createComment(wsId(), itemId, body, name)
    comments.value.push(c)
    return c
  }

  async function removeComment(id: string) {
    const prev = comments.value
    return optimistic(
      () => {
        comments.value = comments.value.filter((c) => c.id !== id)
        return () => (comments.value = prev)
      },
      () => repo().deleteComment(id),
    )
  }

  return {
    list,
    workspace,
    members,
    removeMember,
    isFull,
    partner,
    categories,
    items,
    offers,
    comments,
    giftClaims,
    claimFor,
    regenerateGift,
    releaseGift,
    loading,
    loaded,
    sortedCategories,
    summary,
    perCategory,
    sideSplit,
    me,
    isOwner,
    priceOf,
    itemById,
    categoryById,
    offersFor,
    commentsFor,
    itemsIn,
    refreshList,
    open,
    reload,
    ensureOpen,
    reset,
    create,
    updateWorkspace,
    regenerateInvite,
    regenerateShare,
    join,
    updateMe,
    removeWorkspace,
    addCategory,
    addTemplate,
    updateCategory,
    removeCategory,
    reorderCategories,
    addItem,
    updateItem,
    setStatus,
    removeItem,
    undoRemove,
    duplicateItem,
    addOffer,
    updateOffer,
    removeOffer,
    chooseOffer,
    addComment,
    removeComment,
  }
})
