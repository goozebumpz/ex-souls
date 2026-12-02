import { describe, expect, it } from 'vitest';
import { MOB_TYPES } from '../mobs/types.ts';
import { msToNextStage, PLAGUE, plagueStage, scaleMob } from './stage.ts';

const T = PLAGUE.stageEveryMs;
const at = (stages: number) => PLAGUE.epochMs + stages * T;

describe('Стадия чумы мира', () => {
  it('растёт раз в период и упирается в максимум MVP', () => {
    expect(plagueStage(PLAGUE.epochMs - 1000)).toBe(0);
    expect(plagueStage(at(0))).toBe(0);
    expect(plagueStage(at(1) - 1)).toBe(0);
    expect(plagueStage(at(1))).toBe(1);
    expect(plagueStage(at(2))).toBe(2);
    expect(plagueStage(at(50))).toBe(PLAGUE.maxStage);
  });

  it('победа над боссом откатывает стадию', () => {
    expect(plagueStage(at(2), 1)).toBe(1);
    expect(plagueStage(at(1), 3)).toBe(0);
  });

  it('время до следующей стадии; на максимуме — null', () => {
    expect(msToNextStage(at(0) + 1000)).toBe(T - 1000);
    expect(msToNextStage(at(1) + T / 2)).toBe(T / 2);
    expect(msToNextStage(at(2))).toBeNull();
  });

  it('мобы сильнее на стадии 2, на стадии 0 — без изменений', () => {
    const base = Object.values(MOB_TYPES)[0];
    if (!base) throw new Error('no mobs');
    expect(scaleMob(base, 0)).toBe(base);
    const s2 = scaleMob(base, 2);
    expect(s2.hp).toBe(Math.round(base.hp * 1.3));
    expect(s2.damage).toBe(Math.round(base.damage * 1.2));
  });
});
