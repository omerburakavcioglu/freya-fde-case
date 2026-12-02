"use client";
import { Room, RoomEvent, Track } from "livekit-client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { endVoice, harnessStart, harnessTool, noAnswer, startVoice, unlockVerification, type Result } from "@/app/actions";
import type { StudioStatus } from "@/lib/studio";

type Phase = "idle" | "starting" | "waiting" | "live" | "ended";
const PHASE: Record<Phase, string> = { idle: "", starting: "Görüşme hazırlanıyor…", waiting: "Asistan bekleniyor…", live: "Görüşme sürüyor. Müşteri gibi konuşun.", ended: "Görüşme bitti." };

/** Mikrofonla gerçek Studio görüşmesi. Sahte ses ya da metin yedeği yoktur. */
export function VoiceTest({ caseId, studio, callable }: { caseId: string; studio: StudioStatus; callable: boolean }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [lines, setLines] = useState<{ role: string; text: string }[]>([]); // yalnızca bu sekmede, kaydedilmez
  const room = useRef<Room | null>(null);
  const session = useRef<string | null>(null);
  const audio = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const close = () => {
    const r = room.current;
    room.current = null;
    void r?.disconnect();
    if (session.current) void endVoice(session.current).finally(() => router.refresh());
    session.current = null;
  };
  useEffect(() => () => close(), []); // eslint-disable-line

  async function start() {
    setError("");
    setLines([]);
    setPhase("starting");
    router.replace(`/banka?vaka=${caseId}`); // seçili vaka görüşme boyunca sabit kalsın
    try {
      // İzin önce istenir: mikrofon reddedilirse Studio görüşmesi hiç açılmaz.
      (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
    } catch {
      setPhase("idle");
      return setError("Mikrofon izni verilmedi. Tarayıcının adres çubuğundan izin verip yeniden deneyin.");
    }
    const call = await startVoice(caseId);
    if ("error" in call) { setPhase("idle"); return setError(call.error); }
    session.current = call.sessionId;
    const r = new Room();
    room.current = r;
    r.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Audio) { audio.current?.appendChild(track.attach()); setPhase("live"); }
    });
    r.on(RoomEvent.DataReceived, (data, _p, _k, topic) => {
      if (topic !== "studio.events") return;
      const m = JSON.parse(new TextDecoder().decode(data)) as { type: string; role: string; text: string };
      if (m.type === "case_text") setLines((all) => [...all, { role: m.role, text: m.text }]);
    });
    r.on(RoomEvent.Disconnected, () => { setPhase("ended"); close(); });
    try {
      await r.connect(call.url, call.token);
      await r.localParticipant.setMicrophoneEnabled(true);
      setPhase((p) => (p === "starting" ? "waiting" : p));
    } catch {
      close();
      setPhase("idle");
      setError("Ses odasına bağlanılamadı. Görüşme kapatıldı.");
    }
  }
  const active = phase === "starting" || phase === "waiting" || phase === "live";
  if (!callable && phase === "idle") return null;
  return (
    <section className="voice stack" aria-label="Sesli deneme">
      <p className="small muted">Mikrofonla sesli deneme. Telefon araması yapılmaz.</p>
      {!studio.ready && <p className="note">{studio.message}</p>}
      {studio.ready && !active && <p className="small">{studio.message}</p>}
      <div className="row">
        {!active && <button className="primary" onClick={start} disabled={!studio.ready || !callable}>Sesli denemeyi başlat</button>}
        {active && <button onClick={() => { close(); setPhase("ended"); }}>Görüşmeyi bitir</button>}
        {phase === "live" && <button onClick={() => { void room.current?.localParticipant.setMicrophoneEnabled(muted); setMuted(!muted); }}>{muted ? "Mikrofonu aç" : "Mikrofonu kapat"}</button>}
      </div>
      <p role="status">{phase === "live" && <span className="live" aria-hidden />} {PHASE[phase]}</p>
      {error && <p role="alert" className="note bad">{error}</p>}
      {lines.length > 0 && (
        <ol className="trace" aria-label="Canlı metin" data-live>
          {lines.map((l, i) => <li key={i} style={{ display: "block" }}><b>{l.role === "user" ? "Müşteri" : "Asistan"}:</b> {l.text}</li>)}
        </ol>
      )}
      <div ref={audio} hidden />
    </section>
  );
}

