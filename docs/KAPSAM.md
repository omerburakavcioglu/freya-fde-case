# Brif karşılığı

Kanıt türleri: **T** otomatik test (gerçek Postgres), **E** başsız tarayıcıyla ekran denemesi (araç düzeneği, ses değil), **M** gerçek mikrofon.

## PDF

| İstenen | Karşılığı | Kanıt |
|---|---|---|
| Müşteriyle konuşan sesli asistan | Tarayıcı görüşmesi, yerel Studio | M (2 rezervasyon, `SES-KANITI.md`) |
| Bu hafta yeni teslim zamanı | Yalnızca ilçenin gelecekteki, boş aralıkları | T, E, M |
| 8 müşteri, 5 aralık, 7 yer | `supabase/seed.sql` | T, E |
| Kart yalnızca sahibine, kimlikle | Asistan söyler; kurye kimlik onayı vermeden kaydedemez | T, E |
| Tabloları tutan servis, asistan konuşurken çağırır | `api/voice/tools/[tool]` → Postgres işlemleri | T, M |
| Eksik kuralı kendin koy | `docs/KARARLAR.md` | |
| Kadıköy'de 3 müşteri, 2 yer | Takip kuyruğu, izin, kurye yer açınca yeniden arama | T, E |
| Yön değişikliği zamanları | `docs/KARARLAR.md` | |
| Ekran gerekmiyor | Operatör isteğiyle banka ve kurye ekranı eklendi | E |

## Ek istekler

| İstenen | Kanıt |
|---|---|
| Son yer için yarışta tek kazanan; yinelenen onay tek rezervasyon | T |
| Doğrulanmadan seçenek ve rezervasyon yok; iki yanlışta kilit | T |
| Peş peşe araç çağrısıyla onay olmaz | T, E |
| Kurye banka ekranına giremez | E |
| Kurye sonucu bankada görünür | T, E |
| Yeni ilçe ve aralık yalnızca veriyle çalışır | T |
| Düzeltme ("perşembe, pardon cuma") | T; sesle denenmedi |
| "Eşim alabilir mi?" | T (onay sayılmaz); sentetik sesle kusur çıktı, talimat düzeltildi, sesle yeniden denenmedi |

## Canlı bankaya hazır değil

Sunucu tarafı kuralları test edildi, ama uygulama yereldir. Açmadan önce gerekenler:

- Gerçek kimlik sağlayıcı ve roller, giriş hız sınırı, HTTPS (`COOKIE_SECURE=1`).
- Doğum tarihi yerine bankanın uygulamasında doğrulama.
- Sağlayıcı (Deepgram, OpenAI, ElevenLabs) saklama ayarları ve KVKK incelemesi.
- Çalışan bir telefon hattı, arama izni ve arama saatleri; worker'ın gerçek yük sınırı (`VOLINA_AGENT_IGNORE_LOAD` kapalı).
- Düzenli sesli testler, izleme, yedekleme, otomatik arama zamanlayıcısı.
- `DEMO_HARNESS` kapalı, demo saati yerine gerçek saat.

## Bilinen kusurlar

3 Aralık'ta eklendi. Geliştirme süresi bittiği için **kod değiştirilmedi**.

1. **Onay sınıflandırması açık "evet" olmayan bazı sözleri kabul ediyor.** 3 Aralık'ta yeniden üretildi: "Tamam, bir düşüneyim", "Tamam, sonra arayın", "Uygun olmuyor" ve "Evet komşuma bırakın" `affirmative` dönüyor (`src/lib/speech.ts`, `classifyReply`). Model bu sözden sonra `confirm_delivery` çağırırsa sunucu durdurmaz. Çözüm: yasaklı kelime aramak yerine yalnızca bilinen onay kalıplarını kabul etmek. Gerçek kullanımdan önce şarttır.

Aşağıdakiler 2 Aralık 23:36–23:44 denetiminde bulundu, 3 Aralık'ta yeniden denenmedi:

2. `start_session` arama iznini ve geri arama saatini denetlemiyor; kuralı yalnızca ekrandaki düğme uyguluyor.
3. Rezervasyondan sonra vazgeçen müşteri kuyrukta "Teslimat planlandı" kalıyor.
4. `confirm_delivery` ile "Cevap vermedi" ters sırayla kilit alıyor; yoğun eşzamanlı denemede Postgres kilitlenmesi görüldü.
5. Aynı vakada ikinci oturum, süren görüşmeyi sessizce kapatıyor.
6. İzinli takip müşterisi cevap vermezse 3 saatlik bekleme uygulanmıyor.
7. "Aralıklar uymadı" diyen izinli müşteri yeni yer açılınca kuyruğa dönmüyor.
8. Studio yavaşsa banka ekranı da yavaşlıyor.
9. `demo:kadikoy` dolu aralıkta ya da teslimden sonra çalıştırılırsa veriyi tutarsızlaştırıyor.
