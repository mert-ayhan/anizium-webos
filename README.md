# Anizium for webOS

**Türkçe** · [English](README.en.md) · [Yapay zekâ ile kurulum](#yapay-zekâ-ile-kurulum) · [Son sürümü indir](https://github.com/mert-ayhan/anizium-webos/releases/latest)

LG webOS TV için bağımsız, Türkçe arayüzlü bir [Anizium](https://anizium.co/) istemcisi. Kumandayla anime arayabilir, profilini ve listeni yönetebilir, bölümleri kaldığın yerden izleyebilirsin. Kurulumdan sonra bilgisayarın açık kalması gerekmez.

Tek paket, 2014'teki webOS 1'den başlayarak bütün webOS TV sürümleri için hazırlandı. [Hangi sürümlerde denendiğine](#desteklenen-sürümler) bak. İnternet bağlantısı ve Anizium hesabı gerekir. Profil, abonelik ve içerik erişimini Anizium belirler. Bu proje Anizium veya LG tarafından yayımlanmıyor.

## Ekran görüntüleri

Görüntüler LG webOS TV'den alındı. İzleme geçmişi ve arama terimi bu tanıtım için oluşturuldu.

[![Ana sayfada İzlemeye Devam Et satırı, sıradaki bölüm numaraları ve ilerleme çubukları](docs/screenshots/home.jpg)](docs/screenshots/home.jpg)

| Sezon ve bölüm seçimi | Arama sonuçları |
| :---: | :---: |
| [![Demon Slayer detaylarında sezonlar ve seçili üçüncü bölüm](docs/screenshots/episodes.jpg)](docs/screenshots/episodes.jpg) | [![Dragon Ball aramasında bulunan dizi ve filmler](docs/screenshots/search.jpg)](docs/screenshots/search.jpg) |

## Desteklenen sürümler

| webOS | TV yılı | Nasıl denendi |
| --- | --- | --- |
| 6 | 2021 | Gerçek TV'de, gerçek bölümlerle |
| 2, 3, 4, 5 | 2015–2020 | Bilgisayarda, aynı kuşak tarayıcı motoru ve Node.js sürümüyle. Arayüz yapay veriyle, yerel servis Anizium'un sunucularıyla sınandı |
| 1 | 2014 | Bilgisayarda, yalnızca yerel servis |
| 22 ve sonrası | 2022+ | Bilgisayarda, güncel Chromium ve Node.js ile |

webOS 6 dışındaki sürümlerde video oynatma henüz gerçek bir TV'de doğrulanmadı. Denersen TV modelini, webOS sürümünü ve sonucu [Issues](https://github.com/mert-ayhan/anizium-webos/issues) sayfasına yazabilirsin. Eski modeller 4K veya yüksek bit hızlı videoyu açamayabilir, bu durumda **Kalite** menüsünden daha düşük bir seçenek dene.

## Yapay zekâ ile kurulum

1. TV ile bilgisayarını aynı ağa bağla. TV'de LG'nin **Developer Mode** uygulamasını aç, giriş yap ve **Dev Mode Status** seçeneğini etkinleştir. Gerekirse TV'yi yeniden başlat. [LG'nin kurulum rehberi](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) bu adımları ekran görüntüleriyle gösterir.
2. Developer Mode'u tekrar aç, **Key Server** seçeneğini aç ve TV'nin IP adresini not et. Eşleştirme kodunu veya hesap şifreni sohbete yazma.
3. Aşağıdaki promptu kopyala. `<TV_IP>` yerine TV'de gördüğün yerel IP adresini yaz ve promptu bilgisayarında terminal komutu çalıştırabilen bir yapay zekâ asistanına ver.

```text
LG webOS TV'me Anizium for webOS'u kur ve aç. TV adresi <TV_IP>.
Developer Mode ve Key Server açık. Bilgisayarım TV ile aynı ağda.

https://github.com/mert-ayhan/anizium-webos/releases/latest adresinden
son kararlı sürümün .ipk dosyasını ve SHA256SUMS dosyasını indir.
IPK'nın SHA-256 değerini doğrula. Değer eşleşmezse kurulumu durdur.

Bilgisayarda LG webOS CLI'yi kontrol et, eksikse kur. Yalnızca verdiğim
TV adresini kullan. Mevcut eşleştirme çalışıyorsa onu kullan. Yeni bir
eşleştirme gerekirse kodu kendi terminalime girmem için beni yönlendir.
Kodu sohbette isteme. Anizium hesabıma TV'den kendim giriş yapacağım.

Uygulama zaten yüklüyse kaldırmadan güncelle. co.anizium.tv uygulamasını
başlat ve TV'de çalıştığını doğrula. Kurulan sürümü ve sonucu bildir.
Bir adımı kendin yapamıyorsan çalıştırmam gereken komutu göster.
```

Uygulama açılınca gerekiyorsa TV'den Anizium hesabına giriş yap. Kurulum tamamlandığında bilgisayarını kapatabilirsin.

## Elle kurulum

1. [Sürümler](https://github.com/mert-ayhan/anizium-webos/releases/latest) sayfasındaki **Assets** bölümünden `co.anizium.tv_1.1.0_all.ipk` dosyasını indir.
2. TV ile bilgisayarı aynı ağa bağla. LG'nin [Developer Mode rehberini](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) izleyerek TV'de geliştirici modunu aç. Yeniden başlatma istenirse TV'yi yeniden başlat.
3. Bilgisayarında [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-introduction) ile aşağıdaki komutları çalıştır. Kurulum sihirbazında **add** seç. Hedef adı olarak `lgtv`, adres olarak TV'de gördüğün IP'yi, bağlantı noktası olarak `9922` ve kullanıcı adı olarak `prisoner` gir.

```sh
ares-config --profile tv
ares-setup-device
```

4. TV'deki Developer Mode uygulamasında **Key Server** seçeneğini aç. Aşağıdaki ilk komut istediğinde TV'deki kodu gir. Kurulum komutunu IPK dosyasını indirdiğin klasörde çalıştır.

```sh
ares-novacom --device lgtv --getkey
ares-install --device lgtv co.anizium.tv_1.1.0_all.ipk
ares-launch --device lgtv co.anizium.tv
```

**Güncellerken** çalışan uygulamayı `ares-launch -d lgtv -c co.anizium.tv` komutuyla kapat ve yeni IPK'yı kur. Uygulamayı kaldırmak kayıtlı oturumu silebilir. Developer Mode süresini TV'den takip et ve bitmeden **EXTEND** ile uzat.

## Kaldığın yerden devam etme

- **İzlemeye Devam Et** kartı ve üst başlık, OK ile açılacak sezonu ve bölümü gösterir. İlerleme çubuğu o bölüme aittir.
- Duraklattığında, bölümden çıktığında ve oynatma sırasında yaklaşık 30 saniyede bir konum Anizium'a kaydedilir. TV kayıtlı saniyeye ulaşana kadar görüntü ve ses kısa süre kapalı kalabilir.
- Bir bölüm bittiğinde sıradaki izlenmemiş bölüm seçilir. Sezon sonunda sonraki sezona geçilir. Finali önce izlediysen atladığın bir bölüm listede kalır.
- Yayımlanmış tüm bölümler bittiyse dizi devam listesinden kalkar. İzleme geçmişin korunur. Tekrar izlemek için aramadan **Detaylar** ekranını açıp bölümü seç.

## Kumanda

| Tuş | Katalogda | Oynatıcıda |
| --- | --- | --- |
| Sağ / Sol | Kart veya düğme seç | 10 saniye sar, basılı tutarak 30 saniyelik adımlarla ilerle |
| Yukarı / Aşağı | Satır değiştir | Ses, altyazı, kalite ve kaynak menüsünü aç |
| Yukarı | Devam kartından üst düğmelere geç | İntro atlama düğmesi görünüyorsa introyu atla |
| OK | Seç veya klavyeyi aç | Duraklat, oynat veya menü seçimini uygula |
| Kanal + / − | — | Sonraki veya önceki bölüm |
| Geri | Önceki ekran | Menüyü kapat veya bölümden çık |

## Kaynaktan derleme

Node.js 22.14 veya üzeri ve npm gerekir. Depo kökünde çalıştır.

```sh
npm ci
npm test
npm run package
```

Paket `dist/` altına yazılır. Eşleştirdiğin cihazın adı `lgtv` ise `npm run install-tv` ve `npm run launch` ile kurup açabilirsin. Testler yapay verilerle çalışır. `npm run check:provider` ayrıca internet üzerinden sağlayıcının güncel istemcisini ve oynatıcı sayfasını doğrular. TV veya oturum gerekmez.

## Gizlilik ve sorun giderme

- Oturum bilgisi ve seçili profil TV'de saklanır. Ortak kullanılan TV'de **Profil → Oturumu Kapat** seçeneğini kullan. Hata bildirirken hesap, IP adresi, eşleştirme kodu, ağ kaydı veya imzalı video bağlantısı paylaşma.
- Yerel webOS servisi yalnızca TV'nin kendi ağ arayüzünde (`127.0.0.1:18420`) çalışır. Video ve altyazı isteklerini, webOS 1–3'te ayrıca Anizium API isteklerini TV üzerinde iletir. Geçici bağlantıları bellekte tutar.
- Oynatma sorunu yaşarsan **Kaynağı Değiştir** seçeneğini dene. İstemci yüklenemiyorsa internet bağlantını ve yeni sürüm olup olmadığını kontrol et. Anizium betiklerini değiştirdiğinde uyumluluk denetimi güncelleme gerektirebilir.

## Lisans

Özgün proje kodu [MIT lisansı](LICENSE) altındadır. Marka, logo, web betikleri ve medya için [üçüncü taraf notlarına](THIRD_PARTY.md) bak.
