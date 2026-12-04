/**
 * Общие правила и данные игры для client/server/admin. Только чистый TypeScript без Phaser и
 * браузера: его запускает и сервер. Модули импортируются по пути:
 * `@ex-souls/shared/energy/Energy.ts`.
 *
 * Схемы данных (T-004):
 * - предмет — `ItemDef`, `ItemId`, `ITEMS` — items/catalog.ts; стопка и инвентарь — items/Inventory.ts;
 * - моб — `MobConfig`, `MOB_TYPES` — mobs/types.ts;
 * - локация — `LocationInfo`, `LOCATIONS` — locations/config.ts; варианты — locations/variant.ts;
 * - условие открытия — `UnlockCondition` — locations/config.ts, проверка — locations/access.ts;
 * - рецепт — `Recipe`, таблицы станков — crafting/recipes.ts;
 * - таблица дропа — `LootTable`, `LOOT_TABLES` — loot/tables.ts;
 * - сейв игрока — `SaveData`, `PlayerSave` — save/format.ts; проверка частей — save/validate.ts;
 *   версия формата и миграции — `SAVE_VERSION`, save/migrations.ts;
 * - конфиг игры (версии на сервере) — config/gameConfig.ts;
 * - вылазка (вход, параметры, брошенная вылазка) — sortie/rules.ts;
 * - события телеметрии — telemetry/events.ts.
 */

/** Версия схемы API (отдаётся в /api/health). Сейв версионируется отдельно — `SAVE_VERSION`. */
export const SCHEMA_VERSION = 1;
