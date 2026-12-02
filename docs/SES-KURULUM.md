# Kayıttaki ses yolunu kurmak (Volina)

**Bu repo tek başına konuşmaz.** Kayıtta kullanılan yol: tarayıcı mikrofonu → yerel LiveKit → izole yerel Volina Studio worker'ı → bu uygulamanın araç ucu → yerel vaka veritabanı. Uygulamalar ve veritabanı yereldi; konuşma tanıma, dil modeli ve ses sentezine internet üzerinden erişildi.

| Parça | Nerede | Erişim |
|---|---|---|
| Bu uygulama ve veritabanı | Bu repo | Var |
| Vaka köprüsü (`case_tools.py`, `studio.patch`) | `voice/studio-worker/` | Var |
| Volina Studio web, worker, LiveKit ayarı (`678c93c`) | Özel Volina deposu | **Ayrı erişim gerekir.** Görevi: oda açmak, STT → LLM → TTS zincirini yürütmek, araçları çağırmak |
| Deepgram, OpenAI, ElevenLabs anahtarları | Sizin hesaplarınız | Kendi anahtarlarınız; ücret size aittir |

Barındırılan Studio (`studio.volina.ai`) bu yolun yerine geçmez: API anahtarıyla tarayıcı görüşmesi ve görüşme içi vaka araçları yok ([STUDIO-BOSLUK.md](STUDIO-BOSLUK.md)). Videoda görünen "Freya Outbound" asistanı oradadır; vaka rezervasyonunu yapan o değildir. Worker yerine aynı zarfı gönderen başka bir çalışma zamanı da yazılabilir (sözleşme: [FREYA.md](FREYA.md#istek-sözleşmesi)); hazır bir eşdeğer yoktur.

## Adımlar

Ek gerekenler: pnpm, uv, Python 3.12 ve Studio deposuna erişim. Önce [hızlı başlangıç](../README.md#hızlı-başlangıç) tamamlanmış olmalı.

```bash
# 1. Studio deposunun AYRI bir kopyasında, 678c93c üzerinde
git apply <bu-repo>/voice/studio-worker/studio.patch        # yerel portları 585xx yapar
cp <bu-repo>/voice/studio-worker/case_tools.py services/agent/src/volina_agent/
supabase start -x studio,realtime,edge-runtime,logflare,vector,imgproxy,postgres-meta,supavisor
./scripts/dev-env.sh
(cd apps/studio && pnpm install)
(cd services/agent && uv sync)

# 2. Bu repoda, birinci terminal: LiveKit, Studio web (3200), worker
scripts/studio-local.sh <studio-kopyası> <model-anahtar-dosyası>

# 3. Bu repoda, ikinci terminal: asistanı kurar, LOCAL_STUDIO_* yazar
STUDIO_VOICE_ID=<ElevenLabs ses kimliği> node scripts/studio-provision.mjs <studio-kopyası>

# 4. Uygulamayı üretim derlemesiyle yeniden başlatın (3300'deki `npm run dev` kapalı olmalı)
npm run build && npm run start
```

`<model-anahtar-dosyası>` sizin oluşturduğunuz, depo dışında duran bir dosyadır: `DEEPGRAM_API_KEY=`, `ELEVEN_API_KEY=`, `OPENAI_API_KEY=`. Geliştirme modu görüşme sırasında sayfayı yenileyebilir, bu yüzden 4. adımda derleme kullanılır.

Sonra `/banka` → vaka → **Sesli denemeyi başlat** → mikrofona izin → müşteri gibi konuşun.

## Sırlar ve gizlilik

- Model anahtarları yalnızca Studio süreçlerinin ortamındadır; bu uygulamaya, tarayıcıya ya da dosyaya yazılmaz. Teslimde hiçbir anahtar yoktur ve kimsenin makinesinden anahtar kopyalanmaz.
- Vaka görüşmesinde Studio, konuşma metni ile araç girdi ve çıktısı yerine `[vaka görüşmesi: metin saklanmaz]` yazar. Ekrandaki canlı metinde sayı içeren müşteri sözü maskelenir. Sağlayıcıların kendi saklama ayarları incelenmedi.
- `VOLINA_AGENT_IGNORE_LOAD=1` yalnızca yereldir.

## Doğrulama durumu (3 Aralık)

- Yama, `678c93c` dışa aktarımına `git apply --check` ile temiz uygulandı.
- Yukarıdaki kurulum **temiz bir makinede baştan sona denenmedi**; özel Studio kaynağı ve model anahtarları temiz kopyaya taşınmadı. Adımlar kayıttaki betiklerden ve Studio README'sinden çıkarıldı.
- Kayıttaki görüşmelerin kanıtı: [SES-KANITI.md](SES-KANITI.md)
