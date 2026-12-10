# Hediye listesi — Uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Çeyiz ürünlerinden işaretlenenleri herkese açık bir linkte "hediye seç" listesi olarak sunmak; seçen kişi ve not yalnız ekibe görünür.

**Architecture:** Yeni migration ile `items.gift_listed`, `workspaces.gift_*` alanları ve ayrı `gift_claims` tablosu; anon erişim yalnız security-definer RPC'lerle (`get_gift_list`, `claim_gift`). `Repository` arayüzüne hediye metodları eklenir, hem Supabase hem yerel (IndexedDB) uygulaması yazılır (yerel mod `/paylas` gibi aynı cihazda önizleme için çalışır). Ekip tarafı `gift_claims`'i `WorkspaceBundle` içinde alır ve store'da tutar.

**Tech Stack:** Vue 3 + Pinia + vue-router, Supabase (Postgres/RLS), idb-keyval, Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-07-hediye-listesi-design.md`

## Global Constraints

- Tüm arayüz metinleri Türkçe; mevcut bileşenler (`BottomSheet`, `AppIcon`, `.card`, `.btn-*`, `.switch`, `field-label`) kullanılır. Temaya uymayan yerel tarayıcı kontrolü yok.
- Misafire giden hiçbir yanıtta `guest_name`, `note`, ürün `notes`, `store`, teklifler, fotoğraflar bulunmaz.
- `gift_claims.item_id` **unique**; ikinci seçim hata: `Bu hediye az önce seçildi`.
- `guest_name` 1–80 karakter (trim sonrası), `note` 0–1000 karakter.
- `gift_enabled` varsayılan `false`, `gift_show_prices` varsayılan `false`.
- Seçim → ürün `status='gifted'`; seçim kaldırma → `status='todo'`.
- Rota: `/hediye/:token` (public, bare). Ekip ekranı: `/hediyeler` (workspace).
- Eski yerel veriler/yedekler `gift_listed` ve `gift_*` alanları olmadan gelebilir → normalize edilirken varsayılanlar atanır.

## Review Focus

1. **Eşzamanlı iki seçim** aynı ürüne: biri başarılı, diğeri anlaşılır hata alır; ekranda kart "Seçildi" olur (Task 1 SQL testi + Task 5'te hata sonrası listeyi yenileme).
2. **Link kapatılınca/yenilenince** eski link: liste görünmez, seçim reddedilir (Task 1 ve 2 testleri).
3. **Listeden çıkarılan ürün** (`gift_listed=false`) eski sayfada açıkken seçilmeye çalışılırsa reddedilir (Task 1 testi).
4. **Boşluktan ibaret ad** ya da 80+ karakter ad reddedilir (Task 1 ve 2 testleri; Task 5 formda düğme pasif).
5. **Ürün silinince** seçimi de silinir (cascade) ve Hediyeler ekranı kırılmaz (Task 1 testi; Task 6 eşleşmeyen seçimi göstermez).

---

### Task 1: Veritabanı migration'ı

**Files:**
- Create: `supabase/migrations/20261207000000_gift_list.sql`
- Test: `tests/sql.test.ts` (yeni `describe('hediye listesi')`)

**Interfaces:**
- Produces (SQL):
  - `workspaces.gift_token text not null unique default encode(gen_random_bytes(18),'hex')` (kolon default'u mevcut satırları da doldurur; `create_workspace` değişmez), `gift_enabled boolean not null default false`, `gift_show_prices boolean not null default false`
  - `items.gift_listed boolean not null default false`
  - `gift_claims(id uuid pk, item_id uuid unique not null → items on delete cascade, workspace_id uuid not null → workspaces on delete cascade, guest_name text not null check 1..80, note text not null default '' check ≤1000, created_at timestamptz default now())`; RLS açık; policy `gc_select` ve `gc_delete` = `is_member(workspace_id)`; insert/update policy yok. Realtime publication'a eklenir.
  - `get_gift_list(p_token text) returns jsonb` → `null` ya da `{ workspace: {name, wedding_date, currency, gift_show_prices}, categories: [{id,name,icon,color,sort_order}], items: [{id, category_id, name, quantity, url, sort_order, price (gift_show_prices ise coalesce(actual_price, planned_price) yoksa null), claimed boolean}] }` — yalnız `gift_listed` ürünler ve en az bir listeli ürünü olan kategoriler. `grant execute to anon, authenticated`.
  - `claim_gift(p_token text, p_item uuid, p_name text, p_note text) returns void` → link açık değil / ürün listede değil: `Bu hediye artık listede değil`; ad geçersiz: `Lütfen adınızı yazın`; unique ihlali: `Bu hediye az önce seçildi`. Başarıda ürünü `gifted` yapar. `grant to anon, authenticated`.
  - `release_gift(p_item uuid) returns void` → üye değilse `Yetki yok`; seçimi siler, ürünü `todo` yapar. `grant to authenticated`.
  - `regenerate_gift_token(p_ws uuid) returns text` → üye kontrolü, `regenerate_share_token` kalıbı. `grant to authenticated`.

- [ ] **Step 1: Failing testleri yaz** (`tests/sql.test.ts` sonuna; kendi alanını A kullanıcısıyla kurar)
  - `get_gift_list kapalıyken null, açıkken yalnız işaretli ürünler; ad/not hiç dönmez`: `gift_enabled=false` → `null`; açınca 2 üründen sadece `gift_listed` olan döner; `JSON.stringify(result)` içinde `guest_name`, `note`, `notes` geçmez; `gift_show_prices=false` iken `price === null`.
  - `anon seçer, ürün gifted olur, ikinci seçim reddedilir`: anon `claim_gift(token, item, 'Zeynep', 'Mutluluklar')` → item `status='gifted'`, `get_gift_list` içinde `claimed: true`; ikinci çağrı `rejects` `/az önce seçildi/`.
  - `anon gift_claims tablosunu okuyamaz, yabancı üye de okuyamaz`: anon `select * from gift_claims` → hata ya da `[]`; C kullanıcısı → `[]`; A → 1 satır, `guest_name='Zeynep'`.
  - `geçersiz ad, listede olmayan ürün, kapalı link reddedilir`: `'   '` → `/adınızı/`; 81 karakter → `/adınızı/`; `gift_listed=false` ürün → `/listede değil/`; `gift_enabled=false` → `/listede değil/`.
  - `release_gift yalnız üye; seçimi siler, ürünü todo yapar`: C → `/Yetki yok/`; A → `gift_claims` boş, item `todo`.
  - `token yenilenince eski link ölür; ürün silinince seçim silinir`.
- [ ] **Step 2:** `npx vitest run tests/sql.test.ts` → yeni testler FAIL (fonksiyon yok).
- [ ] **Step 3:** Migration'ı yaz (yukarıdaki arayüze göre).
- [ ] **Step 4:** `npx vitest run tests/sql.test.ts` → hepsi PASS (eski testler dahil).
- [ ] **Step 5:** Commit: `Hediye listesi: veritabanı şeması ve fonksiyonlar`

### Task 2: Tipler ve repository (yerel + Supabase)

**Files:**
- Modify: `src/types.ts`, `src/repo/types.ts`, `src/repo/local.ts`, `src/repo/supabase.ts`
- Test: `tests/local-repo.test.ts`

**Interfaces:**
- Produces (`src/types.ts`):
  - `Workspace` += `gift_token: string; gift_enabled: boolean; gift_show_prices: boolean`
  - `Item` += `gift_listed: boolean`
  - `interface GiftClaim { id: string; item_id: string; workspace_id: string; guest_name: string; note: string; created_at: string }`
  - `interface GiftListItem { id: string; category_id: string; name: string; quantity: number; url: string; sort_order: number; price: number | null; claimed: boolean }`
  - `interface GiftSnapshot { workspace: Pick<Workspace,'name'|'wedding_date'|'currency'|'gift_show_prices'>; categories: Pick<Category,'id'|'name'|'icon'|'color'|'sort_order'>[]; items: GiftListItem[] }`
- Produces (`Repository`):
  - `WorkspacePatch` += `'gift_enabled' | 'gift_show_prices'`
  - `WorkspaceBundle` += `gift_claims: GiftClaim[]`
  - `regenerateGiftToken(id: string): Promise<string>`
  - `getGiftList(token: string): Promise<GiftSnapshot | null>`
  - `claimGift(token: string, itemId: string, guestName: string, note: string): Promise<void>`
  - `releaseGift(itemId: string): Promise<void>`
- Yerel: `LocalDb` += `gift_claims: GiftClaim[]` (eski kayıtta yoksa `[]`); workspace/item okunurken eksik alanlara varsayılan (`gift_token` yoksa üretilip yazılır). Hata metinleri SQL ile aynı. Yerel `claimGift` giriş gerektirmez.
- Supabase: `normWs`/`normItem` varsayılanları; `loadWorkspace` `gift_claims`'i de çeker; `subscribe` tablo listesine `gift_claims`; RPC'ler `rpc(...)` + `tr(error)` kalıbıyla. `importBackup` `gift_claims`'i içe almaz (yedekte gelse de yok sayar).

- [ ] **Step 1: Failing testleri yaz** (`tests/local-repo.test.ts`)
  - `hediye listesi yalnız açıkken ve yalnız işaretli ürünleri gösterir`: 2 ürün, biri `updateItem(id,{gift_listed:true})`; kapalıyken `getGiftList` → `null`; açınca `items.length===1`, `price===null`; `gift_show_prices:true` → `price` sayı.
  - `misafir seçer, ekip adı ve notu görür, ikinci seçim reddedilir`: `claimGift(token,id,'Zeynep','Not')` → `loadWorkspace().gift_claims[0]` `{guest_name:'Zeynep', note:'Not'}`, item `status==='gifted'`; `getGiftList` → `claimed:true` ve JSON'da `Zeynep` yok; tekrar → `rejects.toThrow(/az önce seçildi/)`.
  - `boş ad ve listede olmayan ürün reddedilir`.
  - `seçim kaldırılınca ürün todo olur`; `token yenilenince eski link null döner`.
- [ ] **Step 2:** `npx vitest run tests/local-repo.test.ts` → FAIL.
- [ ] **Step 3:** Tipleri, arayüzü, iki uygulamayı yaz.
- [ ] **Step 4:** `npx vitest run` ve `npm run typecheck` → PASS.
- [ ] **Step 5:** Commit: `Hediye listesi: tipler ve veri katmanı`

### Task 3: Workspace store

**Files:**
- Modify: `src/stores/workspace.ts`
- Test: `tests/workspace-store.test.ts`

**Interfaces:**
- Produces: `giftClaims: Ref<GiftClaim[]>`, `claimFor(itemId: string): GiftClaim | undefined`, `releaseGift(itemId: string): Promise<void>` (iyimser: claim'i kaldırır, ürünü `todo` yapar, hata olursa yeniden yükler), `regenerateGift(): Promise<void>` (mevcut `regenerateShare` kalıbı). Ürün silme/gizleme filtrelerinde `giftClaims` de `offers`/`comments` gibi filtrelenir; sıfırlamada `[]`.

- [ ] **Step 1:** Test: `bundle'daki gift_claims store'a gelir; releaseGift claim'i kaldırır ve ürünü todo yapar` (yerel repo ile, mevcut test kurulum kalıbı).
- [ ] **Step 2:** `npx vitest run tests/workspace-store.test.ts` → FAIL.
- [ ] **Step 3:** Store'u güncelle.
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5:** Commit: `Hediye listesi: store`

