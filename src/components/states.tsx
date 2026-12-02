/** Banka ve kuryenin ortak kimliği, bekleme ve hata görünümü. */
export const Brand = () => <div className="brand"><span className="wordmark" role="img" aria-label="Freya" /><strong>Kart Teslimat Operasyonları</strong><span className="tag">Freya vaka demosu</span></div>;

export const Loading = () => (
  <>
    <header className="topbar"><Brand /></header>
    <main className="wait"><p role="status">Veriler yükleniyor<span className="spin" aria-hidden /></p></main>
  </>
);

export const Failed = ({ retry }: { retry: () => void }) => (
  <>
    <header className="topbar"><Brand /></header>
    <main className="gate stack">
      <h1>Sayfa yüklenemedi</h1>
      <p role="alert" className="note bad">Veritabanına ulaşılamadı ya da beklenmeyen bir hata oluştu. Son işleminiz kaydedilmemiş olabilir; sayfa açılınca durumunu kontrol edin.</p>
      <button className="primary" onClick={() => retry()}>Yeniden dene</button>
    </main>
  </>
);
