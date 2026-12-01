// Cloudflare Workers kirish nuqtasi: butun ilova bitta Durable Object (SQLite) ichida ishlaydi.
import { DurableObject } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { initDb } from './db.js';
import { makeDriver } from '#db-driver';
import { createApp } from './app.js';
import { runScheduler } from './booking.js';
import { serveStatic } from './static.js';
import { genCatImages, missingCatImages } from './catimg.js';

const PORT = 8080;
let handler = null;

export class NavbatDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      initDb(makeDriver(ctx));
      if (!handler) { const app = await createApp(); app.listen(PORT); handler = httpServerHandler({ port: PORT }); }
      if (!(await ctx.storage.getAlarm())) await ctx.storage.setAlarm(Date.now() + 5_000);
    });
  }
  fetch(request) { return handler.fetch(request, this.env, this.ctx); }
  /** Har daqiqada: eslatmalar, "bordingizmi?", muddati o'tgan bronlar, takroriy eslatma */
  async alarm() {
    try { runScheduler(); } catch (e) { console.error('[scheduler]', e); }
    let next = 60_000;
    try { // kategoriya fotosuratlari yetishmasa, AI bilan yaratiladi (har safar 3 tadan)
      if (this.env.AI && missingCatImages().length) { await genCatImages(this.env.AI, 3); if (missingCatImages().length) next = 12_000; }
    } catch (e) { console.error('[catimg]', e); }
    await this.ctx.storage.setAlarm(Date.now() + next);
  }
}

export default {
  fetch(request, env) {
    const st = serveStatic(request);
    if (st) return st;
    return env.NAVBAT.get(env.NAVBAT.idFromName('main')).fetch(request);
  },
};
