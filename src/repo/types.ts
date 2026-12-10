import type {
  Backup,
  Category,
  Comment,
  GiftClaim,
  GiftSnapshot,
  Item,
  ItemDraft,
  Member,
  NewCategory,
  Offer,
  OfferDraft,
  SharedSnapshot,
  Side,
  Workspace,
} from '@/types'

export interface AppUser {
  id: string
  email: string | null
  display_name: string
}

export interface WorkspaceBundle {
  workspace: Workspace
  members: Member[]
  categories: Category[]
  items: Item[]
  offers: Offer[]
  comments: Comment[]
  gift_claims: GiftClaim[]
}

export interface NewWorkspace {
  name: string
  wedding_date: string | null
  total_budget: number
  display_name: string
  side: Side | null
}

export type WorkspacePatch = Partial<
  Pick<Workspace, 'name' | 'wedding_date' | 'total_budget' | 'currency' | 'share_enabled' | 'share_show_prices' | 'gift_enabled' | 'gift_show_prices'>
>

export type ChangeHandler = () => void

/**
 * Uygulamanın tüm veri erişimi bu arayüzden geçer.
 * İki uygulaması var: yerel (IndexedDB) ve Supabase.
 */
export interface Repository {
  readonly mode: 'local' | 'supabase'

  // Oturum
  currentUser(): Promise<AppUser | null>
  onAuthChange(cb: (user: AppUser | null) => void): () => void
  signInWithPassword(email: string, password: string): Promise<void>
  signUp(email: string, password: string, displayName: string): Promise<{ needsConfirmation: boolean }>
  signInWithMagicLink(email: string): Promise<void>
  /** Google hesabıyla giriş/kayıt; tarayıcı Google'a yönlenir, dönüşte `redirectTo` açılır */
  signInWithGoogle(redirectTo: string): Promise<void>
  resetPassword(email: string): Promise<void>
  signOut(): Promise<void>
  updateDisplayName(name: string): Promise<void>
  updatePassword(password: string): Promise<void>

  // Alanlar
  listWorkspaces(): Promise<Workspace[]>
  createWorkspace(input: NewWorkspace): Promise<Workspace>
  updateWorkspace(id: string, patch: WorkspacePatch): Promise<Workspace>
  regenerateInviteCode(id: string): Promise<string>
  regenerateShareToken(id: string): Promise<string>
  joinWorkspace(code: string, displayName: string, side: Side | null): Promise<Workspace>
  leaveWorkspace(id: string): Promise<void>
  /** Sahip bir üyeyi çıkarır; davet kodu yenilenir ve yeni kod döner */
  removeMember(workspaceId: string, userId: string): Promise<string>
  deleteWorkspace(id: string): Promise<void>
  loadWorkspace(id: string): Promise<WorkspaceBundle>
  updateMember(workspaceId: string, patch: Partial<Pick<Member, 'display_name' | 'side'>>): Promise<void>

  // Kategoriler
  createCategory(workspaceId: string, input: NewCategory): Promise<Category>
  createCategoriesBulk(workspaceId: string, cats: Array<NewCategory & { items: string[] }>): Promise<void>
  updateCategory(id: string, patch: Partial<Omit<Category, 'id' | 'workspace_id' | 'created_at'>>): Promise<Category>
  deleteCategory(id: string): Promise<void>
  reorderCategories(workspaceId: string, orderedIds: string[]): Promise<void>

  // Ürünler
  createItem(workspaceId: string, draft: ItemDraft): Promise<Item>
  updateItem(id: string, patch: Partial<Omit<Item, 'id' | 'workspace_id' | 'created_at'>>): Promise<Item>
  deleteItem(id: string): Promise<void>

  // Teklifler (fiyat karşılaştırma)
  createOffer(workspaceId: string, itemId: string, draft: OfferDraft): Promise<Offer>
  updateOffer(id: string, patch: Partial<Omit<Offer, 'id' | 'workspace_id' | 'item_id' | 'created_at'>>): Promise<Offer>
  deleteOffer(id: string): Promise<void>
  chooseOffer(itemId: string, offerId: string | null): Promise<void>

  // Yorumlar
  createComment(workspaceId: string, itemId: string, body: string, authorName: string): Promise<Comment>
  deleteComment(id: string): Promise<void>

  // Fotoğraflar
  uploadPhoto(workspaceId: string, file: Blob): Promise<string>
  photoUrl(path: string): Promise<string>
  deletePhoto(path: string): Promise<void>

  // Paylaşım
  getShared(token: string): Promise<SharedSnapshot | null>

  // Hediye listesi
  regenerateGiftToken(id: string): Promise<string>
  /** Giriş gerektirmez; link kapalı ya da yanlışsa null */
  getGiftList(token: string): Promise<GiftSnapshot | null>
  /** Giriş gerektirmez; ürün seçilmişse "Bu hediye az önce seçildi" hatası */
  claimGift(token: string, itemId: string, guestName: string, note: string): Promise<void>
  /** Üye bir seçimi kaldırır; ürün yeniden "Alınacak" olur */
  releaseGift(itemId: string): Promise<void>

  // Gerçek zamanlı
  subscribe(workspaceId: string, onChange: ChangeHandler): () => void

  // Yedek (her iki modda da)
  exportBackup(workspaceId: string): Promise<Backup>
  importBackup(backup: Backup): Promise<Workspace>
}
