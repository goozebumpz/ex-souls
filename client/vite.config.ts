import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Phaser сам по себе ~1.3 МБ: предупреждение о размере чанка тут бесполезно.
    chunkSizeWarningLimit: 1600,
  },
});