### Task 4: Ürün düzenleyici anahtarı ve Ayarlar bölümü

**Files:**
- Modify: `src/components/ItemEditor.vue`, `src/views/SettingsView.vue`

**Interfaces:**
- Consumes: `Item.gift_listed`, `ws.updateWorkspace({gift_enabled|gift_show_prices})`, `ws.regenerateGift()`.

- [ ] **Step 1:** `ItemEditor`: form'a `gift_listed`; "Durum" alanının altına `.switch` ile **"Hediye listesinde göster"** + yardımcı metin "Misafirler hediye linkinden bu ürünü seçebilir." Yeni ürün varsayılanı `false`.
- [ ] **Step 2:** `SettingsView`: `#paylasim` bölümünün hemen altına `<section id="hediye">` **"Hediye listesi"** — açıklama "Misafirleriniz linkten hediye seçer; kimin seçtiğini ve notları yalnızca siz görürsünüz."; anahtarlar "Hediye linkini aç", "Fiyatları göster"; açıkken link satırı (kopyala), Paylaş (`text: 'Hediye listemizden dilediğinizi seçebilirsiniz 🎁'`), Önizle (`/hediye/:token`), Yenile (mevcut `resetShare` onay kalıbı), ve "Hediyeleri gör" → `/hediyeler`. Listede kaç ürün işaretli olduğunu gösteren küçük satır; 0 ise "Ürün düzenleme ekranından ‘Hediye listesinde göster’i açın."
- [ ] **Step 3:** `npm run typecheck` → PASS; tarayıcıda yerel modda anahtar ve bölüm çalışıyor.
- [ ] **Step 4:** Commit: `Hediye listesi: ürün anahtarı ve ayarlar`

