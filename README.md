# Anizium for webOS

**Türkçe** · [English](README.en.md) · [Kurulum](#kurulum) · [Güncelleme](#güncelleme) · [Sorun giderme](#sorun-giderme) · [Son sürümü indir](https://github.com/mert-ayhan/anizium-webos/releases/latest)

LG webOS TV için bağımsız, Türkçe arayüzlü bir [Anizium](https://anizium.co/) istemcisi. Kumandayla anime arayabilir, profilini ve listeni yönetebilir, bölümleri kaldığın yerden izleyebilirsin. Kurulumdan sonra bilgisayarın açık kalması gerekmez.

İnternet bağlantısı ve Anizium hesabı gerekir. Profil, abonelik ve içerik erişimini Anizium belirler. Bu proje Anizium veya LG tarafından yayımlanmıyor.

## Ekran görüntüleri

Görüntüler LG webOS TV'den alındı. İzleme geçmişi ve arama terimi bu tanıtım için oluşturuldu.

[![Ana sayfada İzlemeye Devam Et satırı, sıradaki bölüm numaraları ve ilerleme çubukları](docs/screenshots/home.jpg)](docs/screenshots/home.jpg)

| Sezon ve bölüm seçimi | Arama sonuçları |
| :---: | :---: |
| [![Demon Slayer detaylarında sezonlar ve seçili üçüncü bölüm](docs/screenshots/episodes.jpg)](docs/screenshots/episodes.jpg) | [![Dragon Ball aramasında bulunan dizi ve filmler](docs/screenshots/search.jpg)](docs/screenshots/search.jpg) |

## Desteklenen sürümler

Tek paket, 2014'teki webOS 1'den başlayarak bütün webOS TV sürümleri için hazırlandı.

| webOS | TV yılı | Nasıl denendi |
| --- | --- | --- |
| 6 | 2021 | Gerçek TV'de, gerçek bölümlerle |
| 2 | 2015 | Gerçek TV'de (webOS 2.2.3) bir kullanıcı tarafından, ayrıca sanal TV'de |
| 3, 4, 5 | 2016–2020 | Bilgisayarda, aynı kuşak tarayıcı motoru ve Node.js sürümüyle |
| 22 ve sonrası | 2022+ | Bilgisayarda, güncel Chromium ve Node.js ile |
| 1 | 2014 | Bilgisayarda, yalnızca yerel servis |

webOS 2 ve 6 dışındaki sürümlerde video oynatma henüz gerçek bir TV'de doğrulanmadı. Denersen TV modelini, webOS sürümünü ve sonucu [Issues](https://github.com/mert-ayhan/anizium-webos/issues) sayfasına yaz.

## Kurulum

### TV'yi hazırla

1. TV ile bilgisayarını aynı ağa bağla.
2. TV'de LG'nin **Developer Mode** uygulamasını aç, giriş yap ve **Dev Mode Status** seçeneğini etkinleştir. İstenirse TV'yi yeniden başlat. [LG'nin rehberi](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) bu adımları ekran görüntüleriyle gösterir.
3. Developer Mode'u tekrar aç, **Key Server** seçeneğini etkinleştir ve ekrandaki IP adresini not et.

Sonra aşağıdaki iki yoldan birini seç.

### Yapay zekâ ile kurulum

Promptu kopyala, `<TV_IP>` yerine TV'nin IP adresini yaz ve bilgisayarında terminal komutu çalıştırabilen bir yapay zekâ asistanına ver. Eşleştirme kodunu veya hesap şifreni sohbete yazma.

```text
LG webOS TV'me Anizium for webOS'u kur ve aç. TV adresi <TV_IP>.
Developer Mode ve Key Server açık. Bilgisayarım TV ile aynı ağda.

https://github.com/mert-ayhan/anizium-webos/releases/latest adresinden
son kararlı sürümün .ipk dosyasını ve SHA256SUMS dosyasını indir.
IPK'nın SHA-256 değerini doğrula. Değer eşleşmezse kurulumu durdur.

Bilgisayarda LG webOS CLI'yi (npm paketi @webos-tools/cli) kontrol et,
eksikse kur. Yalnızca verdiğim TV adresini kullan. Mevcut eşleştirme
çalışıyorsa onu kullan. Yeni bir eşleştirme gerekirse kodu kendi
terminalime girmem için beni yönlendir. Kodu sohbette isteme.

Uygulama zaten yüklüyse kaldırmadan güncelle. co.anizium.tv uygulamasını
başlat ve TV'de çalıştığını doğrula. Kurulan sürümü ve sonucu bildir.
Anizium hesabıma TV'den kendim giriş yapacağım. Bir adımı kendin
yapamıyorsan çalıştırmam gereken komutu göster.
```

### Elle kurulum

1. Bilgisayarına Node.js 20 veya üzerini ve [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-introduction)'yi kur.

   ```sh
   npm install -g @webos-tools/cli
   ares-config --profile tv
   ```

2. TV'yi tanıt. Sihirbazda **add** seç. Ad olarak `lgtv`, adres olarak TV'nin IP'sini, bağlantı noktası olarak `9922`, kullanıcı adı olarak `prisoner` gir.

   ```sh
   ares-setup-device
   ```

3. Eşleştir. Komut istediğinde Developer Mode ekranındaki kodu gir.

   ```sh
   ares-novacom --device lgtv --getkey
   ```

4. [Son sürümün](https://github.com/mert-ayhan/anizium-webos/releases/latest) **Assets** bölümünden `co.anizium.tv_1.1.5_all.ipk` dosyasını indir. İndirdiğin klasörde kur ve aç.

   ```sh
   ares-install --device lgtv co.anizium.tv_1.1.5_all.ipk
   ares-launch --device lgtv co.anizium.tv
   ```

Uygulama açılınca TV'den Anizium hesabına giriş yap. Bilgisayarını artık kapatabilirsin.

## Güncelleme

Uygulama kendini güncellemez. Yeni sürümü eskisinin üzerine kur. **Uygulamayı kaldırma**, kaldırırsan kayıtlı oturumun silinebilir.

Yeni sürümlerden haberdar olmak için GitHub'da **Watch → Custom → Releases** seçeneğini aç.

### Yapay zekâ ile güncelleme

TV'yi ve TV'deki Developer Mode uygulamasını aç. Promptu kopyala, `<TV_IP>` yerine Developer Mode ekranındaki adresi yaz.

```text
LG webOS TV'mdeki Anizium for webOS uygulamasını (co.anizium.tv) son
sürüme güncelle. TV adresi <TV_IP>. TV açık, Developer Mode etkin ve
bilgisayarım TV ile aynı ağda. Bu bilgisayar TV ile daha önce eşleşmişti.

Önce LG webOS CLI ile (npm paketi @webos-tools/cli) TV'de kurulu sürümü
öğren. Kayıtlı cihazın IP adresi farklıysa yalnızca adresini düzelt.
Eşleştirme çalışmıyorsa Key Server'ı açmam ve kodu kendi terminalime
girmem için beni yönlendir. Kodu sohbette isteme.

https://github.com/mert-ayhan/anizium-webos/releases/latest adresindeki
son kararlı sürümle karşılaştır. Aynıysa bir şey kurma ve bana bildir.
Yeniyse .ipk ve SHA256SUMS dosyalarını indir, IPK'nın SHA-256 değerini
doğrula. Değer eşleşmezse dur.

Çalışan uygulamayı kapat ve yeni IPK'yı üzerine kur. Kurulum hata verse
bile uygulamayı bana sormadan kaldırma, oturumum silinebilir. Uygulamayı
başlat, kurulu sürümü yeniden oku ve eski sürümü, yeni sürümü ve sürüm
notlarındaki önemli değişiklikleri bildir.
```

### Elle güncelleme

Yeni IPK'yı indirdiğin klasörde çalıştır.

```sh
ares-launch --device lgtv --close co.anizium.tv
ares-install --device lgtv co.anizium.tv_1.1.5_all.ipk
ares-launch --device lgtv co.anizium.tv
```

Kurulu sürümü görmek için `ares-install --device lgtv --listfull` komutunun çıktısında `co.anizium.tv` bölümündeki `version` satırına bak.

### Developer Mode süresi

Developer Mode sınırlı bir süre açık kalır. Süre bittikten sonra TV yeniden başlarsa bu mod kapanır ve **uygulama TV'den silinir**. Kalan süreyi TV'deki Developer Mode uygulamasından takip et ve bitmeden **EXTEND** ile uzat. Uygulama silindiyse [kurulum](#kurulum) adımlarını tekrarla.

## Kullanım

### Kumanda

| Tuş | Katalogda | Oynatıcıda |
| --- | --- | --- |
| Sağ / Sol | Kart veya düğme seç | 10 saniye sar, basılı tutarak 30 saniyelik adımlarla ilerle |
| Yukarı / Aşağı | Satır değiştir | Ses, altyazı, kalite ve kaynak menüsünü aç |
| Yukarı | Devam kartından üst düğmelere geç | İntro atlama düğmesi görünüyorsa introyu atla |
| OK | Seç veya klavyeyi aç | Duraklat, oynat veya menü seçimini uygula |
| Kanal + / − | — | Sonraki veya önceki bölüm |
| Geri | Önceki ekran | Menüyü kapat veya bölümden çık |

### Kaldığın yerden devam etme

- **İzlemeye Devam Et** kartı ve üst başlık, OK ile açılacak sezonu ve bölümü gösterir. İlerleme çubuğu o bölüme aittir.
- Duraklattığında, bölümden çıktığında ve oynatma sırasında yaklaşık 30 saniyede bir konum Anizium'a kaydedilir. TV kayıtlı saniyeye ulaşana kadar görüntü ve ses kısa süre kapalı kalabilir.
- Bir bölüm bittiğinde sıradaki izlenmemiş bölüm seçilir. Sezon sonunda sonraki sezona geçilir. Finali önce izlediysen atladığın bir bölüm listede kalır.
- Yayımlanmış tüm bölümler bittiyse dizi devam listesinden kalkar. İzleme geçmişin korunur. Tekrar izlemek için aramadan **Detaylar** ekranını açıp bölümü seç.

## Sorun giderme

| Sorun | Ne yapmalı |
| --- | --- |
| **Anizium istemcisi yüklenemedi** | İnternet bağlantını kontrol edip **Tekrar Dene**'yi seç. Sürerse [uygulamayı güncelle](#güncelleme). Anizium kendi betiklerini değiştirdiğinde yeni sürüm gerekebilir. |
| Video açılmıyor veya takılıyor | Hata ekranında **Kaynağı Değiştir**'i, oynatma sırasında menüdeki **Kaynak** düğmesini seç. Eski modeller 4K veya yüksek bit hızlı videoyu açamayabilir, **Kalite** menüsünden daha düşük bir seçenek dene. |
| **Teknik ayrıntı** kutusunda **DNS yok**, **TCP yok** veya **TLS yok** yazıyor | TV video sunucusuna bağlanamıyor. TV'yi telefonunun mobil internetine bağlayıp dene. Video açılırsa sorun ev ağında veya internet sağlayıcısındadır, modemi yeniden başlat ve DNS ayarını kontrol et. |
| **Teknik ayrıntı** kutusunda kurduğundan daha eski bir sürüm yazıyor | TV eski sürümü bellekte tutuyor. TV'nin fişini 10 saniye çekip tak. 1.1.4 ve sonrasını kurduğunda uygulama açılırken yeni sürüme kendisi geçer. |
| **Yerel TV servisi zaman aşımına uğradı** | OK ile tekrar dene. Sürerse TV'yi yeniden başlat. Önce Developer Mode süresinin bitmediğini kontrol et. |
| Bilgisayar TV'ye bağlanamıyor | TV'nin açık ve aynı ağda olduğunu kontrol et. IP adresi değiştiyse `ares-setup-device` sihirbazında **modify** ile düzelt. Gerekirse **Key Server**'ı açıp yeniden eşleştir. |
| Uygulama TV'den kayboldu | [Developer Mode süresi](#developer-mode-süresi) bitmiş olabilir. Modu yeniden etkinleştirip uygulamayı kur. |

Sorun sürerse [Issues](https://github.com/mert-ayhan/anizium-webos/issues) sayfasına TV modelini, webOS sürümünü, uygulama sürümünü ve ekrandaki hatayı yaz. Ekranda çıkarsa **Teknik ayrıntı** kutusunun fotoğrafını ekle. Kutu 10 saniye görünür, içinde oturum bilgisi veya video bağlantısı gösterilmez. Hesap bilgisi, IP adresi, eşleştirme kodu, ağ kaydı veya imzalı video bağlantısı paylaşma.

## Gizlilik

- Oturum bilgisi ve seçili profil TV'de saklanır. Ortak kullanılan TV'de **Profil → Oturumu Kapat** seçeneğini kullan.
- Yerel webOS servisi yalnızca TV'nin kendi ağ arayüzünde (`127.0.0.1:18420`) çalışır. Video ve altyazı isteklerini, webOS 1–3'te ayrıca Anizium API isteklerini TV üzerinde iletir. Geçici bağlantıları bellekte tutar.

## Kaynaktan derleme

Node.js 22.14 veya üzeri ve npm gerekir. Depo kökünde çalıştır.

```sh
npm ci
npm test
npm run package
```

Paket `dist/` altına yazılır. Eşleştirdiğin cihazın adı `lgtv` ise `npm run install-tv` ve `npm run launch` ile kurup açabilirsin. Testler yapay verilerle çalışır. `npm run check:provider` ayrıca internet üzerinden sağlayıcının güncel istemcisini ve oynatıcı sayfasını doğrular. TV veya oturum gerekmez.

## Lisans

Özgün proje kodu [MIT lisansı](LICENSE) altındadır. Marka, logo, web betikleri ve medya için [üçüncü taraf notlarına](THIRD_PARTY.md) bak.
