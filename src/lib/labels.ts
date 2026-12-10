import type { ItemStatus, Priority, Side } from '@/types'

export const STATUS: Record<ItemStatus, { label: string; short: string; tone: string }> = {
  todo: { label: 'Alınacak', short: 'Alınacak', tone: 'status-todo' },
  researching: { label: 'Bakılıyor', short: 'Bakılıyor', tone: 'status-researching' },
  bought: { label: 'Alındı', short: 'Alındı', tone: 'status-bought' },
  gifted: { label: 'Hediye geldi', short: 'Hediye', tone: 'status-gifted' },
}
export const STATUS_ORDER: ItemStatus[] = ['todo', 'researching', 'bought', 'gifted']

export const PRIORITY: Record<Priority, { label: string; rank: number }> = {
  must: { label: 'Şart', rank: 0 },
  nice: { label: 'Olsa iyi olur', rank: 1 },
  later: { label: 'Sonra bakarız', rank: 2 },
}
export const PRIORITY_ORDER: Priority[] = ['must', 'nice', 'later']

export const SIDE: Record<Side, { label: string }> = {
  bride: { label: 'Gelin tarafı' },
  groom: { label: 'Damat tarafı' },
  shared: { label: 'Ortak' },
}
export const SIDE_ORDER: Side[] = ['shared', 'bride', 'groom']

export const CATEGORY_COLORS = ['#E8B4B8', '#C9A86A', '#A8C3A0', '#B7A6D6', '#E6B98A', '#9CC0CF', '#D99A9A', '#C2B8A3']
export const CATEGORY_ICONS = ['🍳', '🍽️', '🔌', '🧊', '🛏️', '🛋️', '🛁', '🧵', '🧹', '💍', '🪴', '💡', '🧺', '📦', '🎁', '🖼️', '☕', '🧸']
