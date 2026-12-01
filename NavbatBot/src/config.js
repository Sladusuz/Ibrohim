import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(root, '.env')); } catch { /* .env ixtiyoriy */ }

const env = process.env;
const plans = (env.PROMO_PLANS || '7:150,30:500,90:1200')
  .split(',')
  .map((p) => p.trim().split(':').map(Number))
  .filter(([d, s]) => d > 0 && s > 0)
  .map(([days, stars]) => ({ id: `d${days}`, days, stars }));

const proPlans = (env.PRO_PLANS || '30:300,90:800,365:2800')
  .split(',').map((p) => p.trim().split(':').map(Number)).filter(([d, st]) => d > 0 && st > 0)
  .map(([days, stars]) => ({ id: `p${days}`, days, stars }));

export const config = {
  root,
  botToken: env.BOT_TOKEN || '',
  webappUrl: (env.WEBAPP_URL || '').replace(/\/+$/, ''),
  port: Number(env.PORT) || 3000,
  adminIds: new Set((env.ADMIN_IDS || '').split(',').map((s) => Number(s.trim())).filter(Boolean)),
  tzOffsetMin: Number.isFinite(Number(env.TZ_OFFSET_MIN)) && env.TZ_OFFSET_MIN !== undefined && env.TZ_OFFSET_MIN !== '' ? Number(env.TZ_OFFSET_MIN) : 300,
  dbPath: path.resolve(root, env.DB_PATH || './data/navbat.db'),
  promoPlans: plans,
  proPlans,
  paymentToken: env.PAYMENT_PROVIDER_TOKEN || '', // BotFather → Payments (Click / Payme)
  uploadDir: path.resolve(root, env.UPLOAD_DIR || './data/uploads'),
  backupDir: path.resolve(root, env.BACKUP_DIR || './data/backups'),
  limits: { freeBusinesses: 1, freeStaff: 2, freePhotos: 4, proPhotos: 20, proStaff: 30, proBusinesses: 10 },
  devAuth: env.DEV_AUTH === '1' && env.NODE_ENV !== 'production',
  // Reyting: Bayes o'rtachasi. Ovozlar soni ko'p va baho yuqori bo'lsa tepaga chiqadi.
  priorMean: 3.5,
  priorWeight: 5,
  maxActiveBookings: 5,
  noShowLimit: 3,
};
for (const d of [path.dirname(config.dbPath), config.uploadDir, config.backupDir]) fs.mkdirSync(d, { recursive: true });
