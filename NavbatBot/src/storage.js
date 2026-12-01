import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

const sha = (d) => crypto.createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** AWS Signature V4 (S3 / Cloudflare R2). Tashqi kutubxona kerak emas. */
export function signV4({ method, host, pathname, query = '', headers = {}, payloadHash, region, service = 's3', accessKey, secretKey, amzDate }) {
  const date = amzDate.slice(0, 8);
  const h = { host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, ...headers };
  const names = Object.keys(h).map((k) => k.toLowerCase()).sort();
  const canonHeaders = names.map((k) => `${k}:${String(Object.entries(h).find(([x]) => x.toLowerCase() === k)[1]).trim()}\n`).join('');
  const signed = names.join(';');
  const canon = [method, pathname, query, canonHeaders, signed, payloadHash].join('\n');
  const scope = `${date}/${region}/${service}/aws4_request`;
  const sts = ['AWS4-HMAC-SHA256', amzDate, scope, sha(canon)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac('AWS4' + secretKey, date), region), service), 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(sts).digest('hex');
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signed}, Signature=${signature}` };
}

export const s3Enabled = () => !!(config.s3.endpoint && config.s3.bucket && config.s3.key && config.s3.secret && config.s3.publicUrl);

async function s3Request(method, key, body, contentType) {
  const u = new URL(config.s3.endpoint);
  const pathname = '/' + [config.s3.bucket, ...key.split('/')].map(enc).join('/');
  const payload = body || Buffer.alloc(0);
  const amzDate = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const headers = signV4({ method, host: u.host, pathname, payloadHash: sha(payload), region: config.s3.region, accessKey: config.s3.key, secretKey: config.s3.secret, amzDate, headers: contentType ? { 'content-type': contentType } : {} });
  const r = await fetch(`${u.origin}${pathname}`, { method, headers, body: method === 'PUT' ? payload : undefined, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`S3 ${method} ${r.status}`);
}

/** Faylni saqlaydi. S3 sozlangan bo'lsa to'liq URL, aks holda mahalliy fayl nomini qaytaradi. */
export async function putImage(buf, ext) {
  const name = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  if (s3Enabled()) {
    await s3Request('PUT', `img/${name}`, buf, ext === 'jpg' ? 'image/jpeg' : `image/${ext}`);
    return `${config.s3.publicUrl}/img/${name}`;
  }
  fs.writeFileSync(path.join(config.uploadDir, name), buf, { flag: 'wx' });
  return name;
}
export async function removeImage(ref) {
  if (!ref) return;
  try {
    if (/^https?:\/\//.test(ref)) { if (s3Enabled() && ref.startsWith(config.s3.publicUrl + '/')) await s3Request('DELETE', ref.slice(config.s3.publicUrl.length + 1)); }
    else fs.rmSync(path.join(config.uploadDir, path.basename(ref)), { force: true });
  } catch (e) { console.warn('[storage] o\'chirishda xato:', e.message); }
}
export async function uploadBackup(file, name) {
  if (!s3Enabled()) return false;
  await s3Request('PUT', `backups/${name}`, fs.readFileSync(file), 'application/octet-stream');
  return true;
}
/** Rasm manbasi uchun CSP img-src ga qo'shiladigan host */
export const s3PublicOrigin = () => (s3Enabled() ? new URL(config.s3.publicUrl).origin : null);
