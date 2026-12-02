# Kendi Freya asistanınızı bağlayın

**Durum (3 Aralık 2026): Freya'da denenmedi.** Ayrılmış bir Freya test hesabı yoktu. Bu kılavuz, Freya'nın herkese açık belgeleri ile bu reponun kodundan çıkarıldı.

**Bugün ne yapılabilir?** Panel özel başlık ve JSON gövdesi tanımlamaya izin veriyorsa doğrulama, aralık sorgusu, teklif ve görüşme sonucu çağrılabilir. **Rezervasyon onayı tamamlanamaz:** güvenilir müşteri sözü gelmediği için `awaiting_customer` döner. Freya API anahtarı ve asistan kimliği girmek tek başına sesli rezervasyon sağlamaz; bu uygulamada bu alanlar da yoktur.

## Neden onay tamamlanamıyor

Onay modelin beyanına dayanmaz. Sunucu, tekliften **sonra** gelen kesinleşmiş müşteri sözünü çalışma zamanından ister. Freya belgelerinde şunlar var ve yok:

| Gereken | Freya belgelerinde |
|---|---|
| Asistan fonksiyonu | Var: `name`, `handler`, `description`, `parameters` ([API şeması](https://docs.freyavoice.ai/api-reference/openapi.json)), panelde Endpoint alanı ([kılavuz](https://docs.freyavoice.ai/getting-started/creating-agent.md)) |
| Görüşme sırasında HTTP isteği ve kimlik doğrulama | Genel olarak söyleniyor ([entegrasyonlar](https://www.freyavoice.ai/integrations)) |
| İsteğin tam gövdesi, özel başlıklar, `handler` biçimi | **Tanımlı değil** |
| İstekte platformun eklediği görüşme kimliği | **Tanımlı değil** |
| İstekte kesinleşmiş müşteri sözleri | **Tanımlı değil** |
| Teklifin müşteriye okunduğunun kanıtı | Tarayıcı SDK olaylarında var, araç isteğinde tanımlı değil |

Tarayıcı SDK'sı `userTranscript` (`final: true`) ve `botStoppedSpeaking` olaylarını veriyor ([başvuru](https://docs.freyavoice.ai/guides/embed/reference.md)). Bunlar ileride bir uyarlayıcının güvenilir kaynağı olabilir. Banka ekranında Freya'ya bağlanan kod ya da token yolu **yoktur**; görüşme Freya panelinden başlatılır.

## Kurulum

[Hızlı başlangıç](../README.md#hızlı-başlangıç) tamamlanmış ve uygulama çalışıyor olmalı.

### 1. Asistan

Kendi çalışma alanınızda <https://app.freyavoice.ai> → **Agents → Create Agent**:

- **Dil:** Türkçe. Türkçe destekleyen bir ses seçin.
- **System Prompt:** [voice/asistan.tr.md](../voice/asistan.tr.md) dosyasının tamamı. Kayıttaki talimat budur; eski notlarla çelişirse bu dosya geçerlidir.
- **First Message** (asistan önce konuşur): `Merhaba, Demo Bank'ın sesli asistanıyım. {{customer_name}} ile mi görüşüyorum?`
- **Sıcaklık:** 0.2. Kayıtta Volina'da kullanılan değerdir.

`{{customer_name}}` biçimi Freya belgelerinde geçer ([kampanyalar](https://docs.freyavoice.ai/guides/features/campaigns.md)). İlk mesajda ve panel testinde de doldurulduğu doğrulanmadı. Panel değer sormuyorsa `{{customer_name}}` yerine `Can Yıldız`, `{{today}}` yerine `2 Aralık Çarşamba 10:00` yazın.

Hitap her zaman ad soyaddır, "Hanım/Bey" eklenmez. Kayıttaki ayarda isimsiz bir yedek hitap yoktur: `customer_name` varsayılanı `Ayşe Kaya`dır ve uygulama her görüşmede vakanın adını gönderir. Freya'da varsayılana güvenmeyin, adı vakaya göre yazın.

### 2. Geçit ve HTTPS

Barındırılan asistan sizin `localhost`'unuza ulaşamaz. Geçit yalnızca altı araç yolunu `POST` ile iletir; banka, kurye, giriş ve diğer yollar 404 alır. Veritabanı tünele hiç bağlanmaz.

```bash
node ek/2026-12-03-freya/arac-gecidi.mjs             # birinci terminal, 127.0.0.1:3310
cloudflared tunnel --url http://127.0.0.1:3310       # ikinci terminal, geçici https adresi verir
curl -s -o /dev/null -w '%{http_code}\n' https://<adres>/banka    # 404 olmalı
```

**Tüneli 3300'e değil, 3310'a açın.** Kapatmak için iki terminalde de Ctrl+C. Geçit ve yol kısıtı yerelde denendi; tünel hesapları ve makineyi dışarı açmamak için çalıştırılmadı.

### 3. Vaka oturumu

```bash
node --env-file=.env.local ek/2026-12-03-freya/oturum.mjs V-04    # Can Yıldız
# X-Studio-Call-Id: 3f0c…   (20 dakika geçerli)
```

### 4. Fonksiyonlar

[fonksiyonlar.json](../ek/2026-12-03-freya/fonksiyonlar.json) ad, açıklama ve parametreleri içerir; panele girin. `handler` yer tutucudur, doğru biçimini panelden ya da Freya desteğinden alın. Görüşmeyi bitirmek için Freya'nın kendi `end_call` fonksiyonunu ekleyin.

Her fonksiyona sabit olarak, **model parametresi yapmadan**:

- Adres: `https://<adres>/api/voice/tools/<fonksiyon adı>`
- `Authorization: Bearer <kendi .env.local dosyanızdaki CASE_BRIDGE_SECRET>` (panelde gizli alan varsa orada)
- `X-Studio-Call-Id: <3. adımdaki kimlik>`
- Gövde: `{"args": { …model parametreleri… }, "turns": {"count": 0, "recent": []}}`

Panel bunlardan birini desteklemiyorsa durun: istekler 400 ya da 401 alır ve küçük bir uyarlayıcı gerekir. **`turns` alanını modele doldurtmayın.** Bu, onay denetimini modelin beyanına indirger.

### 5. Tek sentetik deneme

Freya panelindeki test görüşmesini mikrofonla başlatın, müşteri Can Yıldız gibi konuşun: "Evet, benim" → "Dokuz Ocak bin dokuz yüz seksen bir" → perşembe. `/banka`'da vakanın olay özetinde doğrulama, aralık ve teklif satırlarını görürsünüz. `confirm_delivery` `awaiting_customer` döner, rezervasyon oluşmaz ve kurye ekranı boş kalır; **bugün beklenen sonuç budur**. Rezervasyonun iki ekranda görünmesini araç düzeneğiyle ([README](../README.md#3-dakikalık-deneme)) deneyin.

Telefon hattı ya da SIP gerekmez. Tarayıcı sesi ile telefon (PSTN) ayrı yollardır; hiçbir demo numarasını aramayın. Vaka verisindeki doğum tarihleri sentetiktir, ama Freya kendi görüşme metnini saklayabilir: gerçek kişi bilgisi söylemeyin.

## İstek sözleşmesi

Hepsi `POST /api/voice/tools/<işlem>`, `Content-Type: application/json`.

| Katman | Alan | Kim verir |
|---|---|---|
| Servis yetkisi | `Authorization: Bearer CASE_BRIDGE_SECRET` | Çalışma zamanı |
| Oturum | `X-Studio-Call-Id` (UUID); sunucu bunu etkin vaka oturumuna çevirir | Çalışma zamanı |
| Müşteri sözleri | `turns.count` (toplam söz), `turns.recent[]` (`n`, `text`) | Çalışma zamanı, **asla model** |
| Model argümanları | `args` | Model |

Vaka ya da müşteri kimliği hiçbir işlemde argüman değildir.

| İşlem | `args` | Başarılı yanıt | Beklenen ret |
|---|---|---|---|
| `verify_identity` | `spoken_date` | `{"status":"matched"}` | `retry`; ikinci yanlışta `stop` ve vaka kilitlenir |
| `get_delivery_options` | yok | `{"status":"ok","options":[{"slot_id":"S-ATA-PER","when":"3 Aralık Perşembe, öğleden sonra iki ile altı arasında"}], …}` | `not_verified`, `no_capacity`, `already_reserved` |
| `prepare_delivery` | `slot_id` | `{"status":"proposed","proposal_id":"…","read_back":"…"}` | `slot_unavailable`, `not_verified` |
| `confirm_delivery` | `proposal_id` | `{"status":"booked","when":"…"}` | `awaiting_customer`, `not_affirmed`, `proposal_invalid`, `slot_unavailable` |
| `record_outcome` | `reason`; gerekirse `callback_at`, `permission` | `{"status":"recorded","reason":"…"}` | `invalid_callback_time`, `permission_required`, `capacity_available`, `not_verified` |

Yardımcı işlem: `booking_status` (argümansız), onay yanıtı gelmezse sonucu sorar. Ortak hatalar: 401 `unauthorized`, 400 `invalid_call` ya da `invalid_input` (`turns` yok), 403 `session_mismatch` (bilinmeyen ya da kapanmış oturum), 409 `session_inactive` (süresi dolmuş), 500 `tool_failed` (örneğin listede olmayan `reason`).

### Doldurulmuş örnek

1. Banka tarafı vaka V-04 için oturum açar ve UUID'ye bağlar (`start_session`, `bind_session`). Volina yolunda UUID Studio'nun çağrı kimliğidir ve Studio worker'ı başlığa kendisi koyar; burada `oturum.mjs` üretir.
2. Teklif anında 2 müşteri sözü vardır; sunucu `prepared_turn = 2` yazar.
3. Müşteri cevaplar, çalışma zamanı üçüncü sözü ekler:

```json
POST /api/voice/tools/confirm_delivery
{"args": {"proposal_id": "<teklif>"},
 "turns": {"count": 3, "recent": [{"n": 1, "text": "Benim"}, {"n": 2, "text": "Perşembe olsun"}, {"n": 3, "text": "Evet, onaylıyorum"}]}}
```

Sunucu yalnızca `n > 2` olan sözleri sınıflandırır, teklifin bu oturuma ait olduğunu ve yerin hâlâ boş olduğunu denetler, sonra yazar.

### Denetimlerin sınırları

- **Kimlik:** `spoken_date` modelin ilettiği metindir; sunucu onu `turns` ile karşılaştırmaz. Doğru tarih modele hiç verilmez, eşleşmeyi veritabanı yapar ve deneme sayısı sınırlıdır. Model "eşleşti" diyemez.
- **Teklifin okunması:** sunucu sesin çalındığını **kanıtlamaz**; yalnızca tekliften sonra yeni bir müşteri sözü geldiğini denetler.
- **Onay sınıflandırması** bazı belirsiz sözleri kabul ediyor: [bilinen kusurlar](KAPSAM.md#bilinen-kusurlar).

## Sözleşmeyi yerelde denemek

Uygulama ve geçit çalışırken, başlangıç verisinde:

```bash
node --env-file=.env.local ek/2026-12-03-freya/sozlesme-testi.mjs
```

Geçit kısıtını, yetki retlerini, boş söz zarfıyla onayın yapılamadığını ve betiğin **taklit ettiği** söz zarfıyla V-06 rezervasyonunu dener; V-08'e geri arama yazar. Freya ve ses içermez. Temizlemek için `npm run demo:reset` (bütün demo verisini siler).

## Tamamlamak için kalanlar

1. Freya'dan: fonksiyon isteğinin gövdesi ve `handler` biçimi, özel başlık desteği, platformun eklediği görüşme kimliği, araç isteğinde ya da görüşme sürerken okunabilen kesinleşmiş müşteri sözleri.
2. Bu bilgiyle Freya isteğini yukarıdaki zarfa çeviren küçük bir uyarlayıcı. Rezervasyon kodu değişmez.
3. Ayrılmış bir test çalışma alanında gerçek mikrofon denemesi.
