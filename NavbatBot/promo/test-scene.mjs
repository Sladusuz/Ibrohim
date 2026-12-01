import { scene } from './lib.mjs';
await scene('test', { step: 'Test' }, async (s) => {
  s.cap('Bosh sahifa');
  await s.sleep(1200);
  await s.tap('.qk:nth-child(1)', { after: 900 });
  await s.eval(() => history.length);
  await s.sleep(800);
});
