// Studio istemcisi: yanıtlar SAHTE (fetch değiştirilir). Canlı Studio doğrulaması değildir.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startStudioSession, studioStatus } from "@/lib/studio";

const A = "11111111-1111-4111-8111-111111111111", V = "22222222-2222-4222-8222-222222222222";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
beforeEach(() => { delete process.env.LOCAL_STUDIO_URL; process.env.STUDIO_API_KEY = "vsk_test"; process.env.STUDIO_ASSISTANT_ID = A; process.env.STUDIO_API_URL = "http://studio.test"; });
afterEach(() => { vi.unstubAllGlobals(); for (const k of ["STUDIO_API_KEY", "STUDIO_ASSISTANT_ID", "STUDIO_API_URL"]) delete process.env[k]; });

describe("Studio istemcisi (sahte yanıtlar)", () => {
  it("anahtar yoksa istek atmaz", async () => {
    delete process.env.STUDIO_API_KEY;
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect((await studioStatus()).ready).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
  it("yayınlanmış sürümü kullanır; uç yoksa başarı gibi davranmaz", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("/assistants") ? json({ assistants: [{ assistantId: A, name: "T", currentVersionId: V }] }) : json({}, 404))));
    expect(await studioStatus()).toMatchObject({ ready: true, versionId: V });
    expect(await startStudioSession("s", {})).toMatchObject({ error: expect.stringContaining("desteklemiyor") });
  });
  it("tarayıcıya yalnızca callId, url ve token döner", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("/assistants") ? json({ assistants: [{ assistantId: A, name: "T", currentVersionId: V }] }) : json({ callId: V, url: "wss://x", token: "t", secret: "sızmasın" }, 201))));
    expect(await startStudioSession("s", {})).toEqual({ callId: V, url: "wss://x", token: "t" });
  });
});