export function CaseActions({ caseId, callable, locked }: { caseId: string; callable: boolean; locked: boolean }) {
  const [result, setResult] = useState<Result | null>(null);
  const [pending, run] = useTransition();
  const act = (f: (id: string) => Promise<Result>) => run(async () => setResult(await f(caseId)));
  if (!callable && !locked && !result) return null;
  return (
    <div className="stack">
      <div className="row">
        {callable && <button disabled={pending} onClick={() => act(noAnswer)}>Cevap vermedi</button>}
        {locked && <button disabled={pending} onClick={() => act(unlockVerification)}>Doğrulama kilidini kaldır</button>}
      </div>
      {result && <p role="status" className={`note ${result.ok ? "good" : "bad"}`}>{result.message}</p>}
    </div>
  );
}

type Option = { slot_id: string; when: string };
const OUTCOMES: [string, string][] = [["no_capacity", "İlçede yer yok"], ["slot_mismatch", "Aralıklar uymuyor"], ["callback_requested", "Geri arama istiyor"], ["wrong_person", "Başka kişi"], ["verification_declined", "Doğrulamayı istemiyor"], ["address_review", "Adres değişikliği"], ["declined_delivery", "Teslimatı istemiyor"], ["delivery_discrepancy", "Gönderiyi tanımıyor"]];

/** Asistanın araçlarını metinle çağırır. Ses görüşmesi değildir; kayıtlarda "Araç düzeneği" olarak görünür. */
export function Harness({ caseId, callable }: { caseId: string; callable: boolean }) {
  const [session, setSession] = useState<string | null>(null);
  const [turns, setTurns] = useState<string[]>([]);
  const [say, setSay] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [proposal, setProposal] = useState("");
  const [outcome, setOutcome] = useState("no_capacity");
  const [out, setOut] = useState("");
  const [pending, run] = useTransition();
  const router = useRouter();
  const call = (tool: string, args: Record<string, unknown> = {}) => run(async () => {
    if (!session) return;
    const r = (await harnessTool(session, tool, args, { count: turns.length, recent: turns.map((text, i) => ({ n: i + 1, text })) })) as Record<string, unknown>;
    if (Array.isArray(r.options)) setOptions(r.options as Option[]);
    if (r.proposal_id) setProposal(String(r.proposal_id));
    setOut(JSON.stringify(r, null, 1));
  });
  if (!callable && !session) return null;
  return (
    <details>
      <summary>Araç düzeneği (ses değil)</summary>
      <div className="stack small">
        <p>Asistanın çağırdığı araçları metinle dener. Buradaki kayıtlar sesli görüşme sayılmaz.</p>
        {!session && <button disabled={pending} onClick={() => run(async () => { router.replace(`/banka?vaka=${caseId}`); const r = await harnessStart(caseId); if ("error" in r) setOut(r.error); else setSession(r.sessionId); })}>Düzenek oturumu aç</button>}
        {session && <>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (say.trim()) { setTurns([...turns, say.trim()]); setSay(""); } }}>
            <input aria-label="Müşterinin sözü" placeholder="Müşterinin sözü" value={say} onChange={(e) => setSay(e.target.value)} />
            <button>Söz ekle</button><span className="muted">{turns.length} söz</span>
          </form>
          <div className="row">
            <button disabled={pending || !turns.length} onClick={() => call("verify_identity", { spoken_date: turns.at(-1) })}>Son sözü doğrula</button>
            <button disabled={pending} onClick={() => call("get_delivery_options")}>Aralıkları getir</button>
            {options.map((o) => <button key={o.slot_id} disabled={pending} onClick={() => call("prepare_delivery", { slot_id: o.slot_id })}>Teklif: {o.when}</button>)}
            <button disabled={pending || !proposal} onClick={() => call("confirm_delivery", { proposal_id: proposal })}>Onayı gönder</button>
          </div>
          <div className="row">
            <select aria-label="Görüşme sonucu" value={outcome} onChange={(e) => setOutcome(e.target.value)}>{OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <button disabled={pending} onClick={() => call("record_outcome", { reason: outcome, permission: true, callback_at: "2026-12-02T15:00" })}>Sonucu kaydet (izin: evet)</button>
            <button disabled={pending} onClick={() => call("record_outcome", { reason: outcome, permission: false })}>Sonucu kaydet (izin: hayır)</button>
          </div>
        </>}
        {out && <pre aria-label="Araç sonucu">{out}</pre>}
      </div>
    </details>
  );
}
