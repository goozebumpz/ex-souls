import { afterEach, describe, expect, it } from 'vitest';
import { WORKBENCH_RECIPES } from '../crafting/recipes.ts';
import { LOCATIONS } from '../locations/config.ts';
import { MOB_TYPES } from '../mobs/types.ts';
import {
  applyGameConfig,
  CONFIG_SECTIONS,
  defaultGameConfig,
  resetGameConfig,
} from './gameConfig.ts';

afterEach(() => resetGameConfig());

describe('Конфиг игры', () => {
  it('по умолчанию — все разделы, значения из кода', () => {
    const cfg = defaultGameConfig();
    expect(Object.keys(cfg).sort()).toEqual([...CONFIG_SECTIONS].sort());
    expect((cfg.locations.village as { energyCost: number }).energyCost).toBe(
      LOCATIONS.village.energyCost,
    );
  });

  it('применяется на месте: ссылки на записи прежние', () => {
    const village = LOCATIONS.village;
    const husk = MOB_TYPES.husk;
    const report = applyGameConfig({
      locations: { village: { energyCost: 20 } },
      mobs: { husk: { hp: 99 } },
    });
    expect(report.applied).toEqual(['locations/village', 'mobs/husk']);
    expect(LOCATIONS.village).toBe(village);
    expect(LOCATIONS.village.energyCost).toBe(20);
    // Поля, которых нет в конфиге, — по умолчанию.
    expect(LOCATIONS.village.name).toBe('Заражённая деревня');
    expect(husk.hp).toBe(99);
  });

  it('неизвестное и неверное пропускается с причиной', () => {
    const report = applyGameConfig({
      locations: { nowhere: { energyCost: 1 }, village: { energyCost: 'много' } },
      weather: {},
    });
    expect(report.applied).toEqual([]);
    expect(report.skipped).toEqual([
      'locations/nowhere: неизвестная запись',
      'locations/village: поле energyCost: string вместо number',
      'weather: неизвестный раздел',
    ]);
    expect(LOCATIONS.village.energyCost).toBe(15);
  });

  it('рецепты: можно поменять цену и уровень станка', () => {
    applyGameConfig({
      'recipes.workbench': {
        antidote: { ingredients: [{ item: 'herb', count: 5 }], tier: 2 },
      },
    });
    expect(WORKBENCH_RECIPES.antidote.ingredients).toEqual([{ item: 'herb', count: 5 }]);
    expect(WORKBENCH_RECIPES.antidote.tier).toBe(2);
  });

  it('сброс возвращает значения по умолчанию', () => {
    applyGameConfig({ locations: { village: { energyCost: 50 } } });
    resetGameConfig();
    expect(LOCATIONS.village.energyCost).toBe(15);
  });
});
