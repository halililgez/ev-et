# Ev’et — Ana Ürün Promptu

> Bu dosya, Ev’et uygulamasını sıfırdan (veya yeni bir oturumda kaldığı yerden) inşa edecek bir geliştiriciye/yapay zekâya verilecek **tek kaynak prompttur**. Kararlar kullanıcıyla birlikte netleştirilmiştir; "Builder'a kalan" kısımlar dışında yeniden tartışılmaz.

---

## 1. Rol ve hedef

Sen kıdemli bir full-stack ürün geliştiricisisin. **Ev’et** adında, düğün arefesindeki çiftlerin çeyizlerini planladığı, hem masaüstünde hem mobilde kusursuz çalışan bir web uygulaması (PWA) geliştireceksin.

**Ad:** Ev’et (eski adı Cheasy). **Dil:** Arayüz tamamen Türkçe. **Para birimi:** varsayılan ₺ (TRY), `Intl.NumberFormat('tr-TR')` ile biçimlenir.

**Neden var:** Çeyiz hazırlığı aylara yayılan, yüzlerce kalemli, iki aileyi ve iki kişiyi ilgilendiren bir süreç. Çiftler bugün bunu Excel, not defteri, WhatsApp'a atılan linkler ve ekran görüntüleriyle yürütüyor. Ev’et bunların hepsini tek, ortak, güzel bir yerde toplar: *ne alınacak, ne alındı, nereden, kaça, bütçenin neresindeyiz?*

**Başarı ölçütü:** Bir çift ilk 5 dakikada hazır şablonla listesini kurup eşini davet edebilmeli; telefonda mağazadayken ürünü 20 saniyede (foto + fiyat) ekleyebilmeli; bütçe ekranına bakınca "ne kadar harcadık, ne kaldı, hangi kategori aşıyor" sorularının cevabını tek bakışta görmeli.

**Anti-hedefler (çalışsa bile başarısızlık sayılır):**
- Mobilde sıkışık, yatay kayan, küçük dokunma hedefli ekranlar.
- Ürün eklemenin 1 ekrandan fazla form doldurmayı gerektirmesi (yalnızca ad zorunlu, gerisi isteğe bağlı).
- Eşlerden birinin yaptığı değişikliğin diğerine ulaşmaması / veri kaybı.
- Soğuk, kurumsal, "admin paneli" görünümü.
- Sahte veri, sahte mağaza yorumu veya gerçek bir markayı taklit eden içerik.

---

## 2. Teknoloji (karar verildi)

