import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { config } from './config.js';
import './db.js';
import api from './api.js';
import { startBot } from './bot.js';
import { runScheduler } from './booking.js';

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
      imgSrc: ["'self'", 'data:', 'https://t.me', 'https://*.telegram.org'],
      connectSrc: ["'self'"],
      frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org', 'https://telegram.org'],
      objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
    },
  },
}));
app.use('/api', api);
app.use(express.static(path.join(config.root, 'public'), { maxAge: '5m', extensions: ['html'] }));

app.listen(config.port, () => {
  console.log(`[server] http://localhost:${config.port}  (dev auth: ${config.devAuth ? 'YOQIQ' : 'o\'chiq'})`);
  if (!config.botToken) console.warn('[server] BOT_TOKEN topilmadi (.env ni tekshiring)');
});
startBot();
setInterval(() => { try { runScheduler(); } catch (e) { console.error('[scheduler]', e); } }, 60_000);
