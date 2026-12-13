# Ev’et 💍

Canlı: https://evet-ceyiz.vercel.app

**“Evet” dediniz, sıra evde.** Düğün öncesi çiftlerin çeyizlerini planladığı, masaüstünde ve telefonda (PWA olarak ana ekrana eklenebilir) çalışan web uygulaması.

- Kategori kategori çeyiz listesi (hazır Türk çeyiz şablonuyla 5 dakikada başlangıç)
- Ürün ekle / düzenle / sil: fotoğraf, link, mağaza, not, adet, planlanan ve ödenen fiyat
- Durum (Alınacak · Bakılıyor · Alındı · Hediye geldi), öncelik ve "kim alıyor" (gelin / damat / ortak) takibi
- Fiyat karşılaştırma: aynı ürün için farklı mağaza teklifleri, en uygun rozeti, seçilen teklif
- Ürün başına yorumlar (eşler arası notlaşma)
- Bütçe panosu: harcanan / planlanan / kalan / hediye değeri, kategori limitleri ve aşım uyarıları, grafik, taraf dağılımı
- Eşle ortak liste (davet kodu/bağlantısı) ve gerçek zamanlı eşitleme (Supabase ile)
- Aileyle salt-okunur paylaşım bağlantısı (fiyatları gizleme seçeneği)
- Excel uyumlu CSV, yazdır / PDF, JSON yedek al / geri yükle
- Açık ve koyu tema, klavye ve ekran okuyucu desteği

Ürün kararlarının tamamı [PROMPT.md](PROMPT.md) dosyasındadır.

## Ekran görüntüleri

> Görüntülerdeki çift ve liste örnek veridir.

![Özet ekranı: düğüne kalan gün, çeyiz ilerlemesi, bütçe halkası ve birikim planı](docs/ekran-goruntuleri/ozet.png)

| Ürün: fiyat karşılaştırma ve yorumlar | Bütçe panosu |
| --- | --- |
| ![Ürün sayfası: durum, öncelik, mağaza teklifleri ve eşler arası yorumlar](docs/ekran-goruntuleri/urun.png) | ![Bütçe: harcanan, planlanan, kalan, hediye değeri ve kategori grafiği](docs/ekran-goruntuleri/butce.png) |

![Misafirlerin bağlantıdan hediye seçtiği hediye listesi](docs/ekran-goruntuleri/hediye-listesi.png)

**Telefonda**

<p>
  <img src="docs/ekran-goruntuleri/mobil-ozet.png" alt="Telefonda özet ekranı" width="250">
  <img src="docs/ekran-goruntuleri/mobil-liste.png" alt="Telefonda kategori listesi" width="250">
  <img src="docs/ekran-goruntuleri/mobil-kategori.png" alt="Telefonda kategori içi ürünler ve durumları" width="250">
</p>

## Hızlı başlangıç

Gereken: Node.js 20+

```bash
npm install
npm run dev        # http://localhost:5173
```

Supabase anahtarı tanımlı değilse uygulama **"bu cihazda" (yerel) modda** çalışır: hesap gerekmez, veriler tarayıcının IndexedDB'sinde durur. Her şey çalışır; yalnızca eşle farklı cihazlardan ortak liste ve başka cihazlarla paylaşım bağlantısı için bulut gerekir.

| Komut | Ne yapar |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Tip kontrolü + üretim derlemesi (`dist/`) |
| `npm run preview` | Derlemeyi yerelde sunar |
| `npm test` | Birim testleri + Supabase şeması/RLS testleri (PGlite ile) |
| `npm run typecheck` | Yalnızca tip kontrolü |

## Bulut senkronu (Supabase) kurulumu

