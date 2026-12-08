// dist/ dagi fayllarni worker ichiga joylash uchun modul yaratadi
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon" };
const BINARY = new Set([".webp", ".png", ".jpg", ".ico"]);
const files = {};
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) return walk(p);
  const ext = f.slice(f.lastIndexOf("."));
  if (!TYPES[ext]) throw new Error("Unsupported asset: " + p);
  files["/" + relative("dist", p)] = BINARY.has(ext) ? { type: TYPES[ext], body: readFileSync(p).toString("base64"), b64: true } : { type: TYPES[ext], body: readFileSync(p, "utf8") };
});
walk("dist");
writeFileSync("worker/assets.generated.ts", "// Avtomatik yaratilgan: npm run build\nexport const ASSETS: Record<string, { type: string; body: string; b64?: boolean }> = " + JSON.stringify(files) + ";\n");
console.log("embedded", Object.keys(files).length, "files");
