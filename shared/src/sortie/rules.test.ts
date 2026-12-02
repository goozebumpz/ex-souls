import { describe, expect, it } from 'vitest';
import { ENERGY } from '../energy/Energy.ts';
import { LOCATIONS } from '../locations/config.ts';
import {
  abandonSortie,
  decideStart,
  readSortieFacts,
  sortieParams,
  spendEnergyInSave,
} from './rules.ts';

const NOW = Date.UTC(2026, 11, 2, 12);
const COST = LOCATIONS.village.energyCost;

const save = (over: Record<string, unknown> = {}) => ({
  version: 1,
  energy: { value: ENERGY.max, anchorMs: NOW },
  safe: [],
  player: { inventory: [null, null], corpse: null },
  progress: { bosses: [], victories: [] },
  ...over,
});

describe('Вылазка на сервере: вход', () => {
  it('деревня открыта: вход за энергию', () => {
    expect(decideStart('village', readSortieFacts(save()), NOW)).toEqual({
      ok: true,
      corpseRun: false,
      cost: COST,
    });
  });

  it('не хватает энергии — отказ', () => {
    const facts = readSortieFacts(save({ energy: { value: COST - 1, anchorMs: NOW } }));
    expect(decideStart('village', facts, NOW)).toEqual({ ok: false, reason: 'energy' });
  });

  it('неизвестная и закрытая локации', () => {
    expect(decideStart('nowhere', readSortieFacts(save()), NOW).ok).toBe(false);
    // Арена — по печати склепа.
    expect(decideStart('arena', readSortieFacts(save()), NOW)).toEqual({
      ok: false,
      reason: 'locked',
    });
    const withSeal = save({ safe: [{ id: 'crypt_seal', count: 1 }] });
    expect(decideStart('arena', readSortieFacts(withSeal), NOW).ok).toBe(true);
  });

  it('отладка «включить для теста» снимает условие, но не энергию', () => {
    expect(decideStart('arena', readSortieFacts(save()), NOW, true).ok).toBe(true);
    const broke = readSortieFacts(save({ energy: { value: 0, anchorMs: NOW } }));
    expect(decideStart('arena', broke, NOW, true)).toEqual({ ok: false, reason: 'energy' });
  });

  it('забег за вещами: бесплатно, тот же вариант', () => {
    const corpse = {
      locationId: 'village',
      x: 10,
      y: 20,
      stacks: [{ id: 'wood', count: 2 }],
      snapshot: { chests: [], deadMobs: [], seed: 42, night: true, piles: [], bonfiresUsed: [] },
      expiresAtMs: null,
    };
    const facts = readSortieFacts(
      save({ energy: { value: 0, anchorMs: NOW }, player: { inventory: [null], corpse } }),
    );
    expect(decideStart('village', facts, NOW)).toEqual({ ok: true, corpseRun: true, cost: 0 });
    expect(sortieParams(facts, true, NOW)).toMatchObject({ seed: 42, night: true });
  });

  it('списание энергии в сейве', () => {
    const next = spendEnergyInSave(save(), COST, NOW);
    expect(readSortieFacts(next).energy?.value).toBe(ENERGY.max - COST);
    expect(() =>
      spendEnergyInSave(save({ energy: { value: 1, anchorMs: NOW } }), COST, NOW),
    ).toThrow();
  });
});

describe('Брошенная вылазка = смерть', () => {
  it('инвентарь — в останки у входа; инвентарь пуст', () => {
    const s = save({ player: { inventory: [{ id: 'herb', count: 3 }, null], corpse: null } });
    const next = abandonSortie(s, 'village', { seed: 7, night: false }, NOW);
    const facts = readSortieFacts(next);
    expect(facts.inventory).toEqual([null, null]);
    expect(facts.corpse).toMatchObject({
      locationId: 'village',
      atEntrance: true,
      stacks: [{ id: 'herb', count: 3 }],
      expiresAtMs: null,
    });
    expect(facts.corpse?.snapshot.seed).toBe(7);
  });

  it('пустой инвентарь — останков нет, прежние теряются', () => {
    const old = {
      locationId: 'village',
      x: 1,
      y: 1,
      stacks: [{ id: 'wood', count: 1 }],
      snapshot: {},
      expiresAtMs: null,
    };
    const next = abandonSortie(
      save({ player: { inventory: [null], corpse: old } }),
      'crypt',
      { seed: 1, night: false },
      NOW,
    );
    expect(readSortieFacts(next).corpse).toBeNull();
  });

  it('во временной локации — до следующего открытия окна', () => {
    const s = save({ player: { inventory: [{ id: 'herb', count: 1 }], corpse: null } });
    const next = abandonSortie(s, 'crypt', { seed: 1, night: false }, NOW);
    expect(readSortieFacts(next).corpse?.expiresAtMs).toBe(Date.UTC(2026, 11, 2, 18));
  });
});
