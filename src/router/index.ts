import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useSession } from '@/stores/session'
import { useWorkspace } from '@/stores/workspace'
import { isAuthHash } from '@/lib/authHash'

declare module 'vue-router' {
  interface RouteMeta {
    /** Giriş gerektirmeyen sayfa */
    public?: boolean
    /** Çeyiz alanı açık olmalı */
    workspace?: boolean
    /** Alt gezinme çubuğunu gizle */
    bare?: boolean
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { workspace: true, title: 'Özet' } },
  { path: '/liste', name: 'categories', component: () => import('@/views/CategoriesView.vue'), meta: { workspace: true, title: 'Liste' } },
  { path: '/urunler', name: 'all-items', component: () => import('@/views/AllItemsView.vue'), meta: { workspace: true, title: 'Tüm ürünler' } },
  { path: '/alisveris', name: 'shopping', component: () => import('@/views/ShoppingView.vue'), meta: { workspace: true, title: 'Alışveriş listesi' } },
  { path: '/liste/:id', name: 'category', component: () => import('@/views/CategoryView.vue'), meta: { workspace: true } },
  { path: '/urun/:id', name: 'item', component: () => import('@/views/ItemView.vue'), meta: { workspace: true } },
  { path: '/butce', name: 'budget', component: () => import('@/views/BudgetView.vue'), meta: { workspace: true, title: 'Bütçe' } },
  { path: '/ayarlar', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { workspace: true, title: 'Ayarlar' } },
  { path: '/yazdir', name: 'print', component: () => import('@/views/PrintView.vue'), meta: { workspace: true, bare: true, title: 'Yazdır' } },
  { path: '/hosgeldin', name: 'welcome', component: () => import('@/views/WelcomeView.vue'), meta: { public: true, bare: true } },
  { path: '/kurulum', name: 'setup', component: () => import('@/views/SetupView.vue'), meta: { bare: true, title: 'Kurulum' } },
  { path: '/katil/:code', name: 'join', component: () => import('@/views/JoinView.vue'), meta: { public: true, bare: true, title: 'Davet' } },
  { path: '/gizlilik', name: 'privacy', component: () => import('@/views/PrivacyView.vue'), meta: { public: true, bare: true, title: 'Gizlilik politikası' } },
  { path: '/hediye/:token', name: 'gift', component: () => import('@/views/GiftView.vue'), meta: { public: true, bare: true, title: 'Hediye listesi' } },
  { path: '/hediyeler', name: 'gifts', component: () => import('@/views/GiftsView.vue'), meta: { workspace: true, title: 'Hediyeler' } },
  { path: '/paylas/:token', name: 'shared', component: () => import('@/views/SharedView.vue'), meta: { public: true, bare: true, title: 'Paylaşılan liste' } },
  { path: '/:pathMatch(.*)*', name: 'notfound', component: () => import('@/views/NotFoundView.vue'), meta: { public: true, bare: true } },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(_to, _from, saved) {
    return saved ?? { top: 0 }
  },
})

router.beforeEach(async (to) => {
  const session = useSession()
  await session.init()
  // Supabase oturumu karmadan okudu ve karmayı sildi; ama yönlendirici gideceği adresi
  // karmasıyla birlikte tuttuğu için anahtarları adres çubuğuna geri yazıyordu.
  if (isAuthHash(to.hash)) return { path: to.path, query: to.query, hash: '', replace: true }
  if (to.name === 'welcome' && session.signedIn) {
    const next = typeof to.query.next === 'string' && to.query.next.startsWith('/') ? to.query.next : '/'
    return next
  }
  if (to.meta.public) return true
  if (!session.signedIn) return { name: 'welcome', query: to.fullPath !== '/' ? { next: to.fullPath } : undefined }
  if (to.meta.workspace) {
    const ws = useWorkspace()
    try {
      const has = await ws.ensureOpen()
      if (!has) return { name: 'setup' }
    } catch {
      return { name: 'setup' }
    }
  }
  return true
})

router.afterEach((to) => {
  const base = 'Ev’et'
  document.title = to.meta.title ? `${to.meta.title} · ${base}` : `${base} — Çeyiz Planlayıcı`
})