### Task 5: Misafir sayfası `/hediye/:token`

**Files:**
- Create: `src/views/GiftView.vue`
- Modify: `src/router/index.ts`

**Interfaces:**
- Consumes: `repo.getGiftList`, `repo.claimGift`.
- Rota: `{ path: '/hediye/:token', name: 'gift', component: GiftView, meta: { public: true, bare: true, title: 'Hediye listesi' } }`.

- [ ] **Step 1:** Görünüm: `SharedView` düzenini örnek al (başlık: alan adı + düğün tarihi). Kategoriye göre gruplu kartlar: ad, adet > 1 ise "×N", fiyat (varsa), ürün linki (varsa, "Ürüne bak"). Seçilmemiş kart: **"Bunu ben alıyorum"**. Seçilmiş: soluk, "Seçildi" rozeti, düğme yok. Seçilmemişler önce.
- [ ] **Step 2:** `BottomSheet` formu: "Adınız" (zorunlu, maxlength 80), "Notunuz (isteğe bağlı)" textarea (maxlength 1000), açıklama "Notunuzu yalnızca çift görür.", **"Seçimi onayla"** (ad boşsa pasif). Başarı: kart "Seçildi" olur, teşekkür mesajı "Teşekkürler! Seçiminiz kaydedildi 💐". Hata: mesajı göster ve listeyi yeniden yükle.
- [ ] **Step 3:** `null` → "Bu hediye listesi şu an açık değil." boş durumu (`EmptyState`). Hiç ürün yok → "Listede henüz hediye yok."
- [ ] **Step 4:** `npm run typecheck`; tarayıcıda yerel modda: seç → kart kilitlenir, ikinci deneme hata gösterir.
- [ ] **Step 5:** Commit: `Hediye listesi: misafir sayfası`

