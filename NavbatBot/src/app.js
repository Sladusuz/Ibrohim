import express from 'express';
import { json, raw } from './body.js';
import helmet from 'helmet';
import { config } from './config.js';
import { IS_CF } from './runtime.js';
import api from './api.js';
import { panel } from './panel.js';
import { s3PublicOrigin, readStoredFile } from './storage.js';
import { handleUpdate, initBot, webhookSecret } from './bot.js';

/** Express ilova — Node serverda ham, Cloudflare Durable Object ichida ham bir xil ishlaydi. */
export async function createApp() {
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

  // Telegram webhook (Cloudflare) — URL va sarlavhadagi maxfiy kalit tekshiriladi
  app.post('/tg/:secret', json(1_000_000), async (req, res) => {
    const sec = webhookSecret();
    if (!config.botToken || req.params.secret !== sec || req.get('x-telegram-bot-api-secret-token') !== sec) return res.status(403).end();
    if (process.env.BOT_DISABLED === '1') return res.json({ ok: true }); // bot o'chirilgan
    await handleUpdate(req.body || {});
    res.json({ ok: true });
  });
  // Webhook va bot sozlamalarini bir marta o'rnatish: POST /tg-setup/<maxfiy kalit>
  app.post('/tg-setup/:secret', async (req, res) => {
    if (!config.botToken || req.params.secret !== webhookSecret()) return res.status(403).end();
    if (req.query.off === '1') { // botni o'chirish: webhook olib tashlanadi
      const r = await fetch(`https://api.telegram.org/bot${config.botToken}/deleteWebhook?drop_pending_updates=true`).then((x) => x.json()).catch((e) => ({ ok: false, error: String(e) }));
      return res.json(r);
    }
    const origin = config.webappUrl || `https://${req.get('host')}`;
    res.json({ ok: await initBot({ webhookUrl: `${origin}/tg/${webhookSecret()}` }) });
  });

  if (IS_CF) {
    // Rasmlar Durable Object bazasida saqlanadi
    app.get('/uploads/:name', (req, res) => {
      const f = readStoredFile(req.params.name);
      if (!f) return res.status(404).end();
      res.set({ 'content-type': f.mime, 'cache-control': 'public, max-age=2592000, immutable', 'x-content-type-options': 'nosniff' });
      res.end(Buffer.from(f.data));
    });
  } else {
    app.use('/uploads', express.static(config.uploadDir, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));
  }
  app.use('/api', api);
  app.use('/panel', panel);
  app.get('/panel', (_q, res) => res.redirect('/panel.html'));
  if (!IS_CF) {
    const path = await import('node:path');
    app.use(express.static(path.join(config.root, 'public'), { maxAge: '5m', extensions: ['html'] }));
  }
  return app;
}
