# Kart teslimatı: banka ve kurye

Teslim edilemeyen kredi kartları için sesli asistanın çağırdığı banka servisi, banka ekranı ve kurye ekranı. Bütün veriler sentetiktir, hiçbir numara aranmaz.

## Hızlı başlangıç

Gerekenler: Node 22+, Docker (açık), Supabase CLI, `psql`, `openssl`. Denenen sürümler: Node 23.11.0, npm 11.6.3, Supabase CLI 2.98.2, psql 17.4, Docker 28.0.4, macOS. Model ya da ses sağlayıcı hesabı gerekmez.

Klonladığınız klasörün içinde:

```bash
npm install
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,realtime,storage-api,postgres-meta,mailpit,supavisor
npm run env                          # .env.local dosyasını yerel, rastgele sırlarla üretir
echo "DEMO_HARNESS=1" >> .env.local  # banka ekranında araç düzeneğini açar
npm run dev
```

- Banka: <http://127.0.0.1:3300/banka>
- Kurye: <http://127.0.0.1:3300/kurye> (ayrı tarayıcı profili ya da gizli pencere; aynı profilde son giriş öncekinin yerini alır)

**Giriş kodları** sizin makinenizde üretilir, kendi `.env.local` dosyanızdadır: banka için `BANK_ACCESS_CODE`, kurye için `COURIER_ACCESS_CODES` (biçim `kurye-1:KOD,kurye-2:KOD`; yalnızca `KOD` girilir).

`supabase start` ilk çalışmada şemayı ve demo verisini kendisi yükler; **sıfırlama komutu gerekmez**. Banka ekranında "STUDIO_API_KEY tanımlı değil" notu görmeniz normaldir: yalnızca ses bağlı değildir, geri kalan her şey çalışır.

## Üç değerlendirme yolu

| Yol | Durum | Nasıl |
|---|---|---|
| **1. Ekranlar ve araç düzeneği** | Temiz kopyada denendi. Ses değildir | Aşağıdaki 3 dakikalık deneme |
| **2. Kayıttaki ses (Volina)** | Kayıtta gerçek Türkçe mikrofonla çalıştı. **Bu repo tek başına sesi çalıştırmaz**: özel Volina Studio kaynağı ve model anahtarları ister | [docs/SES-KURULUM.md](docs/SES-KURULUM.md) |
| **3. Kendi Freya asistanınız** | Freya'da **denenmedi**. Freya'nın herkese açık belgeleri, güvenli onay için gereken müşteri sözü kanıtını tanımlamıyor; bu yüzden uçtan uca Freya rezervasyonu henüz yok | [docs/FREYA.md](docs/FREYA.md) |

Telefon (PSTN): vaka asistanı telefonda denenmedi.

## 3 dakikalık deneme

Senaryo tarihi sabittir: **2 Aralık 2026 Çarşamba 10:00**. Bilgisayarınızın tarihinden bağımsızdır. Yalnızca oturum süreleri gerçek saati kullanır.

1. **Başlangıç.** `/banka`: 8 açık vaka, 7 kalan teslimat yeri, kapasite açığı 1 (Kadıköy 1 yer). `/kurye` (Kurye 1 ve Kurye 2): bütün işler boş.
2. **Vaka.** Kuyrukta **Can Yıldız** → sağ panelin altında **Araç düzeneği (ses değil)** → **Düzenek oturumu aç**.
3. **Doğrulama.** `9 Ocak 1981` yazın → **Söz ekle** → **Son sözü doğrula** → `matched`.
4. **Seçim.** **Aralıkları getir** → **Teklif: 3 Aralık Perşembe, öğleden sonra iki ile altı arasında** → `proposed`. Hemen **Onayı gönder** derseniz `awaiting_customer` döner: müşteri cevap vermeden rezervasyon olmaz.
5. **Onay.** `Evet, onaylıyorum` yazın → **Söz ekle** → **Onayı gönder** → `booked`.
6. **Kurye.** Kurye 1 ekranında 3 Ara Per 14:00–18:00 altında tek iş: Can Yıldız. Bankada 7 açık vaka, 6 kalan yer; kaynak "Araç düzeneği".

Bu deneme, asistanın kullandığı aynı araç kodunu ve gerçek Postgres işlemlerini çalıştırır. Müşterinin sözlerini siz yazarsınız; konuşma tanıma, model ve ses denenmiş olmaz.

**İsteğe bağlı: Kadıköy dolunca**

