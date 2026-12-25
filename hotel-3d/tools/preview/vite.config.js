// Xona preview sahifasi uchun alohida vite sozlamasi (shot.mjs chaqiradi). public/ nusxalanmaydi - server o'zi beradi.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)), base: './', publicDir: false, logLevel: 'warn',
  build: { chunkSizeWarningLimit: 2000, emptyOutDir: true },
});