1. [supabase.com](https://supabase.com) üzerinde ücretsiz bir proje açın.
2. **SQL Editor**'de [`supabase/migrations/20261129000000_init.sql`](supabase/migrations/20261129000000_init.sql) dosyasının içeriğini çalıştırın. Bu; tabloları, satır düzeyi güvenlik kurallarını, davet/paylaşım fonksiyonlarını, `item-photos` depolama alanını ve gerçek zamanlı yayını kurar.
3. **Authentication → URL Configuration**: *Site URL*'yi uygulamanın adresi yapın (ör. `https://evet-ceyiz.vercel.app`) ve aynı adresi *Redirect URLs* listesine `https://evet-ceyiz.vercel.app/**` olarak ekleyin. Yerelde denemek için `http://localhost:5173/**` de ekleyin.
4. **Project Settings → API**'den *Project URL* ve *anon public* anahtarını alın, proje kökünde `.env.local` oluşturun:

   ```bash
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

5. `npm run dev` ile yeniden başlatın. Karşılama ekranında artık e-posta ile kayıt / giriş / şifresiz giriş bağlantısı görünür.

> `anon` anahtarı herkese açık olacak şekilde tasarlanmıştır; güvenlik RLS kurallarıyla sağlanır. `service_role` anahtarını asla istemciye koymayın.

E-posta onayı açıksa kayıttan sonra kullanıcıya doğrulama bağlantısı gider. Supabase'in yerleşik e-posta servisi saatlik gönderim sınırına sahiptir; canlıda kendi SMTP ayarınızı girmeniz önerilir.

## Yayınlama

Uygulama tamamen statik bir SPA'dır.

Canlı sürüm Vercel'deki `evet` projesindedir ve GitHub'a bağlıdır: `main`'e her merge https://evet-ceyiz.vercel.app adresini otomatik günceller, PR'lar için önizleme adresi oluşur.

- **Vercel:** depoyu içe aktarın; `vercel.json` SPA yönlendirmesini içerir. Ortam değişkenlerine `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` ekleyin.
- **Netlify / Cloudflare Pages:** derleme komutu `npm run build`, yayın klasörü `dist`. `public/_redirects` SPA yönlendirmesini içerir.

## Mimari

```
src/
  types.ts            Veri modeli (Workspace, Category, Item, Offer, Comment)
  repo/               Veri katmanı — tek Repository arayüzü
    local.ts            IndexedDB (hesapsız mod)
    supabase.ts         Supabase (Auth, Postgres, Storage, Realtime)
  stores/             Pinia: oturum, çeyiz alanı (iyimser güncellemeler), arayüz, bildirimler
  lib/                Saf iş mantığı: bütçe hesapları, filtre/sıralama, para biçimi, CSV, görsel sıkıştırma
  data/template.ts    Hazır Türk çeyiz şablonu
  components/         Ortak bileşenler (alt sayfa, ürün düzenleyici, teklifler, yorumlar, grafik…)
  views/              Ekranlar
supabase/migrations/  Şema, RLS, RPC, storage ve realtime
tests/                Vitest: iş mantığı, yerel depo, SQL/RLS (PGlite)
```

**Önemli kurallar**

- Bir ürünün *etkin fiyatı*: ödenen fiyat → seçili teklif → planlanan fiyat → 0, adetle çarpılır.
- *Harcanan* = "Alındı" olanlar; *Planlanan* = "Alınacak" + "Bakılıyor"; "Hediye geldi" bütçeden düşmez, ayrıca gösterilir.
- *Kalan* = toplam bütçe − harcanan − planlanan.
- Fotoğraflar yüklenmeden önce tarayıcıda en uzun kenar 1280 px olacak şekilde küçültülür.

### Tercihler ve gerekçeleri

- **Bileşen kütüphanesi yok:** Tailwind + küçük kendi bileşenlerimiz; paket boyutu düşük, tasarım dili tutarlı.
- **İkonlar:** Lucide yollarından uyarlanmış satır içi SVG (ek bağımlılık yok).
- **Yazı tipleri:** Başlıklarda *Fraunces*, metinde *Nunito Sans* — ikisi de Türkçe karakterleri destekler ve uygulamayla birlikte paketlenir (çevrimdışı çalışır).
- **Grafik renkleri** renk körlüğü ayrımı ve kontrast için doğrulandı; grafiğin altındaki tablo aynı veriyi metin olarak da sunar.

## Lisans

[MIT](LICENSE)