### Task 6: Ekip için Hediyeler ekranı

**Files:**
- Create: `src/views/GiftsView.vue`
- Modify: `src/router/index.ts`, `src/views/HomeView.vue`

**Interfaces:**
- Consumes: `ws.giftClaims`, `ws.claimFor`, `ws.releaseGift`, `ws.items` (`gift_listed`).
- Rota: `{ path: '/hediyeler', name: 'gifts', component: GiftsView, meta: { workspace: true, title: 'Hediyeler' } }`.

- [ ] **Step 1:** İki bölüm: **"Seçilenler (N)"** — ürün adı (ürüne link), misafir adı, not (varsa), tarih (`lib/date`), "Seçimi kaldır" (`ConfirmDialog`: "Bu seçim kaldırılacak ve ürün yeniden seçilebilir olacak."); **"Henüz seçilmeyenler (N)"**. Eşleşen ürünü olmayan claim gösterilmez. Link kapalıysa üstte "Hediye linki kapalı — Ayarlar'dan açın" bağlantısı (`/ayarlar#hediye`).
- [ ] **Step 2:** `HomeView`: en az bir `gift_listed` ürün varsa "Hediyeler: X/Y seçildi" kartı → `/hediyeler`.
- [ ] **Step 3:** `npm run typecheck` ve `npx vitest run` → PASS; tarayıcıda Task 5'teki seçim burada ad/notla görünür, kaldırınca misafir sayfasında tekrar seçilebilir.
- [ ] **Step 4:** Commit: `Hediye listesi: ekip ekranı`
