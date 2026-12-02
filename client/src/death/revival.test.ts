import {
  canRevive,
  coinRevivePrice,
  REVIVE_GRACE_MS,
  revivalLimit,
} from '@ex-souls/shared/death/revival.ts';
import { describe, expect, it } from 'vitest';
import { PlayerCombat } from '../combat/PlayerCombat.ts';

describe('Талисман воскрешения', () => {
  it('лимит за вылазку по сложности: 3/2/1/1, дома — нет', () => {
    expect([0, 1, 2, 3, 4].map(revivalLimit)).toEqual([0, 3, 2, 1, 1]);
    expect(revivalLimit(9)).toBe(0);
  });

  it('нужен талисман и неисчерпанный лимит', () => {
    expect(canRevive(1, 0, 0)).toBe(false);
    expect(canRevive(1, 2, 5)).toBe(true);
    expect(canRevive(1, 3, 5)).toBe(false);
    expect(canRevive(3, 1, 5)).toBe(false);
    expect(canRevive(0, 0, 5)).toBe(false);
  });

  it('подъём: половина HP, короткая неуязвимость', () => {
    const c = new PlayerCombat();
    c.health.damage(1000);
    expect(c.health.dead).toBe(true);
    c.revive(0.5, REVIVE_GRACE_MS);
    expect(c.health.current).toBe(c.health.max / 2);
    expect(c.receiveHit(30, { x: 1, y: 0 })).toBe('evaded');
    c.update(REVIVE_GRACE_MS, IDLE);
    expect(c.receiveHit(30, { x: 1, y: 0 })).toBe('hit');
  });
});

describe('Воскрешение за монеты', () => {
  it('только в очень сложных локациях и после талисмана', () => {
    expect(coinRevivePrice(3, 1, 0)).toBeNull();
    expect(coinRevivePrice(4, 0, 0)).toBeNull();
    expect(coinRevivePrice(4, 1, 0)).toBe(300);
  });

  it('цена удваивается: 300, 600, 1200', () => {
    expect([0, 1, 2].map((paid) => coinRevivePrice(4, 1, paid))).toEqual([300, 600, 1200]);
  });
});

const IDLE = {
  attackDown: false,
  rollPressed: false,
  blockDown: false,
  aim: { x: 1, y: 0 },
  rollDir: { x: 1, y: 0 },
};
