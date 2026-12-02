# Sesli deneme kanıtı (2 Aralık 2026)

## Gerçek mikrofon: 23:12:13–23:13:25, operatör konuştu

Studio çağrısı `dd9b3d49-2efe-4421-8880-6142dced3479`: `completed`, `assistant_ended`; STT 65,15 sn, TTS 667 karakter, 10 LLM isteği.

| Saat | Araç | Sonuç |
|---|---|---|
| 23:12:35 | `verify_identity` | matched |
| 23:12:36 | `get_delivery_options` | ok |
| 23:12:55 | `prepare_delivery` | proposed |
| 23:13:08 | `confirm_delivery` | **booked** |
| sonra | `end_call` | görüşme asistan tarafından bitirildi |

- **Yazılan:** `reservations`: V-01, S-KAD-CUM (4 Aralık 14:00–18:00), `active`, kaynak `studio`. Vaka `reserved`, teklif `confirmed`. Banka oturumu kapandı.
- **Kurye ekranı:** Kurye 1, "Ayşe Kaya, Rezerve, Kadıköy, kayıtlı ev adresi", 4 Ara Cum 14:00–18:00. Ayrı bir tarayıcı oturumuyla okundu.
- **Ne duyuldu:** Operatör asistanı duyduğunu ve rezervasyonun tamamlandığını bildirdi. Sözlerin tam metni **saklanmadı**, bu yüzden burada alıntılanamıyor. Studio'da 5 asistan ve 6 müşteri sözü kaydı var, hepsinin metni `[vaka görüşmesi: metin saklanmaz]`.
- **Gizlilik denetimi:** Studio olay kayıtlarında doğum tarihi araması 0 sonuç verdi. Sağlayıcıların (Deepgram, OpenAI, ElevenLabs) saklama ayarları incelenmedi.

## Sentetik ses (macOS Yelda): gerçek mikrofon değildir

- **23:08–23:09, rezervasyon.** Asistan: "…4 Aralık Cuma, öğleden sonra iki ile altı arasında, kayıtlı ev adresinizde… Planlayayım mı?" Müşteri: "Evet, onaylıyorum." → `confirm_delivery` booked.
- **23:00–23:02, araya giren soru.** "Eşim alabilir mi?" → "Eşimi alabilir miyim?" olarak duyuldu; asistan kart sahibi kuralını anlattı. Sonraki onay eski teklifle geldi ve `not_affirmed` ile reddedildi, rezervasyon oluşmadı. Akış bu provada `declined_delivery` ile yanlış kapandı; talimat düzeltildi. **Düzeltmeden sonra bu senaryo sesle yeniden denenmedi.**
- **Başarısız denemeler:** üç deneme asistan katılmadığı ya da panel kapandığı için sonuçsuz kaldı (`docs/KARARLAR.md`).

## Denenmeyenler

Gerçek mikrofonla düzeltme ("perşembe, pardon cuma"), "eşim alabilir mi?", söz kesme, yanlış doğum tarihi, dolu ilçe. Vaka asistanı telefon ağında denenmedi. Genel test asistanıyla iki Netgsm denemesi bağlanmadan SIP 486 aldı (23:30, 23:32).

## 3 Aralık notu: sonraki görüşmeler

Yerel Studio ve vaka veritabanından salt okunur alındı. Yukarıdaki 23:12 rezervasyonu, sonraki çekimler için yapılan `demo:reset` ile vaka veritabanından silindi; ayrıntıları bu belgedeki kayıttır.

| Başlangıç | Studio çağrısı | Sonuç |
|---|---|---|
| 2 Aralık 23:54:38 | `73243a99-e978-4be3-bb5a-52ed288077f9` | `completed`, 71 sn. Vaka verisi sonradan sıfırlandığı için rezervasyon sonucu veritabanından doğrulanamıyor |
| 3 Aralık 00:08:23 | `a70b08c9-38d1-45c9-af00-5bc40fcf4753` | `completed`, 81 sn. `matched` → `ok` → `proposed` → **`booked`** (00:09:30). V-01, S-KAD-CUM, kaynak `studio` |

İkisi de geliştirme süresi bittikten sonra, anlatım çekimi sırasında, 23:40'taki kodla yapıldı. Asistan ayarı 23:12 görüşmesiyle aynı (`0d947d696e89…`).
