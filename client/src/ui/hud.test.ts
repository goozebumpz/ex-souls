import { describe, expect, it } from 'vitest';
import { Meter } from '../state/Meter.ts';
import { TrailValue } from './TrailValue.ts';

describe('Meter', () => {
  it('держит значение в пределах 0…max', () => {
    const m = new Meter(50);
    m.add(10);
    expect(m.current).toBe(50);
    m.add(-80);
    expect(m.current).toBe(0);
    m.set(25);
    expect(m.ratio).toBe(0.5);
  });
});

describe('TrailValue', () => {
  it('после урона держится, потом догоняет текущее значение', () => {
    const t = new TrailValue(1);
    t.update(0.6, 100);
    expect(t.value).toBe(1);
    t.update(0.6, 400);
    expect(t.value).toBeLessThan(1);
    for (let i = 0; i < 100; i++) t.update(0.6, 50);
    expect(t.value).toBe(0.6);
  });

  it('при лечении сразу вровень', () => {
    const t = new TrailValue(0.5);
    t.update(0.8, 16);
    expect(t.value).toBe(0.8);
  });
});
