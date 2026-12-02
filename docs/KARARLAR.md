# Karar kaydı (2 Aralık 2026, yerel saat)

Saatler komut çıktılarından alınmıştır. Sohbette geçen bazı saatler tahmindi; esas olan bu tablodur.

| Saat | Karar | Neden |
|---|---|---|
| 22:16 | Başlangıç, ortam incelemesi | |
| 22:17–22:21 | Volina Studio incelendi; ilk karar bağımsız yerel LiveKit ajanı | Studio'da özel araç yok, Freya anahtarı yok |
| ~22:21 | **Yön 1 (operatör):** Studio çalışma zamanı kullanılacak, ayrı worker ve anahtar kopyası yok | Operatör kararı |
| 22:22 | `volina-studio` için izole worktree ve ayrı yerel Supabase | Mevcut yerel ve uzak projelere dokunmamak |
| 22:25 | Şema ve tohum verisi hazır: 8 vaka, 7 yer | |
| 22:31 | İlk 45 test gerçek Postgres'te geçti; worker köprüsü 42/42 | |
| 22:32–22:38 | **Yön 2 (operatör):** AWS'deki canlı Studio'ya API istemcisi; yerel worker ve `studio-bridge.sh` başlatılmayacak, sağlayıcı anahtarı eklenmeyecek | Operatör kararı |
| 22:38 | Canlı sürümde iki eksik bulundu: API anahtarıyla tarayıcı oturumu ve görüşme içi özel araç | `docs/STUDIO-BOSLUK.md` |
| 22:38 | `studio-bridge.sh` ve `studio-provision.mjs` silindi; hiç çalıştırılmadı. İzole Studio Supabase'i durduruldu | Yön 2 |
| 22:42–22:46 | İki ekran, kuyruk, kurye akışı; arayüz senaryoları başsız tarayıcıyla denendi | |
| 22:46 | 52/52 test, üretim derlemesi temiz | |
| 22:51 | **Yön 3 (operatör):** izole worktree'deki yerel Studio çalışma zamanı ve tarayıcı ses testi yolu | Canlı Studio'da iki yetenek eksikti |
| 22:55 | İlk sentetik ses turu (macOS Yelda): asistan konuştu, söz yazıya döküldü | |
| 22:55–23:07 | Worker iş almadı. Neden: yoğun makinede bildirilen CPU yükü; hem SDK hem LiveKit sunucusu işi reddetti. Yalnızca yerelde açılan sabit yük bildirimi eklendi | Mikrofon için ayrılan 15 dakika burada aşıldı |
| 23:02 | Sentetik provada üç kusur düzeltildi: tarih atlanması, araya giren sorudan sonra eski teklif, teklife "hayır"ın `declined_delivery` sayılması | |
| 23:07 | Banka uygulaması üretim derlemesiyle çalıştırıldı. Geliştirme modunda panel görüşmenin 2. saniyesinde kapandı; aynı anda (23:06:58) arayüz dosyaları değişmişti. Olası neden sayfanın yeniden yüklenmesi, kesin kanıtlanmadı | |
| 23:09 | Sentetik sesle uçtan uca rezervasyon | Gerçek mikrofon değildir |
| 23:12:13–23:13:25 | **Gerçek mikrofonla rezervasyon** (operatör konuştu), ayrıntı `docs/SES-KANITI.md` | |
| 23:26 | Telefon ön incelemesi: vaka asistanını telefona bağlamak SIP bilgisi ve 30–35 dk (tahmin) istiyor | Süre |
| 23:30 ve 23:32 | Canlı Studio'nun genel test asistanıyla, operatörün kayıtlı kendi telefonuna iki Netgsm denemesi: ikisi de yaklaşık 1 saniyede SIP 486 | Neden bulunamadı. Vaka verisi kullanılmadı |
| ~23:33 | **Yön 4 (operatör):** telefondan vazgeçildi, tarayıcı (web) görüşmesiyle teslim | Hat çalışmadı; web görüşmesi gerçek mikrofonla çalışmıştı |
| 23:35 | 52/52 test geçici, ayrı bir yerel Supabase'de geçti | Mikrofonla yapılan rezervasyonu silmemek |
| 23:35 | Güvenlik başlıkları eklendi, yeniden derlendi | |
| 23:36 | Aynı geçici kopyada banka ve kurye ekranları başsız tarayıcıyla uçtan uca denendi | Arayüz dosyaları 23:06–23:11 arasında değişmişti |

## Koyduğum kurallar ve varsayımlar

- **Hitap:** veride cinsiyet yok, "Hanım/Bey" yerine ad soyad söylenir.
- **Kurye ataması kurgudur:** Kurye 1 Kadıköy ve Ataşehir, Kurye 2 Şişli ve Beşiktaş.
- **Son an:** kapanış saati verilmediği için aralığın başlangıcı.
- **Onay:** tekliften sonraki bütün müşteri sözlerine bakılır. Soru, düzeltme, ret ya da teklifte olmayan gün varsa onay sayılmaz ve teklif geçersiz olur. Yanlış rezervasyondansa yeniden sormak. (3 Aralık notu: niyet budur; sınıflandırma bazı belirsiz sözleri yine de kabul ediyor, bkz. [bilinen kusurlar](KAPSAM.md#bilinen-kusurlar).)
- **Doğrulama:** iki yanlış karşılaştırma vakayı kilitler, yeniden bağlanmak sıfırlamaz. Anlaşılmayan söz sayılmaz. Tam doğum tarihi yalnızca sentetik vaka için; gerçek bankada doğrulama bankanın uygulamasına devredilir.
- **Cevapsız arama:** en fazla 2, aralarında 3 saat. Saat 09–18 dışında geri arama kabul edilmez.
- **Başarısız fiziksel teslimat** yeri geri açmaz, vaka banka incelemesine düşer.

## Bilerek dışarıda kalanlar

- Canlı (AWS) Studio ile ses (nedeni `docs/STUDIO-BOSLUK.md`), vaka asistanıyla telefon araması, otomatik yeniden arama zamanlayıcısı (kuyruk süreyi hesaplar, arayan operatördür).
- Yeni aralık yayınlama ekranı (mevcut aralığın yer sayısı değişir), banka incelemesindeki vakayı yeniden açma düğmesi (doğrulama kilidi hariç).
- Giriş hız sınırı ve gerçek kimlik sağlayıcı: giriş, erişim koduyla demo girişidir.
