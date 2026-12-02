import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TopBar } from "@/components/chrome";
import { Loading } from "@/components/states";
import { requireBank } from "@/lib/auth";
import { bankOverview, type CaseEvent } from "@/lib/data";
import { eventLabel, LANE, RES_STATUS, SOURCE, statusLabel, statusTone } from "@/lib/labels";
import { dateTime, shortWindow } from "@/lib/speech";
import { studioStatus } from "@/lib/studio";
import { CaseActions, Harness, VoiceTest } from "./panel";
import { CaseHeading, CaseLink } from "./queue";

const stamp = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const dayOnly = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", weekday: "long" }).format(new Date(iso));
/** Yeşil yalnızca tamamlanan teslimat, kehribar yalnızca kapasite, kırmızı başarısız işlem. */
const tone = (e: CaseEvent) => (e.name === "courier_delivered" ? "ok" : e.status === "no_capacity" ? "warn" : statusTone(e.status) === "bad" ? "bad" : "");
const resTone = (status: string) => (status === "delivered" ? "ok" : status === "out_for_delivery" ? "strong" : "");

type Props = { searchParams: Promise<{ vaka?: string }> };

/** Rol denetimi bekleme sınırının dışındadır: yetkisiz istek hiçbir içerik akmadan 307 alır. */
export default async function Page(props: Props) {
  await requireBank();
  return <Suspense fallback={<Loading />}><Bank {...props} /></Suspense>;
}

