# Şehir Şehir Türkiye 
### Dijital Gezi Rehberi ve Sosyal Rota Platformu

Türkiye'nin tarihi, kültürel ve doğal güzelliklerini içeren doğrulanmış resmi rotaları listelerken, gezginlerin kendi keşiflerini ve deneyimlerini toplulukla paylaşmasını sağlayan tam yığın (full-stack) web platformu.

---

## Proje Tanımı ve Çözülen Problem

İnternet ortamındaki güncelliğini yitirmiş, mobil uyumluluğu zayıf blogların ve kontrolsüz kullanıcı yorumlarının oluşturduğu bilgi kirliliğini gidermek amacıyla kurgulanmıştır. 

Platform iki ana katmanı bir araya getirir
1. **Resmi Rotalar (Güvenilir Katman):** Müzeler, ören yerleri, saraylar gibi sembol mekanların admin kontrolünde; kategoriler, detaylı makaleler ve ek galerilerle sunulduğu doğrulanmış içerikler.
2. **Gezgin Akışı (Sosyal Katman):** Ziyaretçilerin keşfettikleri gizli rotaları fotoğraf, açıklama ve konum etiketleriyle paylaştığı, diğer kullanıcıların bu içerikleri beğenip kaydedebildiği dinamik topluluk akışı.

---

## Arayüz ve Sistem Ekran Görüntüleri

### 1. Gezgin Akışı ve Ana Sayfa
Yatay kategori navigasyonu, rastgele rota bulucu ve öne çıkan kartların yer aldığı açılış arayüzü.

