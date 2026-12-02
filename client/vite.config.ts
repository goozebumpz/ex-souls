import { defineConfig } from 'vite';

/** Адрес сервера в разработке (server/src/main.ts: PORT, по умолчанию 8787). */
const API_TARGET = process.env.API_TARGET ?? 'http://127.0.0.1:8787';

export default defineConfig({
  server: {
    // Клиент ходит на /api своего же адреса — в разработке Vite передаёт запросы серверу.
    proxy: { '/api': API_TARGET },
  },
  build: {
    // Phaser сам по себе ~1.3 МБ: предупреждение о размере чанка тут бесполезно.
    chunkSizeWarningLimit: 1600,
  },
});