async function Bank({ searchParams }: Props) {
  const [{ vaka }, data, studio] = await Promise.all([searchParams, bankOverview(), studioStatus()]);
  const next = data.queue.find((c) => c.lane === "ara");
  const selected = data.queue.find((c) => c.id === vaka) ?? next ?? data.queue[0];
  // Seçim adrese yazılır: 4 saniyelik yenilemede kuyruk değişince operatörün önündeki vaka değişmesin.
  if (selected && selected.id !== vaka) redirect(`/banka?vaka=${selected.id}`);
  const caseEvents = data.events.filter((e) => e.case_id === selected?.id);
  const courier = caseEvents.find((e) => e.actor === "courier");
  const short = data.districts.filter((d) => d.short);

  return (
    <>
      <TopBar who="Banka" />
      <main className="bank">
        <div className="row between">
          <h1>Teslim edilemeyen kartlar</h1>
          <p><span className="muted">Senaryo tarihi</span> {dateTime(data.policy.demo_now)}</p>
        </div>
        <dl className="figures">
          <div><dt>Açık vaka</dt><dd>{data.totals.unresolved}</dd></div>
          <div><dt>Kalan teslimat yeri</dt><dd>{data.totals.remaining}</dd></div>
          <div><dt>Kapasite açığı</dt><dd>{data.totals.short}</dd>{short.length > 0 && <dd className="tag warn">{short.map((d) => `${d.district} ${d.short} yer`).join(", ")}</dd>}</div>
        </dl>

        <div className="work">
          <div className="stack">
            <section className="card" aria-labelledby="kuyruk">
              <header>
                <h2 id="kuyruk">Arama kuyruğu</h2>
                {next ? <p className="small"><span className="muted">Sıradaki arama:</span> <CaseLink id={next.id} name={next.name} /></p> : <p className="small muted">Şu an aranacak vaka yok</p>}
              </header>
              {data.queue.length ? (
                <table className="queue">
                  <thead><tr><th>Müşteri</th><th className="wide">İlçe</th><th>Durum</th><th className="wide">Neden bu sırada</th><th className="wide">Teslimat</th></tr></thead>
                  <tbody>
                    {data.queue.map((c) => (
                      <tr key={c.id} className={c.id === selected?.id ? "sel" : undefined}>
                        <td><CaseLink id={c.id} name={c.name} current={c.id === selected?.id} /><span className="narrow small muted">{c.district}. {c.why}</span></td>
                        <td className="wide">{c.district}</td>
                        <td><span className={`tag ${c.status === "delivered" ? "ok" : c.lane}`}>{c.status === "delivered" ? RES_STATUS.delivered : LANE[c.lane]}</span></td>
                        <td className="wide">{c.why}</td>
                        <td className="wide nowrap">{c.reservation ? <>{shortWindow(c.reservation.starts_at, c.reservation.ends_at)}<br /><span className="small muted">{RES_STATUS[c.reservation.status]}</span></> : <span className="muted">Yok</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="wait">Bu kampanyada vaka yok.</p>}
            </section>

            <section className="card" aria-labelledby="ilceler">
              <header><h2 id="ilceler">İlçe talebi ve kapasitesi</h2></header>
              {data.districts.length ? (
                <table className="districts">
                  <thead><tr><th>İlçe</th><th className="wide">Bu haftanın aralıkları</th><th className="num">Açık vaka</th><th className="num">Kalan yer</th><th>Kapasite</th></tr></thead>
                  <tbody>
                    {data.districts.map((d) => {
                      const windows = d.slots.map((s) => `${shortWindow(s.starts_at, s.ends_at)} (${s.used}/${s.capacity} dolu${Date.parse(s.starts_at) <= Date.parse(data.policy.demo_now) ? ", başladı" : ""})`);
                      return (
                        <tr key={d.district}>
                          <td><b>{d.district}</b>{windows.map((w) => <span key={w} className="narrow small muted">{w}</span>)}</td>
                          <td className="wide">{windows.join(", ") || <span className="muted">Aralık yok</span>}</td>
                          <td className="num">{d.demand}</td><td className="num">{d.remaining}</td>
                          <td>{d.short ? <span className="tag warn">{d.short} yer eksik</span> : <span className="muted">Yeterli</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <p className="wait">Tanımlı ilçe ya da aralık yok.</p>}
            </section>
          </div>

          {selected && (
            <aside className="card case" aria-label="Seçili vaka">
              <header>
                <div><CaseHeading id={selected.id} name={selected.name} /><p className="small muted">{selected.id}</p></div>
                <span className={`tag ${selected.status === "delivered" ? "ok" : selected.lane}`}>{selected.status === "delivered" ? RES_STATUS.delivered : LANE[selected.lane]}</span>
              </header>
              <section className="stack" aria-labelledby="sonraki">
                <h3 id="sonraki">Sonraki işlem</h3>
                <p>{selected.why}.{!selected.callable && " Yeni arama başlatılamaz."}</p>
                {/* Koşullu kaldırılmaz: rezervasyon olunca vaka aranabilirlikten çıkar, görüşme ise sürer. */}
                <VoiceTest key={`v-${selected.id}`} caseId={selected.id} studio={studio} callable={selected.callable} />
                <CaseActions key={`a-${selected.id}`} caseId={selected.id} callable={selected.callable} locked={selected.verification_locked} />
              </section>
              <section>
                <dl className="facts">
                  <dt>Rezervasyon</dt><dd>{selected.reservation ? <>{shortWindow(selected.reservation.starts_at, selected.reservation.ends_at)} <span className={`tag ${resTone(selected.reservation.status)}`}>{RES_STATUS[selected.reservation.status]}</span><br /><span className="small muted">Kaynak: {SOURCE[selected.reservation.source]}</span></> : "Yok"}</dd>
                  <dt>Kurye sonucu</dt><dd>{courier ? <>{eventLabel(courier.name)}{courier.name === "courier_failed" && `: ${statusLabel(courier.status)}`}<br /><span className="small muted">{stamp(courier.scenario_at)}</span></> : "Bildirim yok"}</dd>
                  <dt>Teslim yeri</dt><dd>{selected.district}, kayıtlı {selected.location_type.toLocaleLowerCase("tr")} adresi</dd>
                  <dt>Telefon</dt><dd>{selected.phone}</dd>
                  <dt>Başarısız teslim</dt><dd>{selected.failed_at ? dayOnly(selected.failed_at) : "Yok"}</dd>
                  <dt>Cevapsız arama</dt><dd>{selected.call_attempts} / {data.policy.max_call_attempts}</dd>
                </dl>
              </section>
              <section aria-labelledby="olaylar">
                <h3 id="olaylar">Olay özeti</h3>
                <ul className="trace">
                  {caseEvents.slice(0, 14).map((e) => <li key={e.id}><span>{eventLabel(e.name)} <time className="small" dateTime={e.scenario_at}>{stamp(e.scenario_at)}</time></span><span className={`tag ${tone(e)}`}>{statusLabel(e.status)}</span></li>)}
                  {!caseEvents.length && <li className="muted">Henüz hareket yok.</li>}
                </ul>
              </section>
              {process.env.DEMO_HARNESS === "1" && <Harness key={`h-${selected.id}`} caseId={selected.id} callable={selected.callable} />}
              <div className="back"><a href="#kuyruk">Kuyruğa dön</a></div>
            </aside>
          )}
        </div>
      </main>
    </>
  );
}
