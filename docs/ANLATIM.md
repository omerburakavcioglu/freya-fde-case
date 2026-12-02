# Anlatım taslağı (en fazla 10 dakika)

Önce: `npm run demo:kadikoy` (Ayşe'nin gerçek mikrofonla yapılmış kaydı kalır; `demo:reset` onu siler). Banka ve kurye ayrı tarayıcı profillerinde açık.

1. **0:00 – Ne kurdum (1 dk).** İki ekran, Postgres'te kurallar, asistan araçları. Ses yolunun durumunu baştan söyle.
2. **1:00 – Kod yapısı (1,5 dk).** `supabase/migrations` (kilit, idempotency, RLS) → `src/lib/tools.ts` → `api/voice/tools` → `banka` / `kurye`.
3. **2:30 – Banka ekranı (1 dk).** Sıradaki arama ve nedeni, Kadıköy'de 1 yer eksik, Mehmet "Demo kurulumu" etiketiyle.
4. **3:30 – Can Yıldız, sesli (2 dk).** "Sesli denemeyi başlat" ile konuş: doğrulama, perşembe, açık "evet", rezervasyon. Ayşe'nin önceki sesli kaydını da göster. Kurye ekranında göster. Ses açılmazsa "Araç düzeneği"ne geç ve bunun ses olmadığını söyle.
5. **5:30 – Zeynep (1 dk).** Yer yok → izin kaydı → kurye 1 yer ekler → kuyrukta "yeni yer açıldı, izni var". Yer açılması tek başına rezervasyon yapmaz.
6. **6:30 – Teslim (45 sn).** `npm run demo:persembe`, Mehmet, kimlik onayı, banka sonucu görür.
7. **7:15 – Ses yolu (1 dk).** Yerel Studio worktree'si, araç köprüsü, onay kapısı. Canlı AWS Studio'daki eksikler ve en küçük değişiklik.
8. **8:15 – Ölçüm (45 sn).** 52/52 test (gerçek Postgres, sahte yanıtlı Studio), başsız tarayıcıyla iki ekran, bir gerçek mikrofon rezervasyonu. Yarışta tek kazanan. Bulunan kusurlar: `docs/SES-KANITI.md`. Videoda `npm test` çalıştırma, demo verisini siler.
9. **9:00 – Gerçek bankada (1 dk).** Doğrulamayı bankanın uygulamasına devretmek, sağlayıcı saklama ayarları, arama izinleri ve saatleri, gerçek kimlik/rol sistemi, izleme, sesli regresyon testleri.

Yön değişiklikleri: ~22:21 (bağımsız ajan → Studio çalışma zamanı), 22:38 (canlı Studio API'si), 22:51 (izole yerel Studio), ~23:33 (telefon 486 aldı, web görüşmesiyle teslim). Nedenleri `docs/KARARLAR.md`.

**Teslim hatırlatması:** tam ekran kaydı, ayrı anlatım videosu, kaynak kod ve AI sohbet kayıtları tek Drive klasörüne **ayrı ayrı açılabilir dosyalar** olarak (ZIP yok). Erişimi göndermeden önce kontrol edin.
