import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { runTool, type Turns } from "@/lib/tools";

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CASE_BRIDGE_SECRET ?? "";
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return secret.length >= 32 && given.length === expected.length && timingSafeEqual(given, expected);
}

/** Studio worker'ının görüşme sırasında çağırdığı uç. Vaka, Studio çağrı kimliğinden çözülür. */
export async function POST(request: NextRequest, context: { params: Promise<{ tool: string }> }) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const callId = request.headers.get("x-studio-call-id") ?? "";
  if (!UUID.test(callId)) return NextResponse.json({ error: "invalid_call" }, { status: 400 });
  const { data: session } = await db().from("voice_sessions").select("id").eq("studio_call_id", callId).eq("status", "active").maybeSingle();
  if (!session) return NextResponse.json({ error: "session_mismatch" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { args?: Record<string, unknown>; turns?: Turns } | null;
  const turns = body?.turns;
  if (!body || !turns || !Number.isInteger(turns.count) || !Array.isArray(turns.recent)) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { tool } = await context.params;
  try {
    return NextResponse.json(await runTool(tool, session.id, body.args ?? {}, turns));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("session_inactive")) return NextResponse.json({ error: "session_inactive" }, { status: 409 });
    console.error(`tool ${tool} failed`, message.slice(0, 120)); // argüman ya da konuşma metni yazılmaz
    return NextResponse.json({ error: "tool_failed" }, { status: 500 });
  }
}
