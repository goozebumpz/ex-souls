import type { CorpseState } from '../death/corpse.ts';
import type { EnergySave } from '../energy/Energy.ts';
import type { FoodBuffSave } from '../food/FoodBuff.ts';
import type { CropKind } from '../home/crops.ts';
import type { HomeSave } from '../home/HomeState.ts';
import type { ItemId } from '../items/catalog.ts';
import type { Stack } from '../items/Inventory.ts';
import type { ProgressSave } from './validate.ts';

/**
 * Формат сейва игрока (T-004) — общий для клиента и сервера. Версия — `SAVE_VERSION`
 * (save/migrations.ts): меняя формат, поднимаем версию и добавляем миграцию. Проверка частей
 * при загрузке — save/validate.ts (битое превращается в пустое, а не ломает игру).
 */
export interface SaveData {
  version: number;
  energy?: EnergySave;
  home?: HomeSave;
  /** Слоты сейфа (null — пустой). */
  safe?: (Stack | null)[];
  /** Нет — новая игра: выдаётся стартовый набор. */
  player?: PlayerSave;
  /** Уровни построек дома (0 — не построено). */
  buildings?: Record<string, number>;
  /** Посадки на грядках; битые записи отбрасывает `Garden`. */
  garden?: GardenSave;
  /** Баф от еды; битый отбрасывает `FoodBuff`. */
  foodBuff?: FoodBuffSave | null;
  /** Прогресс мира: побеждённые боссы и моменты побед (откат стадии чумы, PRD §5.2). */
  progress?: ProgressSave;
  /** Найденные записки (журнал, PRD §11). */
  journal?: string[];
  /** Кошелёк (PRD §10). */
  coins?: number;
  /** Дневные лимиты торговцев. */
  merchant?: MerchantSave;
}

/** Игрок: инвентарь вылазки, экипировка, быстрые слоты, останки. */
export interface PlayerSave {
  inventory: (Stack | null)[];
  weapon: ItemId | null;
  armor: ItemId | null;
  /** Слоты рун (PRD §8); нет в старых сейвах. */
  runes: (ItemId | null)[];
  quick: (ItemId | null)[];
  quickSelected: number;
  corpse: CorpseState | null;
}

export interface PlotSave {
  crop: CropKind;
  /** Когда посажено (мс): рост считается от него, поэтому идёт и офлайн. */
  plantedAt: number;
}

/** Грядка → что на ней растёт. Пустые грядки в сейве не хранятся. */
export type GardenSave = Record<string, PlotSave>;

/** Дневные лимиты торговцев (сбрасываются в суточный сброс). */
export interface MerchantSave {
  day: number;
  bought: Record<string, number>;
  sold: number;
}
