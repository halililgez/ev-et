import type { NewCategory } from '@/types'

export interface TemplateCategory extends NewCategory {
  key: string
  items: string[]
  optional?: boolean
}

/** Türkiye çeyiz geleneğine göre hazırlanmış başlangıç listesi (fiyatsız). */
export const TEMPLATE: TemplateCategory[] = [
  {
    key: 'mutfak',
    name: 'Mutfak',
    icon: '🍳',
    color: '#E6B98A',
    items: ['Tencere seti', 'Tava seti', 'Çaydanlık', 'Düdüklü tencere', 'Bıçak seti', 'Kesme tahtası', 'Saklama kapları', 'Baharatlık', 'Kepçe & spatula seti', 'Fırın kapları', 'Cezve'],
  },
  {
    key: 'sofra',
    name: 'Sofra & Yemek Takımı',
    icon: '🍽️',
    color: '#E8B4B8',
    items: ['Yemek takımı', 'Kahvaltı takımı', 'Çay bardağı seti', 'Türk kahvesi fincan takımı', 'Çatal-bıçak takımı', 'Su bardakları', 'Servis tabakları', 'Sürahi', 'Kek & pasta servis seti'],
  },
  {
    key: 'kucuk-ev-aletleri',
    name: 'Küçük Ev Aletleri',
    icon: '🔌',
    color: '#9CC0CF',
    items: ['Çay makinesi', 'Türk kahvesi makinesi', 'Tost makinesi', 'Blender / rondo', 'Mikser', 'Su ısıtıcısı', 'Ütü', 'Elektrikli süpürge', 'Airfryer'],
  },
  {
    key: 'beyaz-esya',
    name: 'Beyaz Eşya',
    icon: '🧊',
    color: '#A8C3A0',
    items: ['Buzdolabı', 'Çamaşır makinesi', 'Bulaşık makinesi', 'Fırın', 'Ocak', 'Davlumbaz', 'Kurutma makinesi'],
  },
  {
    key: 'yatak-odasi',
    name: 'Yatak Odası',
    icon: '🛏️',
    color: '#B7A6D6',
    items: ['Yatak', 'Baza / karyola', 'Nevresim takımı', 'Yorgan', 'Yastık', 'Battaniye', 'Pike', 'Yatak örtüsü', 'Gardırop', 'Şifonyer'],
  },
  {
    key: 'salon',
    name: 'Salon & Oturma Odası',
    icon: '🛋️',
    color: '#C9A86A',
    items: ['Koltuk takımı', 'Orta sehpa', 'TV ünitesi', 'Halı', 'Perde', 'Kırlent', 'Dekoratif objeler', 'Aydınlatma', 'Yemek masası & sandalyeler'],
  },
  {
    key: 'banyo',
    name: 'Banyo',
    icon: '🛁',
    color: '#9CC0CF',
    items: ['Havlu seti', 'Bornoz seti', 'Banyo paspası', 'Banyo aksesuar seti', 'Kirli sepeti'],
  },
  {
    key: 'tekstil',
    name: 'Çeyiz Tekstili & El İşi',
    icon: '🧵',
    color: '#D99A9A',
    items: ['Dantel örtüler', 'Masa örtüsü', 'Runner', 'İşlemeli havlu', 'Seccade', 'Bohça'],
  },
  {
    key: 'temizlik',
    name: 'Temizlik & Düzen',
    icon: '🧹',
    color: '#C2B8A3',
    items: ['Ütü masası', 'Çamaşır kurutmalık', 'Temizlik seti', 'Mop & kova', 'Düzenleyici kutular'],
  },
  {
    key: 'dugun',
    name: 'Düğün & Kişisel',
    icon: '💍',
    color: '#E8B4B8',
    optional: true,
    items: ['Gelinlik', 'Damatlık', 'Ayakkabılar', 'Takılar', 'Kına hazırlıkları', 'Nişan hazırlıkları'],
  },
]

export function templateFor(keys: string[]) {
  return TEMPLATE.filter((t) => keys.includes(t.key)).map(({ name, icon, color, items }) => ({ name, icon, color, items }))
}
