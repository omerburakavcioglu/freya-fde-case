// KAYIT SONRASI EK (3 Aralık 2026). Tünelin önüne konan yerel geçit: yalnızca araç uçlarını iletir.
// Banka, kurye, giriş, veritabanı ve diğer bütün yollar 404 alır. Yetkiyi yine uygulama denetler.
//   node ek/2026-12-03-freya/arac-gecidi.mjs      → http://127.0.0.1:3310   (durdurmak için Ctrl+C)
import { createServer, request } from "node:http";

const APP = { host: "127.0.0.1", port: 3300 };
const PATH = /^\/api\/voice\/tools\/(verify_identity|get_delivery_options|prepare_delivery|confirm_delivery|booking_status|record_outcome)$/;
const MAX_BODY = 32 * 1024;

createServer((req, res) => {
  const deny = (code) => { if (!res.headersSent) res.writeHead(code, { "content-type": "application/json" }); res.end(); };
  if (req.method !== "POST" || !PATH.test(req.url ?? "")) return deny(404);
  const chunks = [];
  let size = 0;
  req.on("error", () => deny(400));
  req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { deny(413); req.destroy(); } else chunks.push(c); });
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const headers = { "content-type": "application/json", "content-length": body.length };
    for (const h of ["authorization", "x-studio-call-id"]) if (req.headers[h]) headers[h] = req.headers[h]; // başka başlık (çerez dahil) geçmez
    const up = request({ ...APP, path: req.url, method: "POST", headers, timeout: 10_000 }, (r) => {
      res.writeHead(r.statusCode ?? 502, { "content-type": "application/json" });
      r.pipe(res);
    });
    up.on("timeout", () => up.destroy(new Error("timeout")));
    up.on("error", () => deny(502));
    up.end(body);
    console.log(new Date().toISOString(), req.url.split("/").pop()); // argüman ve söz yazılmaz
  });
}).listen(3310, "127.0.0.1", () => console.log("Araç geçidi: http://127.0.0.1:3310 (yalnızca /api/voice/tools/*)"));
