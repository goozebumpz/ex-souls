import { fileURLToPath } from 'node:url';
import { applyGameConfig } from '@ex-souls/shared/config/gameConfig.ts';
import { buildApp } from './app.ts';
import { ensureDefaultConfig } from './config/store.ts';
import { openDatabase } from './db/database.ts';
import { migrateToLatest } from './db/migrations.ts';

/**
 * Точка входа сервера. Настройки — из окружения:
 * - `PORT` (по умолчанию 8787), `HOST` (127.0.0.1 — только локально);
 * - `DB_PATH` (по умолчанию server/data/ex-souls.sqlite);
 * - `EX_SOULS_DEV=1` — режим разработки (ставит `pnpm dev`).
 */
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
const dbPath =
  process.env.DB_PATH ?? fileURLToPath(new URL('../data/ex-souls.sqlite', import.meta.url));

const db = openDatabase(dbPath);
const applied = await migrateToLatest(db);
// Конфиг игры (T-604): активная версия — в правила сервера (вход, энергия, условия).
const config = await ensureDefaultConfig(db, Date.now());
const configReport = applyGameConfig(config.data);
// Режим разработки (`pnpm dev`): отладочные возможности вроде «включить для теста».
const allowDebug = process.env.EX_SOULS_DEV === '1';
const app = buildApp({ db, now: () => Date.now(), logger: true, allowDebug });
if (applied.length > 0) app.log.info({ applied }, 'migrations applied');
app.log.info({ version: config.version, skipped: configReport.skipped }, 'game config applied');

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port, host });
