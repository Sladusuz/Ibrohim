import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { config } from './config.js';
import './db.js';
import api from './api.js';
import { startBot } from './bot.js';
import { runScheduler } from './booking.js';
import { panel } from './panel.js';
import { s3PublicOrigin, uploadBackup } from './storage.js';
import { captureError } from './monitor.js';
import { db } from './db.js';
import fs from 'node:fs';
import { notifyAdmins } from './tg.js';
import { todayStr } from './time.js';

// Kunlik zaxira nusxa (oxirgi 7 ta saqlanadi)
function backup() {
  try {
    const f = path.join(config.backupDir, `navbat-${todayStr()}.db`);
    if (fs.existsSync(f)) return;
    db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    const all = fs.readdirSync(config.backupDir).filter((n) => n.startsWith('navbat-')).sort();
    all.slice(0, Math.max(0, all.length - 7)).forEach((n) => fs.rmSync(path.join(config.backupDir, n)));
    console.log('[backup]', f);
    uploadBackup(f, path.basename(f)).then((ok) => ok && console.log('[backup] S3 ga yuklandi')).catch((e) => console.error('[backup] S3 xato', e.message));
  } catch (e) { console.error('[backup] xato', e.message); }
}
// Xatolarni adminga xabar qilish (10 daqiqada 1 marta)
let lastAlert = 0;
function alertAdmins(kind, e) {
  console.error(`[${kind}]`, e); captureError(e);
  if (Date.now() - lastAlert > 600_000) { lastAlert = Date.now(); notifyAdmins(`🚨 <b>Server xatosi</b> (${kind})\n<code>${String(e && e.message || e).slice(0, 300).replace(/[<>&]/g, '')}</code>`); }
}
process.on('uncaughtException', (e) => alertAdmins('uncaughtException', e));
process.on('unhandledRejection', (e) => alertAdmins('unhandledRejection', e));

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  frameguard: false, // Telegram ilovani iframe ichida ochadi
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://telegram.org'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https://t.me', 'https://*.telegram.org', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org', ...(s3PublicOrigin() ? [s3PublicOrigin()] : [])],
      connectSrc: ["'self'"],
      frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org', 'https://telegram.org'],
      objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
    },
  },
}));
app.use('/uploads', express.static(config.uploadDir, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));
app.use('/api', api);
app.use('/panel', panel);
app.get('/panel', (_q, res) => (config.panelPassword ? res.sendFile(path.join(config.root, 'public', 'panel.html')) : res.status(404).end()));
app.use(express.static(path.join(config.root, 'public'), { maxAge: '5m', extensions: ['html'] }));

app.listen(config.port, () => {
  console.log(`[server] http://localhost:${config.port}  (dev auth: ${config.devAuth ? 'YOQIQ' : 'o\'chiq'})`);
  if (!config.botToken) console.warn('[server] BOT_TOKEN topilmadi (.env ni tekshiring)');
});
startBot();
backup();
setInterval(backup, 6 * 3600_000);
setInterval(() => { try { runScheduler(); } catch (e) { console.error('[scheduler]', e); } }, 60_000);
