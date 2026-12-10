# Hediye listesi — tasarım

## Amaç

Çift, çeyiz listesindeki bazı ürünleri "hediye listesi"ne koyar ve bir linki misafirlerle paylaşır. Linki açan herkes (giriş yapmadan) listeyi görür, bir hediye seçer, adını ve isteğe bağlı notunu bırakır. Seçilen hediye diğer ziyaretçilere kilitli ("Seçildi") görünür; **kimin seçtiği ve not yalnızca çiftin ekibine görünür.** Amaç: aynı hediyenin iki kez alınmasını önlemek ve hediyeleri çeyiz takibine kendiliğinden yansıtmak.

## Hedefler

- Ürünler mevcut çeyiz listesinden işaretlenir (ayrı giriş yok).
- Ayrı, açılıp kapatılabilen, yenilenebilen bir hediye linki: `/hediye/:token`.
- Seçim anında ürün durumu `gifted` ("Hediye geldi") olur.
- Ekip, kimin neyi seçtiğini ve notları görür; bir seçimi kaldırabilir.

## Hedef olmayanlar

- Ziyaretçinin kendi seçimini geri alması.
- Adetli ürünlerde parça parça seçim (ürün tek seferde komple seçilir).
- Para katkısı / ortak hediye, ödeme.
- Bildirim (e-posta/push).

## Asla olmaması gerekenler

- Ziyaretçinin, seçen kişinin adını veya notunu görebilmesi (API yanıtında bile).
- Hediye linkinin çeyiz listesinin geri kalanını, bütçeyi, notları, teklifleri göstermesi.
- Aynı ürünün iki kez seçilebilmesi (eşzamanlı isteklerde bile).

## Yaklaşımlar

1. **Ayrı hediye linki + ayrı seçim tablosu — seçildi.** Misafir sadece işaretli ürünleri görür; seçim verisi ürün tablosundan ayrı durduğu için mevcut `/paylas` fonksiyonundan sızamaz; linkler bağımsız yönetilir.
2. Mevcut `/paylas` linkine "Seç" eklemek — reddedildi: tüm çeyiz listesini açar ve bugün o linki alanlara istemeden seçim yetkisi verir.
3. Seçimi `items` satırına sütun olarak yazmak — reddedildi: ürün verisi herkese açık paylaşım fonksiyonundan geçiyor, not sızma riski.

## Tasarım

### Veri (yeni migration)

- `workspaces`: `gift_token text unique not null`, `gift_enabled boolean default false`, `gift_show_prices boolean default false`. Mevcut satırlar için token üretilir.
- `items`: `gift_listed boolean not null default false`.
- Yeni tablo `gift_claims`: `id`, `item_id` (**unique**, cascade), `workspace_id`, `guest_name` (1–80 karakter, zorunlu), `note` (0–1000), `created_at`. RLS: yalnızca üyeler `select` ve `delete`; `insert` doğrudan yok (sadece fonksiyon üzerinden).
- `unique(item_id)` çift seçimi veritabanı düzeyinde engeller.

### Sunucu fonksiyonları (security definer)

- `get_gift_list(p_token)` → anon: alan adı, düğün tarihi, para birimi; `gift_listed` ürünler için yalnızca `id, name, category (ad+ikon), quantity, url, photo yok, fiyat (gift_show_prices ise), claimed: boolean`. Ad/not asla dönmez.
- `claim_gift(p_token, p_item, p_name, p_note)` → anon: link açık mı, ürün listede mi kontrol eder; `gift_claims` ekler (çakışmada "Bu hediye az önce seçildi" hatası); ürünü `status='gifted'` yapar.
- `release_gift(p_item)` → üye: seçimi siler, ürünü `todo`'ya döndürür.
- `regenerate_gift_token(p_ws)` → üye.

### Ekran

- **Ürün düzenleyici:** "Hediye listesinde göster" anahtarı.
- **Ayarlar → Hediye listesi bölümü** (mevcut paylaşım bölümünün kardeşi): aç/kapa, fiyat göster, link kopyala/paylaş/önizle/yenile.
- **Hediyeler ekranı** (ekip için): seçilenler (ürün, kişi, not, tarih, "seçimi kaldır") ve henüz seçilmemişler. Ayarlardan ya da ana sayfadan erişilir.
- **`/hediye/:token` (herkese açık):** kategorilere göre kartlar; seçilmemişte "Bunu ben alıyorum" → alt sayfa: ad (zorunlu), not (isteğe bağlı), onay. Seçilmiş kartlar soluk ve "Seçildi" rozetli, düğmesiz. Başarıda teşekkür mesajı. Link kapalıysa/yanlışsa sade bir "Bu liste şu an açık değil" sayfası.

### Yerel mod

Hediye linki sunucu gerektirir; yerel (IndexedDB) modda bölüm "bulut hesabıyla kullanılabilir" notuyla gizlenir. (Uygulayıcının kararı: mevcut `/paylas` yerel modda nasıl davranıyorsa aynısı.)

### Testler

- `sql.test.ts` kalıbıyla: anon'un `gift_claims` okuyamadığı, `get_gift_list` yanıtında ad/not olmadığı, ikinci seçimin reddedildiği, kapalı linkte seçimin reddedildiği.

## Uygulayıcıya kalanlar

- Hediyeler ekranının tam konumu ve görsel düzeni (mevcut bileşenlerle: `BottomSheet`, `ItemCard`, `StatusBadge`).
- Sayfa metinlerinin son hâli.