![Ana Sayfa ve Kategori Navigasyonu](Şehir_Şehir_Türkiye_Proje_Raporu.pdf#page=14&rect=62,490,920,865)

### 2. Sosyal Akış ve Deneyim Paylaşım Modülü (`UserSharingCard`)
Kullanıcıların yeni rota paylaştığı modal penceresi ve paylaşılan içeriklerin kronolojik olarak aktığı sosyal duvar.

![Yeni Deneyim Paylaşımı ve Sosyal Akış](Şehir_Şehir_Türkiye_Proje_Raporu.pdf#page=15&rect=40,250,960,860)

### 3. Yönetici Rota Yönetim Paneli (`AdminPlaceModal`)
18 sabit kategori seçimi, çoklu görsel yükleme ve detaylı makale girişinin yapıldığı admin paneli.

![Admin Rota Ekleme Paneli](Şehir_Şehir_Türkiye_Proje_Raporu.pdf#page=16&rect=300,30,710,950)

### 4. İlişkisel Veritabanı Şeması
Çoka-çok ilişkilerin ve ara tabloların yönetildiği MSSQL mimarisi.

![MSSQL İlişkisel Şema](Şehir_Şehir_Türkiye_Proje_Raporu.pdf#page=8&rect=60,650,900,940)

---

## Temel Fonksiyonlar ve Modüller

* **Çift Yönlü Keşif:** Admin onaylı resmi rotalar (`OfficialPlaces`) ile kullanıcıların kişisel paylaşımları (`Posts`) ayrıştırılmış sekmeler halinde incelenebilir.
* **Şanslı Rota (`RandomSuggestion`):** Ne yapacağını bilmeyen gezginler için veritabanından rastgele resmi rota seçip sunan keşif aracı.
* **Admin İçerik Yönetimi:** 18 farklı kategori onay kutusu, kapak görseli, ek galeri ve detaylı inceleme yazısıyla yeni rota kaydı.
* **Sosyal Etkileşim:** Gönderilere etkileşim verme (Beğen/Beğenme) ve rotaları kişisel profile kaydetme (`SavedItems`).
* **Event Bubbling Koruması:** Kartlara veya modal pencerelerine tıklandığında iç içe olay tetiklenmelerini önleyen `e.stopPropagation()` mimarisi.

---

## Mimari ve Teknolojik Altyapı

| Katman | Teknoloji / Araç | Projedeki Rolü |
| :--- | :--- | :--- |
| **Frontend** | React.js | Bileşen tabanlı kullanıcı arayüzü ve state yönetimi |
| **Yönlendirme** | React Router DOM | Sayfa yenilenmeden dinamik navigasyon (`/official/detail/:id`) |
| **Backend** | Node.js & Express.js | RESTful API uç noktaları ve HTTP akış kontrolü |
| **Veritabanı** | MS SQL Server (MSSQL) | M:N ilişkisel veri modeli, T-SQL Transaction yönetimi |
| **Veritabanı Sürücüsü** | `mssql` | Node.js ile SQL Server arasında asenkron Connection Pool altyapısı |
| **Dosya Yönetimi** | Multer & File System | `multipart/form-data` görsel yüklemeleri ve `fs.unlinkSync` disk temizleme mekanizması |
| **Tasarım / UI** | Semantic HTML5, CSS3 | Flexbox, CSS Grid ve bileşen bazlı özel seçici sınıfları |

---

## Mühendislik Tercihleri ve Çözülen Zorluklar

* **Tablo İzolasyonu ile Performans Koruma:** Ana sayfa kart listelemelerinde ağ ve bellek yükünü azaltmak amacıyla uzun rota metinleri ana tablodan soyutlanarak `OfficialPlaceDetails` tablosuna taşınmıştır.
* **SQL Injection Koruması:** API katmanındaki tüm T-SQL sorguları parametrik tipler (`sql.Int`, `sql.NVarChar`) üzerinden bağlanarak sorgu güvenliği sağlanmıştır.
* **Asenkron Disk ve Veri Senkronizasyonu:** Rota veya gönderi silme/güncelleme işlemlerinde sunucu diskinde yetim (çöp) dosya kalmaması için veritabanı silme işlemleriyle asenkron dosya temizliği (`fs.unlinkSync`) senkronize edilmiştir.
* **State ve Prop Yönetimi:** Katmanlı bileşenler arasındaki veri akışında prop tünelleme (prop drilling) yerine bağımsız tetikleyiciler kurgulanarak state senkronizasyonu sağlanmıştır.

---

## Testler ve Sistem Analizi

* **Çapraz Tarayıcı Testleri:** Google Chrome ve Microsoft Edge üzerinde fonksiyonel testler ve SQL transaction kararlılık doğrulamaları yapılmıştır.
* **Google Lighthouse Analizi:**
  * Masaüstü: **79** Genel Performans, **100** Best Practices, **89** Erişilebilirlik.
  * Mobil: **46** Performans. 
  * *Darboğaz Tespiti:* Ham `.jpg/.png` dosyalarının doğrudan sunulması, CSS bloklamaları ve derin DOM ağacının mobil skoru etkilediği mühendislik raporunda belgelenmiştir.

---

## Gelecek Faz Geliştirmeleri (Roadmap)

- [ ] **Görsel Optimizasyonu:** `sharp` entegrasyonu ile otomatik `.webp` dönüşümü ve çoklu çözünürlük desteği.
- [ ] **Tailwind CSS Geçişi:** Mobil uyumluluğu artırmak ve stil çakışmalarını ortadan kaldırmak için Utility-first mimariye geçiş.
- [ ] **Gelişmiş Güvenlik:** Token bazlı geçici oturumun endüstri standardı `JWT` ve `bcrypt` (salted hash) altyapısına yükseltilmesi.
- [ ] **Gastronomi Modülü:** Şehirlere ait yöresel restoran rotaları için `Restaurants` ve `RestaurantDetails` veri tablolarının eklenmesi.
- [ ] **İç İçe Yorum Sistemi:** Yorumlara yanıt dönebilmeyi sağlayan self-referencing foreign key veritabanı modeli.

---

## Geliştirici Ekibi

* **Berat Ese** (252145034)
* **Turgut Yalazan** (252145029)
* **Berkay Yücel** (252145031)

*Yalova Üniversitesi Yalova MYO - Yazılım Uygulama ve Geliştirme Bölümü*  
*Proje Danışmanı: Tuğba Saray Çetinkaya*
