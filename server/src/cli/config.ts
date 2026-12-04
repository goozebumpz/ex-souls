import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  applyGameConfig,
  defaultGameConfig,
  type GameConfigData,
} from '@ex-souls/shared/config/gameConfig.ts';
import {
  activateConfig,
  activeConfig,
  ensureDefaultConfig,
  listConfigs,
  publishConfig,
} from '../config/store.ts';
import { openDatabase } from '../db/database.ts';
import { migrateToLatest } from '../db/migrations.ts';

/**
 * Версии конфига игры из командной строки — до админки (T-704, T-706):
 *   pnpm --filter @ex-souls/server game-config list
 *   pnpm --filter @ex-souls/server game-config activate <версия>        — откат/переключение
 *   pnpm --filter @ex-souls/server game-config publish <файл.json> [комментарий]
 *   pnpm --filter @ex-souls/server game-config publish-defaults [комментарий] — значения из кода
 *   pnpm --filter @ex-souls/server game-config export <файл.json>        — активная версия в файл
 * Значения в коде — только версия по умолчанию: после их правки нужен `publish-defaults`,
 * иначе сервер продолжит применять прежнюю активную версию.
 * Сервер применяет конфиг при запуске — после изменений его нужно перезапустить.
 */
const dbPath =
  process.env.DB_PATH ?? fileURLToPath(new URL('../../data/ex-souls.sqlite', import.meta.url));
const db = openDatabase(dbPath);
await migrateToLatest(db);
await ensureDefaultConfig(db, Date.now());

const [command, arg, ...rest] = process.argv.slice(2);
const date = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 16);

try {
  switch (command) {
    case 'list': {
      for (const c of await listConfigs(db)) {
        console.log(`${c.active ? '*' : ' '} v${c.version}  ${date(c.createdAt)}  ${c.comment}`);
      }
      break;
    }
    case 'activate': {
      const version = Number(arg);
      if (!Number.isInteger(version)) throw new Error('укажите номер версии');
      if (!(await activateConfig(db, version))) throw new Error(`версии v${version} нет`);
      console.log(`Активна v${version}. Перезапустите сервер, чтобы он её применил.`);
      break;
    }
    case 'publish': {
      if (!arg) throw new Error('укажите файл JSON с конфигом');
      const data = JSON.parse(readFileSync(arg, 'utf8')) as GameConfigData;
      // Проверка до записи: то, что код не поймёт, не должно попасть в активную версию молча.
      const report = applyGameConfig(data);
      if (report.skipped.length > 0) {
        throw new Error(
          `конфиг не принят — код этого не поймёт:\n  ${report.skipped.join('\n  ')}`,
        );
      }
      const version = await publishConfig(db, data, rest.join(' ') || arg, Date.now());
      console.log(`Опубликована v${version} (активна). Перезапустите сервер.`);
      break;
    }
    case 'publish-defaults': {
      const comment = [arg, ...rest].filter(Boolean).join(' ') || 'значения из кода';
      const version = await publishConfig(db, defaultGameConfig(), comment, Date.now());
      console.log(`Опубликована v${version} из кода (активна). Перезапустите сервер.`);
      break;
    }
    case 'export': {
      if (!arg) throw new Error('укажите файл, куда выгрузить');
      const active = await activeConfig(db);
      if (!active) throw new Error('активной версии нет');
      writeFileSync(arg, `${JSON.stringify(active.data, null, 2)}\n`);
      console.log(`v${active.version} выгружена в ${arg}`);
      break;
    }
    default:
      console.log(
        'Команды: list | activate <версия> | publish <файл.json> [комментарий] | ' +
          'publish-defaults [комментарий] | export <файл.json>',
      );
  }
} catch (e) {
  console.error(`Ошибка: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
