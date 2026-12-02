# Sürüm kaydı

Vaka klasörü kayıt sırasında **git deposu değildi**; bu yüzden vaka commit'i yok. Sürüm dosya özetleriyle tanımlanır.

| Parça | Tanım |
|---|---|
| **Kayıttaki kod** | 58 dosya, son değişiklik 2 Aralık 2026 23:40 (geliştirme bitişi 23:51). Dosya listesi ve SHA-256: [kayit-ani.sha256](kayit-ani.sha256). Listenin kendi SHA-256'sı: `659b1a2db0674fef5fbedaa0c4faee77fbb4a031cf4f9a366e5a811aeb8cffec` |
| **Ses çalışma zamanı** | Volina Studio (özel depo) `678c93c` + [studio.patch](../voice/studio-worker/studio.patch) + [case_tools.py](../voice/studio-worker/case_tools.py). İkisi, çalışan yerel Studio'daki commit edilmemiş değişikliklerle bayt bayt aynı. LiveKit Agents 1.8.11, LiveKit sunucusu v1.13.11 |
| **Kayıttaki asistan ayarı** | Taslak sürüm 3, ayar özeti `0d947d696e89…`. Talimat `voice/asistan.tr.md` ile birebir aynı. Deepgram `nova-3`, OpenAI `gpt-4.1-mini` (0.2), ElevenLabs `eleven_flash_v2_5` |

## 3 Aralık 2026'da eklenenler (kayıttan sonra)

- **Belgeler:** `README.md`, `docs/SURUM.md`, `docs/SES-KURULUM.md`, `docs/FREYA.md`, `docs/kayit-ani.sha256`; `docs/KAPSAM.md`, `docs/KARARLAR.md`, `docs/SES-KANITI.md` içinde 3 Aralık tarihli notlar
- **İsteğe bağlı ek:** `ek/2026-12-03-freya/`
- **`.gitignore`:** Supabase CLI'nin geçici klasörleri

`src/`, `supabase/`, `scripts/`, `tests/`, `voice/` ve `package*.json` değişmedi. Denetlemek için depo kökünde `shasum -a 256 -c docs/kayit-ani.sha256`: yalnızca yukarıda adı geçen eski dosyalar farklı çıkmalıdır (`README.md`, `.gitignore`, üç belge).
