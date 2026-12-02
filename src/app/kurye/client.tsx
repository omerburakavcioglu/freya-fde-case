"use client";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { reportDelivery, setCapacity, type Result } from "@/app/actions";
import type { Job } from "@/lib/data";
import { FAIL_REASON, RES_STATUS } from "@/lib/labels";

/** Sahada bağlantı kopabilir: form yerinde kalır, sonuç başarılı sayılmaz. Oturum yönlendirmesi Next'e bırakılır. */
async function send(action: () => Promise<Result>): Promise<Result> {
  try {
    return await action();
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, message: "Sunucudan yanıt alınamadı. Bağlantınızı ve işin durumunu kontrol edip yeniden deneyin." };
  }
}
const Notice = ({ r, className = "" }: { r: Result | null; className?: string }) => r && <p role={r.ok ? "status" : "alert"} className={`note ${r.ok ? "good" : "bad"} ${className}`}>{r.message}</p>;
const TONE: Record<string, string> = { delivered: "ok", failed: "bad", out_for_delivery: "strong" };

export function SlotHeader({ slotId, title, district, capacity, used, started }: { slotId: string; title: string; district: string; capacity: number; used: number; started: boolean }) {
  const [r, setR] = useState<Result | null>(null);
  const [pending, run] = useTransition();
  const set = (n: number) => run(async () => setR(await send(() => setCapacity(slotId, n))));
  const left = capacity - used;
  return (
    <>
      <header>
        <div>
          <h2 id={slotId}>{title}</h2>
          <p className="small muted">{district}</p>
          <p className="small">{left > 0 ? `${left} / ${capacity} yer boş` : <span className="tag warn">Dolu, {left} / {capacity} yer boş</span>}</p>
        </div>
        <div>
          <div className="step" role="group" aria-label={`${title} ${district} kapasitesi`} aria-busy={pending}>
            <button aria-label="Yer azalt" disabled={pending || started || capacity <= used} onClick={() => set(capacity - 1)}>−</button>
            <output>{capacity}</output>
            <button aria-label="Yer ekle" disabled={pending || started} onClick={() => set(capacity + 1)}>+</button>
          </div>
          <p className="small muted" style={{ textAlign: "center" }}>{pending ? "Kaydediliyor…" : started ? "Aralık başladı" : "Kapasite"}</p>
        </div>
      </header>
      <Notice r={r} className="slotnote" />
    </>
  );
}

export function JobCard({ job, early }: { job: Job; early: boolean }) {
  const [r, setR] = useState<Result | null>(null);
  const [open, setOpen] = useState<"failed" | "delivered" | null>(null);
  const [reason, setReason] = useState("");
  const [seen, setSeen] = useState(false);
  const [pending, run] = useTransition();
  const report = (type: "out_for_delivery" | "failed" | "delivered") => run(async () => setR(await send(() => reportDelivery(job.id, type, type === "failed" ? reason : null, type === "delivered" && seen))));
  const toggle = (form: "failed" | "delivered") => { setR(null); setOpen(open === form ? null : form); };
  const failed = job.events.find((e) => e.type === "failed");
  return (
    <article className="job" aria-busy={pending}>
      <div className="row between"><h3 style={{ fontSize: "1rem" }}>{job.name}</h3><span className={`tag ${TONE[job.status] ?? ""}`}>{RES_STATUS[job.status]}</span></div>
      <p className="muted">{job.district}, kayıtlı {job.location_type.toLocaleLowerCase("tr")} adresi</p>
      {failed?.reason && <p>Neden: {FAIL_REASON[failed.reason]}</p>}
      {job.status === "active" && (
        <div className="actions">
          <button className="primary" disabled={pending || early} onClick={() => report("out_for_delivery")}>{pending ? "Kaydediliyor…" : "Dağıtıma çıktı"}</button>
          {early && <p className="small muted">Teslimat gününde bildirilebilir.</p>}
        </div>
      )}
      {job.status === "out_for_delivery" && (
        <div className="actions">
          <div className="two">
            <button aria-expanded={open === "delivered"} disabled={pending} onClick={() => toggle("delivered")}>Teslim edildi</button>
            <button aria-expanded={open === "failed"} disabled={pending} onClick={() => toggle("failed")}>Teslim edilemedi</button>
          </div>
          {open === "delivered" && <>
            <label className="check"><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} /><span>Kart sahibinin kimliğini gözümle kontrol ettim. Kimlik fotoğrafı ve numarası almadım.</span></label>
            <button className="primary" disabled={pending || !seen} onClick={() => report("delivered")}>{pending ? "Kaydediliyor…" : "Teslimi kaydet"}</button>
          </>}
          {open === "failed" && <>
            <label>Teslim edilememe nedeni<select value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Seçin</option>{Object.entries(FAIL_REASON).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <button className="primary" disabled={pending || !reason} onClick={() => report("failed")}>{pending ? "Kaydediliyor…" : "Sonucu kaydet"}</button>
          </>}
        </div>
      )}
      <Notice r={r} />
    </article>
  );
}