| Katman | Seçim |
|---|---|
| Çatı | **Vue 3** (`<script setup>`, Composition API) + **TypeScript** + **Vite** |
| Stil | **Tailwind CSS v4** (`@tailwindcss/vite`), tasarım tokenları CSS değişkenlerinde |
| Durum | **Pinia** |
| Yönlendirme | **Vue Router** (hash değil, history mode) |
| Arka uç | **Supabase** (Auth, Postgres + RLS, Storage, Realtime) |
| Grafik | **Chart.js** + `vue-chartjs` |
| PWA | `vite-plugin-pwa` (manifest, ikonlar, offline app-shell, "ana ekrana ekle") |
| Test | **Vitest** + `@vue/test-utils` (iş mantığı ve store'lar için) |
| Deploy | Statik hosting (Vercel/Netlify/Cloudflare Pages); SPA fallback ayarlı |

**Çift mod veri katmanı (zorunlu):** Tüm veri erişimi tek bir `Repository` arayüzünden geçer; iki uygulaması vardır:
- `SupabaseRepository` — `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` tanımlıysa kullanılır.
- `LocalRepository` — anahtarlar yoksa kullanılır; veriler IndexedDB'de, fotoğraflar küçültülüp (max 1280px, JPEG ~0.8) yerel saklanır. Bu mod "Demo / bu cihazda" etiketiyle gösterilir ve JSON yedek al/geri yükle sunar.

Böylece uygulama Supabase kurulmadan da uçtan uca çalışır ve test edilir.

---

## 3. Kullanıcılar ve paylaşım

- **Hesap:** Supabase Auth, e-posta + şifre ve e-posta ile sihirli bağlantı (magic link). (Google ile giriş: isteğe bağlı, yapılandırılırsa açılır.)
- **Çeyiz Alanı (workspace):** Her çiftin bir ortak alanı var. Alanı kuran kişi **sahip**, eşi **üye** olur. İkisi de her şeyi düzenleyebilir.
- **Davet:** Alanın 6–8 karakterlik bir **davet kodu** ve bu kodu içeren davet linki var (`/katil/:kod`). Eş linke tıklar → giriş/kayıt → alana katılır. Sahip kodu yenileyebilir.
- **Salt-okunur paylaşım:** Aileyle paylaşmak için açılıp kapatılabilen gizli bir link (`/paylas/:token`). Giriş gerektirmez, hiçbir şey düzenlenemez, istenirse fiyatlar gizlenebilir ("fiyatları göster" anahtarı).
- **Gerçek zamanlı:** Bir eş ürünü "Alındı" yaptığında diğerinin ekranı Supabase Realtime ile yenilenir.

---

## 4. Veri modeli

```
workspaces      id, name, wedding_date, total_budget, currency, invite_code,
                share_token, share_enabled, share_show_prices, owner_id, created_at
members         workspace_id, user_id, role('owner'|'member'), display_name, side('bride'|'groom'), joined_at
categories      id, workspace_id, name, icon (emoji), color, budget_limit, sort_order, created_at
items           id, workspace_id, category_id, name, status, priority, side,
                quantity, planned_price, actual_price, store, url, notes,
                photos (text[] — storage yolları), purchased_at, sort_order,
                created_by, created_at, updated_at
offers          id, item_id, workspace_id, store, url, price, note, is_chosen, created_at
comments        id, item_id, workspace_id, author_id, author_name, body, created_at
```

**Sözlükler:**
- `status`: `todo` Alınacak · `researching` Bakılıyor · `bought` Alındı · `gifted` Hediye geldi
- `priority`: `must` Şart · `nice` Olsa iyi olur · `later` Sonra bakarız
- `side`: `bride` Gelin tarafı · `groom` Damat tarafı · `shared` Ortak

**Kurallar:**
- Bir ürünün **etkin fiyatı** = `actual_price` (varsa) → seçili teklifin (`is_chosen`) fiyatı → `planned_price` → 0. Hepsi `× quantity`.
- **Harcanan** = durumu `bought` olanların etkin fiyat toplamı. `gifted` olanlar harcamaya sayılmaz, ayrı "hediye değeri" olarak gösterilir.
- **Planlanan** = `todo` + `researching` olanların etkin fiyat toplamı.
- **Kalan** = `total_budget − harcanan − planlanan`. Negatifse kırmızı uyarı.
- Kategori limiti aşılırsa (harcanan + planlanan > `budget_limit`) kategori kartında uyarı rozeti.
- Bir teklif "seçildi" yapıldığında aynı ürünün diğer teklifleri seçimden çıkar; ürünün `store`/`url` alanları seçili teklifle eşlenebilir.

**Güvenlik (RLS):** Her tabloda erişim, kullanıcının `members` tablosunda o `workspace_id` ile kaydı olmasına bağlı. Salt-okunur paylaşım, `share_enabled = true` iken token ile çağrılan `SECURITY DEFINER` bir RPC (`get_shared_workspace(token)`) üzerinden yapılır; fiyat gizliyse fiyat alanları null döner. Davetle katılma da bir RPC (`join_workspace(code, display_name, side)`). Fotoğraflar `item-photos` adlı özel (private) bucket'ta `workspace_id/` önekiyle saklanır; okumalar imzalı URL ile.

SQL göç dosyası `supabase/migrations/` altında, kurulum adımları README'de.

---

## 5. Ekranlar

Mobil öncelikli. Mobilde alt sekme çubuğu (Özet · Liste · Ekle(+) · Bütçe · Ayarlar), masaüstünde sol kenar çubuğu. Her ekran 360px genişlikte kusursuz olmalı.

1. **Karşılama / Giriş** — kısa tanıtım, giriş/kayıt, "Hesapsız dene (bu cihazda)" seçeneği.
2. **İlk kurulum sihirbazı** — alan adı ("Ayşe & Mehmet'in Çeyizi"), düğün tarihi, toplam bütçe, **hazır şablonla başla / boş başla** seçimi, eşi davet et adımı (atlanabilir).
3. **Özet (Ana sayfa)** — düğüne kalan gün geri sayımı, genel ilerleme (alınan/toplam kalem, %), bütçe halkası (harcanan/planlanan/kalan), aşan kategoriler, son eklenenler, "Şart" olup henüz alınmayanlar.
4. **Kategoriler & Liste** — kategori kartları (emoji, ad, ilerleme çubuğu, harcanan/limit). Kategoriye girince ürün listesi: arama, durum/öncelik/taraf filtreleri, sıralama (fiyat, ad, eklenme, öncelik), liste/ızgara görünümü. Ürüne kaydırarak veya tek dokunuşla durum değiştirme. Kategori ekle/düzenle/sil/sırala.
5. **Ürün ekle/düzenle** — tek ekran (mobilde alttan açılan sayfa): ad (zorunlu), kategori, fotoğraf (kamera/galeri, çoklu, sıkıştırılarak yüklenir), fiyat(lar), adet, durum, öncelik, taraf, mağaza, link, not. Linkten alan adı otomatik mağaza önerisi olur.
6. **Ürün detayı** — fotoğraf galerisi, tüm bilgiler, **Fiyat karşılaştırma** bölümü (teklif ekle: mağaza, link, fiyat, not; en ucuz otomatik "En uygun" rozeti; bir teklifi "seç"), **Yorumlar** (eşler arası not akışı, yazar adı ve zaman), düzenle/sil/çoğalt.
7. **Bütçe** — toplam bütçe düzenleme; kategori bazında limitler; grafikler: kategoriye göre harcama (halka), planlanan vs gerçek (çubuk), gelin/damat/ortak dağılımı; harcanan/planlanan/kalan/hediye değeri kartları; aşım uyarıları.
8. **Ayarlar** — alan bilgileri, üyeler, davet kodu/linki (kopyala, paylaş — Web Share API), salt-okunur paylaşım linki aç/kapat + fiyat gizle, **dışa aktar** (Excel uyumlu CSV — UTF-8 BOM ile, ve yazdırılabilir/PDF görünüm), yerel modda JSON yedek al/geri yükle, çıkış.
9. **Paylaşılan görünüm** (`/paylas/:token`) — kategorilere göre salt-okunur liste, durum rozetleri, isteğe bağlı fiyatlar.
10. **Yazdır** (`/yazdir`) — temiz, yazıcı dostu tam liste (tarayıcıdan "PDF olarak kaydet").

---

## 6. Hazır şablon (Türkiye çeyiz geleneği)

Kurulumda seçilebilen, düzenlenebilir başlangıç listesi. Kategoriler ve örnek kalemler (fiyatsız):

- 🍳 **Mutfak** — tencere seti, tava seti, çaydanlık, düdüklü tencere, bıçak seti, kesme tahtası, saklama kapları, baharatlık, kepçe/spatula seti, fırın kapları
- 🍽️ **Sofra & Yemek Takımı** — yemek takımı, kahvaltı takımı, çay bardağı seti, Türk kahvesi fincan takımı, çatal-bıçak takımı, su bardakları, servis tabakları, sürahi
- 🔌 **Küçük Ev Aletleri** — çay makinesi, Türk kahvesi makinesi, tost makinesi, blender/rondo, mikser, su ısıtıcısı, ütü, elektrikli süpürge, airfryer
- 🧊 **Beyaz Eşya** — buzdolabı, çamaşır makinesi, bulaşık makinesi, fırın, ocak, davlumbaz, kurutma makinesi
- 🛏️ **Yatak Odası** — yatak, baza/karyola, nevresim takımları, yorgan, yastık, battaniye, pike, yatak örtüsü, gardırop, şifonyer
- 🛋️ **Salon & Oturma Odası** — koltuk takımı, sehpa, TV ünitesi, halı, perde, kırlent, dekoratif objeler, aydınlatma
- 🛁 **Banyo** — havlu seti, bornoz seti, banyo paspası, banyo aksesuar seti, kirli sepeti
- 🧵 **Çeyiz Tekstili & El İşi** — dantel örtüler, masa örtüsü, runner, işlemeli havlu, seccade, bohça
- 🧹 **Temizlik & Düzen** — ütü masası, çamaşır kurutmalık, temizlik seti, mop, düzenleyici kutular
- 💍 **Düğün & Kişisel** — gelinlik/damatlık, takı, ayakkabı, nişan/kına hazırlıkları (isteğe bağlı kategori)

---

## 7. Tasarım dili — "zarif & sıcak"

- **Palet:** krem zemin (`#FBF7F2`), pudra pembe vurgu (`#E8B4B8` / koyu `#B86B77`), şampanya-altın ikincil (`#C9A86A`), sıcak koyu metin (`#3B2F2F`), yumuşak gri sınırlar. Durum renkleri: Alınacak nötr, Bakılıyor amber, Alındı adaçayı yeşili, Hediye lavanta. Karanlık mod: koyu mürdüm/kahve zemin, aynı vurgular.
- **Tipografi:** başlıklarda zarif bir serif (ör. *Fraunces* veya *Playfair Display*), metinde okunaklı bir sans (ör. *Inter* / *Nunito Sans*). Türkçe karakter desteği şart.
- **Biçim:** yuvarlak köşeler (12–20px), yumuşak gölgeler, bol beyaz alan, ince altın ayraçlar, emoji kategori ikonları. Kartlar dokunmaya davetkâr; dokunma hedefleri ≥ 44px.
- **His:** düğün davetiyesinin inceliği + modern bir uygulamanın hızı. Süslü ama kalabalık değil.
- **Erişilebilirlik:** WCAG AA kontrast, klavye ile gezinme, odak halkaları, `aria` etiketleri, `prefers-reduced-motion` desteği.

---

## 8. Kalite çıtası

- TypeScript strict; `vue-tsc` hatasız; ESLint temiz.
- İş mantığı (bütçe hesapları, etkin fiyat, filtreleme, şablon üretimi, CSV dışa aktarma, repository yerel uygulaması) için Vitest testleri.
- İyimser (optimistic) güncellemeler; hata olursa geri alma + Türkçe bildirim (toast).
- Boş durumlar (empty states) her listede anlamlı ve yönlendirici.
- Lighthouse mobil: Performans ≥ 90, Erişilebilirlik ≥ 95, PWA yüklenebilir.
- Gizli anahtar repoya girmez; `.env.example` sağlanır.

---

## 9. Teslim sırası (her biri ayrı PR)

1. Prompt + tasarım dokümanı.
2. Proje iskeleti, tasarım sistemi, yönlendirme, düzen (alt sekme / kenar çubuğu), PWA.
3. Yerel repository + kategoriler + ürün CRUD + fotoğraf + durum/öncelik/taraf + filtreler.
4. Ürün detayı: fiyat karşılaştırma + yorumlar.
5. Bütçe panosu + grafikler + Özet ekranı.
6. Hazır şablon + kurulum sihirbazı + dışa aktarma (CSV/yazdır) + JSON yedek.
7. Supabase: şema/RLS göçleri, Auth, SupabaseRepository, Storage, davet, Realtime, salt-okunur paylaşım.
8. Cilalama: karanlık mod, erişilebilirlik, performans, README ve kurulum rehberi.

## 10. Builder'a kalan kararlar

Bileşen kütüphanesi kullanılıp kullanılmayacağı (tercihen saf Tailwind + küçük kendi bileşenlerin), ikon seti, animasyon ayrıntıları, tam font seçimi ve klasör yapısı builder'ın kararıdır; seçimler README'de gerekçesiyle belirtilir.
