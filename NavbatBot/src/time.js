import { config } from './config.js';

const off = () => config.tzOffsetMin * 60;
export const nowSec = () => Math.floor(Date.now() / 1000);
const p2 = (n) => String(n).padStart(2, '0');

/** Mahalliy kun (YYYY-MM-DD) boshlanishi, UTC sekundlarda */
export function dayStart(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 1000 - off();
}
export function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
export function todayStr(ts = nowSec()) {
  const d = new Date((ts + off()) * 1000);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}
export function addDays(dateStr, n) {
  return todayStr(dayStart(dateStr) + n * 86400 + 3600);
}
/** 0 = Dushanba ... 6 = Yakshanba */
export function weekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}
export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const validHHMM = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function fmtDateTime(ts) {
  const d = new Date((ts + off()) * 1000);
  return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}
