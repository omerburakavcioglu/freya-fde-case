# Canlı Volina Studio ile bağlantı: doğrulananlar, eksikler, en küçük değişiklik

Kaynak: `volina-studio`, canlı olduğu `docs/PROGRESS.md`'de yazan `444d7d1` commit'i. Canlı sunucuya yalnızca anahtarsız istek atıldı. **Geçerli anahtarla canlı istek, canlı görüşme ya da deploy yapılmadı.**

## Doğrulanan

| Konu | Bulgu | Kanıt |
|---|---|---|
| Kimlik doğrulama | `Authorization: Bearer vsk_<8>_<43>`; gerekirse `X-Volina-Tenant` | `lib/integration/auth.ts`; canlıda `GET /api/integration/v1/assistants` anahtarsız → 401 `credential_invalid` |
| Asistan kimliği | `assistantId` (UUID) **ve** `versionId` (UUID, yayınlanmış sürüm). Ad ya da slug kabul edilmez | `api/integration/v1/calls/route.ts` girdi şeması |
| Kimliklerin kaynağı | `GET /api/integration/v1/assistants` (`assistants:read`) → `assistantId`, `currentVersionId` | `api/integration/v1/assistants/route.ts` |
| Anahtarla görüşme | `POST /api/integration/v1/calls` (`calls:write`, `Idempotency-Key`): **yalnızca telefonla**, `phoneNumberId` + kayıtlı test hedefi `destinationId` ister | aynı dosya |
| Yayındaki worker kodu | `444d7d1` ile yerel `main` arasında `services/agent` farkı yok | `git diff` |

## Eksik (kaynakta ve canlıda)

1. **API anahtarıyla tarayıcı görüşmesi yok.** Tarayıcı testi yalnızca üye oturum çereziyle açılıyor (`api/studio/test-sessions/route.ts`). `api_browser` kaynağı veritabanında ve worker'da tanımlı, onu üreten uç yok. Canlıda `/api/v1/calls` ve `/api/v1/sessions` → 404.
2. **Görüşme içinde özel araç yok.** Worker yalnızca `check_availability` ve `book_appointment` kaydediyor (`services/agent/.../call.py:574`), Studio başka adı 400 ile reddediyor (`tools/[tool]/route.ts:25`). Bu iki araç Volina Dashboard takvimine gider, vaka servisine yönlenmez.
3. **Müşteri turu araç isteğine eklenmiyor.** Onay kapısı bunu çalışma zamanından ister; modelin beyanı yetmez.
4. **Konuşma metni saklanıyor.** `call.py` her sözü `call_events` tablosuna yazar. Söylenen doğum tarihi de oraya düşer.

## Gereken en küçük değişiklik (yapılmadı, deploy edilmedi)

**A. `POST /api/integration/v1/browser-sessions`** (`calls:write`, `Idempotency-Key`)
- Girdi: `{ assistantId, versionId, variables }`. Çıktı: `201 { callId, url, token }`.
- Bir migration: `integration_create_browser_call`, `integration_create_outbound_call` ile aynı kabul ve sürüm denetimi, `source = 'api_browser'`, telefon alanları yok.
- Oda ve jeton için mevcut `createCallRoom` ve `browserToken` yeter (tek oda, 120 sn).

**B. Worker'a araç modülü.** Dosya hazır: `voice/studio-worker/case_tools.py`. `call.py`'de yaklaşık 8 satır: araçları ekle, vaka görüşmesinde konuşma metnini ve araç argümanlarını `[vaka görüşmesi: metin saklanmaz]` ile değiştir.
- Yalnızca `case_session` değişkeni gelirse ve `CASE_BACKEND_URL` ile `CASE_BRIDGE_SECRET` tanımlıysa açılır.
- Müşteri turlarını `session.history`'den ekler. SDK 1.8.11 kaynağında kullanıcı sözü araçlardan önce geçmişe yazılıyor (`agent_activity.py:3770` < `:3878`).
- İzole worktree'de uygulandı; worker'ın kendi testleri 42/42 geçti. Yerel Studio'da gerçek mikrofonla bir rezervasyon tamamlandı (`docs/SES-KANITI.md`). **Canlı (AWS) Studio'da denenmedi.** Çok müşterili ürün için adres ve sır ortam değişkeni yerine asistan ayarında tutulmalı.

**C. Ağ.** AWS'deki worker bu uygulamaya HTTPS ile ulaşmalı. Dışarıya yalnızca `/api/voice/tools/*` açılmalı, `/banka` ve `/kurye` açılmamalı.

**D. Asistan.** `voice/asistan.tr.md` Studio'ya yapıştırılıp yayınlanır. Değişkenler: `customer_name`, `today`, `case_session`. İlk söz: `Merhaba, Demo Bank'ın sesli asistanıyım. {{customer_name}} ile mi görüşüyorum?`

## Bu uygulamada hazır olan

- `src/lib/studio.ts`: anahtar yalnızca sunucuda; asistanı ve yayınlı sürümü canlı uçtan denetler, oturumu A ucundan ister. Uç yokken 404'ü Türkçe hata olarak gösterir, sahte sese düşmez.
- `src/app/api/voice/tools/[tool]/route.ts`: Studio'nun çağıracağı uç. Vaka, `X-Studio-Call-Id` ile sunucuda çözülür.
- Tarayıcı yalnızca `callId`, `url`, `token` alır (`src/app/banka/panel.tsx`).

## Saklama notu

Studio: konuşma metni ve araç argümanları `call_events`'te (B olmadan). `record=False`, SDK ses kaydı yapmıyor. Deepgram, OpenAI ve ElevenLabs hesaplarının saklama ayarları **incelenmedi**; açılıştan önce denetlenmeli.
