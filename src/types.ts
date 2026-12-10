export type ItemStatus = 'todo' | 'researching' | 'bought' | 'gifted'
export type Priority = 'must' | 'nice' | 'later'
export type Side = 'bride' | 'groom' | 'shared'
export type Role = 'owner' | 'member'

export interface Workspace {
  id: string
  name: string
  wedding_date: string | null
  total_budget: number
  currency: string
  invite_code: string
  share_token: string
  share_enabled: boolean
  share_show_prices: boolean
  gift_token: string
  gift_enabled: boolean
  gift_show_prices: boolean
  owner_id: string
  created_at: string
}

export interface Member {
  workspace_id: string
  user_id: string
  role: Role
  display_name: string
  side: Side | null
  joined_at: string
}

export interface Category {
  id: string
  workspace_id: string
  name: string
  icon: string
  color: string
  budget_limit: number | null
  sort_order: number
  created_at: string
}

export interface Item {
  id: string
  workspace_id: string
  category_id: string
  name: string
  status: ItemStatus
  priority: Priority
  side: Side
  quantity: number
  planned_price: number | null
  actual_price: number | null
  store: string
  url: string
  notes: string
  photos: string[]
  purchased_at: string | null
  sort_order: number
  /** Misafirlerin seçebileceği hediye listesinde görünür */
  gift_listed: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Offer {
  id: string
  item_id: string
  workspace_id: string
  store: string
  url: string
  price: number
  note: string
  is_chosen: boolean
  created_at: string
}

export interface Comment {
  id: string
  item_id: string
  workspace_id: string
  author_id: string | null
  author_name: string
  body: string
  created_at: string
}

export type NewCategory = Pick<Category, 'name' | 'icon' | 'color'> & Partial<Pick<Category, 'budget_limit' | 'sort_order'>>
export type ItemDraft = Pick<Item, 'name' | 'category_id'> & Partial<Omit<Item, 'id' | 'workspace_id' | 'created_at' | 'updated_at'>>
export type OfferDraft = Pick<Offer, 'store' | 'price'> & Partial<Pick<Offer, 'url' | 'note' | 'is_chosen'>>

/** Salt-okunur paylaşım görünümü için düzleştirilmiş veri. */
export interface SharedSnapshot {
  workspace: Pick<Workspace, 'name' | 'wedding_date' | 'currency' | 'share_show_prices'>
  categories: Category[]
  items: Item[]
}

/** Bir misafirin hediye seçimi; yalnız ekip üyelerine görünür. */
export interface GiftClaim {
  id: string
  item_id: string
  workspace_id: string
  guest_name: string
  note: string
  created_at: string
}

/** Misafirin gördüğü hediye: kimin seçtiği hiçbir zaman yer almaz. */
export interface GiftListItem {
  id: string
  category_id: string
  name: string
  quantity: number
  url: string
  sort_order: number
  price: number | null
  claimed: boolean
}

export interface GiftSnapshot {
  workspace: Pick<Workspace, 'name' | 'wedding_date' | 'currency' | 'gift_show_prices'>
  categories: Pick<Category, 'id' | 'name' | 'icon' | 'color' | 'sort_order'>[]
  items: GiftListItem[]
}

/** Yerel moddaki JSON yedeğinin biçimi. */
export interface Backup {
  app: 'cheasy'
  version: 1
  exported_at: string
  workspace: Workspace
  members: Member[]
  categories: Category[]
  items: Item[]
  offers: Offer[]
  comments: Comment[]
}
