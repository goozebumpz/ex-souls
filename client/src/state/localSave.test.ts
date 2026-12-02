import { describe, expect, it } from 'vitest';
import { validCorpse } from './localSave.ts';

const base = { locationId: 'village', x: 10, y: 20, stacks: [{ id: 'herb', count: 2 }] };

describe('Сейв: снимок локации у трупа', () => {
  it('старый сейв без новых полей грузится со значениями по умолчанию', () => {
    const c = validCorpse({ ...base, snapshot: { chests: [null], deadMobs: [1] } });
    expect(c?.snapshot).toEqual({
      chests: [null],
      deadMobs: [1],
      seed: null,
      night: false,
      piles: [],
      bonfiresUsed: [],
    });
  });

  it('сид, ночь, кучки и костры; мусор отбрасывается', () => {
    const c = validCorpse({
      ...base,
      snapshot: {
        chests: [],
        deadMobs: [],
        seed: 12345,
        night: true,
        piles: [
          { x: 1, y: 2, name: 'Выброшено', stacks: [{ id: 'wood', count: 3 }] },
          { x: 'bad', y: 2, stacks: [{ id: 'wood', count: 1 }] },
          { x: 5, y: 6, stacks: [{ id: 'nope', count: 1 }] },
        ],
        bonfiresUsed: [0, 'x', 1.5, 1],
      },
    });
    expect(c?.snapshot.seed).toBe(12345);
    expect(c?.snapshot.night).toBe(true);
    expect(c?.snapshot.piles).toEqual([
      { x: 1, y: 2, name: 'Выброшено', stacks: [{ id: 'wood', count: 3 }] },
    ]);
    expect(c?.snapshot.bonfiresUsed).toEqual([0, 1]);
  });
});
