// public/ papkasidagi fayllarni worker ichiga joylash (worker/static-gen.js)
import fs from "fs";
import path from "path";
import crypto from "crypto";
const ROOT = new URL("../public/", import.meta.url).pathname;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon" };
const out = {};
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else {
      const ext = path.extname(f);
      if (!TYPES[ext]) continue;
      const buf = fs.readFileSync(p);
      const text = /text|javascript|svg/.test(TYPES[ext]);
      out["/" + path.relative(ROOT, p).split(path.sep).join("/")] = {
        type: TYPES[ext],
        etag: '"' + crypto.createHash("sha1").update(buf).digest("hex").slice(0, 16) + '"',
        [text ? "text" : "b64"]: text ? buf.toString("utf8") : buf.toString("base64"),
      };
    }
  }
})(ROOT);
fs.writeFileSync(new URL("../worker/static-gen.js", import.meta.url), "// Avtomatik yaratilgan — tahrirlamang (node tools/build-static.mjs)\nexport default " + JSON.stringify(out) + ";\n");
console.log(Object.keys(out).length, "fayl joylandi");
