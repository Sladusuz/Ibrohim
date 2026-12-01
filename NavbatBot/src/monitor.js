import { config } from './config.js';

let Sentry = null;
if (config.sentryDsn) {
  import('@sentry/node').then((m) => { Sentry = m; Sentry.init({ dsn: config.sentryDsn, tracesSampleRate: 0.05, sendDefaultPii: false }); console.log('[sentry] yoqildi'); })
    .catch((e) => console.warn('[sentry] yuklanmadi:', e.message));
}
export function captureError(e, ctx) {
  if (Sentry) Sentry.captureException(e instanceof Error ? e : new Error(String(e)), ctx ? { extra: ctx } : undefined);
}
