<script setup lang="ts">
import BrandName from '@/components/BrandName.vue'
import BrandMark from '@/components/BrandMark.vue'
</script>

<template>
  <div class="mx-auto max-w-2xl px-5 py-10">
    <RouterLink to="/" class="inline-flex items-center gap-2.5">
      <BrandMark class="size-9" />
      <BrandName class="text-2xl" />
    </RouterLink>
    <h1 class="page-title mt-8">Gizlilik politikası</h1>
    <p class="mt-1 text-sm text-muted">Son güncelleme: 29 Kasım 2026</p>

    <div class="mt-6 space-y-5 leading-relaxed">
      <p>Ev’et, çiftlerin çeyiz listelerini birlikte planladığı bir uygulamadır. Bu sayfa hangi bilgileri neden tuttuğumuzu açıklar.</p>

      <section>
        <h2 class="font-serif text-xl font-semibold">Topladığımız bilgiler</h2>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li><b>Hesap bilgileri:</b> e-posta adresiniz ve görünen adınız. Google ile giriş yaparsanız Google yalnızca adınızı, e-posta adresinizi ve profil fotoğrafınızın bağlantısını paylaşır.</li>
          <li><b>Liste içeriği:</b> eklediğiniz kategoriler, ürünler, fiyatlar, notlar, teklifler, yorumlar ve yüklediğiniz fotoğraflar.</li>
        </ul>
      </section>

      <section>
        <h2 class="font-serif text-xl font-semibold">Nasıl kullanıyoruz</h2>
        <p class="mt-2">Bilgileriniz yalnızca uygulamanın çalışması için kullanılır: giriş yapmanız, listenizi eşinizle eşitlemeniz ve paylaşmayı seçtiğiniz kişilere göstermeniz. Reklam yapmıyoruz, bilgilerinizi satmıyor ve üçüncü kişilerle paylaşmıyoruz.</p>
      </section>

      <section>
        <h2 class="font-serif text-xl font-semibold">Nerede saklanıyor</h2>
        <p class="mt-2">Veriler Supabase altyapısında, Avrupa Birliği'ndeki (İrlanda) sunucularda saklanır. Listenize yalnızca siz ve davet ettiğiniz kişiler erişebilir. Salt okunur paylaşım bağlantısı açarsanız, bağlantıya sahip olanlar notlarınız ve fotoğraflarınız dışında listeyi görebilir; bağlantıyı istediğiniz an kapatabilirsiniz.</p>
      </section>

      <section>
        <h2 class="font-serif text-xl font-semibold">Verilerinizi silme</h2>
        <p class="mt-2">Ayarlar sayfasındaki “Çeyiz alanını sil” ile listenizi ve içindeki her şeyi kalıcı olarak silebilirsiniz. Hesabınızın tamamen silinmesini isterseniz Google giriş ekranında görünen destek e-postası üzerinden bize yazabilirsiniz.</p>
      </section>

      <section>
        <h2 class="font-serif text-xl font-semibold">Çerezler</h2>
        <p class="mt-2">Yalnızca oturumunuzu ve tema tercihinizi tarayıcınızda tutarız. Takip veya analiz çerezi kullanmıyoruz.</p>
      </section>
    </div>
  </div>
</template>
