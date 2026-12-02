import { describe, expect, it } from 'vitest';
import { migrateSave, SAVE_VERSION, type SaveMigration } from './migrations.ts';

/** Подставные миграции: v1 → v2 переименовывает поле, v2 → v3 добавляет новое. */
const FAKE: Record<number, SaveMigration> = {
  1: (s) => ({ ...s, version: 2, purse: s.coins, coins: undefined }),
  2: (s) => ({ ...s, version: 3, journal: s.journal ?? [] }),
};

describe('Миграции формата сейва', () => {
  it('текущая версия — без изменений', () => {
    const save = { version: SAVE_VERSION, coins: 5 };
    expect(migrateSave(save)).toEqual({ ok: true, save, from: SAVE_VERSION, migrated: false });
  });

  it('старый сейв проходит все шаги по порядку; исходный не меняется', () => {
    const old = { version: 1, coins: 7 };
    const res = migrateSave(old, FAKE, 3);
    expect(res).toEqual({
      ok: true,
      save: { version: 3, purse: 7, coins: undefined, journal: [] },
      from: 1,
      migrated: true,
    });
    expect(old).toEqual({ version: 1, coins: 7 });
  });

  it('сейв новее, чем знает код, — отказ (не затирать прогресс)', () => {
    expect(migrateSave({ version: 4 }, FAKE, 3)).toEqual({ ok: false, reason: 'newer' });
    expect(migrateSave({ version: SAVE_VERSION + 1 })).toEqual({ ok: false, reason: 'newer' });
  });

  it('не сейв или пропущенный шаг — invalid', () => {
    expect(migrateSave(null)).toEqual({ ok: false, reason: 'invalid' });
    expect(migrateSave({ coins: 1 })).toEqual({ ok: false, reason: 'invalid' });
    expect(migrateSave({ version: 1 }, { 2: FAKE[2] as SaveMigration }, 3)).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('миграция, забывшая поднять версию, — ошибка разработчика', () => {
    expect(() => migrateSave({ version: 1 }, { 1: (s) => s }, 2)).toThrow();
  });
});