1. `npm run demo:kadikoy` → Mehmet Demir perşembeye yazılır. Elle eklenmiş kayıttır, ekranda "Demo kurulumu" görünür. Yalnızca başlangıç verisinde, bir kez çalıştırın.
2. **Ayşe Kaya** (`14 Mart 1988`) ile aynı adımlar → cuma aralığı → Kadıköy dolar.
3. **Zeynep Arslan** (`27 Haziran 1993`) → **Aralıkları getir** → `no_capacity` → **Sonucu kaydet (izin: evet)** → `recorded`.
4. Kurye 1 → 4 Ara Cum, Kadıköy → **+**. Bankada Zeynep "Yeni yer açıldı ve müşterinin izni var" ile yeniden aranabilir olur. Rezervasyon kendiliğinden yapılmaz.

## Veriyi değiştiren komutlar

| Komut | Etki |
|---|---|
| `npm run demo:reset` | Yerel demo verisini **siler**, başlangıca döner |
| `npm test` | Her testten önce aynı veriyi **siler** |
| `npm run demo:kadikoy`, `npm run demo:persembe` | Kayıt ekler; demo saatini 3 Aralık 09:30'a alır |

Hepsi yalnızca `127.0.0.1:58722` adresine yazar. Durdurmak için uygulamada Ctrl+C, sonra `supabase stop` (veriyi saklar).

## Ayarlar

Tarayıcıya giden gizli ya da `NEXT_PUBLIC_` ayar yoktur; hepsi sunucudadır.

- **Zorunlu, `npm run env` üretir:** `CASE_SUPABASE_URL`, `CASE_SUPABASE_SECRET_KEY`, `SESSION_SECRET`, `CASE_BRIDGE_SECRET`, `BANK_ACCESS_CODE`, `COURIER_ACCESS_CODES`
- **İsteğe bağlı:** `DEMO_HARNESS=1`
- **Yalnızca ses:** `LOCAL_STUDIO_*` (yerel Studio; `scripts/studio-provision.mjs` yazar) ya da `STUDIO_*` (canlı Studio; gereken uç yok, [docs/STUDIO-BOSLUK.md](docs/STUDIO-BOSLUK.md))

## Testler

`npm test`: 52 test, gerçek yerel Postgres'e karşı servis testleri, saf fonksiyon testleri ve **sahte yanıtlı** Studio istemci testleri. 3 Aralık'ta temiz kopyada 52/52 geçti. Ses, tarayıcı ya da telefon testi içermez. Testlerin yakalamadığı, bilinen bir onay kusuru var: [docs/KAPSAM.md](docs/KAPSAM.md#bilinen-kusurlar).

## Sorun giderme

- **`npm run env` boş değer yazdıysa:** önce `supabase start` bitmeliydi. `.env.local` dosyasını silip yeniden çalıştırın (kodlar değişir).
- **58721/58722 ya da 3300 dolu:** bu portları kullanan diğer yerel projeyi durdurun. Portlar `supabase/config.toml`, `scripts/demo.sh` ve `tests/service.test.ts` içinde sabittir.
- **Güvenlik:** uygulama yalnızca 127.0.0.1'i dinler; Supabase CLI ise portlarını bütün ağ arayüzlerine, varsayılan parolayla açar. Güvenilmeyen ağda çalıştırmayın.
- **`npm audit`** (3 Aralık) yalnızca geliştirme bağımlılığı `vitest` zincirinde 3 bulgu verdi. Kayıttaki sürümü korumak için güncellenmedi.

## Sürüm, kanıt ve yapı

- **Hangi sürüm:** kayıttaki kod ile sonradan eklenen belgeler [docs/SURUM.md](docs/SURUM.md) içinde ayrılır.
- **Ses kanıtı:** [docs/SES-KANITI.md](docs/SES-KANITI.md). **Brif karşılığı, kanıt türleri, kusurlar:** [docs/KAPSAM.md](docs/KAPSAM.md). **Kararlar ve yön değişiklikleri:** [docs/KARARLAR.md](docs/KARARLAR.md)
- `supabase/migrations/` tablolar, RLS, atomik işlemler; doğum tarihi `private` şemasında
- `src/lib/tools.ts` asistan araçları, `src/lib/speech.ts` Türkçe tarih ve onay, `src/lib/queue.ts` iş kuyruğu
- `src/app/api/voice/tools/[tool]` ses çalışma zamanının çağırdığı uç
- `voice/` asistan talimatı ve Studio worker eki
- `ek/2026-12-03-freya/` **kayıttan sonra eklendi**, kayıttaki sonucun parçası değildir
