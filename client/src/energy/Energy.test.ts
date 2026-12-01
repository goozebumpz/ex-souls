import { describe, expect, it } from 'vitest';
import { ENERGY, Energy } from './Energy.ts';

const MIN = 60_000;
const T0 = 1_000_000_000;

describe('Energy', () => {
  it('новый игрок — полная энергия', () => {
    expect(new Energy(null, T0).current(T0)).toBe(100);
  });

  it('вход тратит стоимость, нехватка не даёт войти', () => {
    const e = new Energy({ value: 20, anchorMs: T0 }, T0);
    expect(e.trySpend(15, T0)).toBe(true);
    expect(e.current(T0)).toBe(5);
    expect(e.trySpend(15, T0)).toBe(false);
    expect(e.current(T0)).toBe(5);
  });

  it('+1 за 5 минут, остаток времени не теряется', () => {
    const e = new Energy({ value: 50, anchorMs: T0 }, T0);
    expect(e.current(T0 + 4 * MIN)).toBe(50);
    expect(e.current(T0 + 5 * MIN)).toBe(51);
    expect(e.current(T0 + 12 * MIN)).toBe(52);
    // До следующего пункта: 15 − 12 = 3 минуты.
    expect(e.msToNext(T0 + 12 * MIN)).toBe(3 * MIN);
  });

  it('копится офлайн, но не выше максимума', () => {
    const e = new Energy({ value: 10, anchorMs: T0 }, T0 + 24 * 60 * MIN);
    expect(e.current(T0 + 24 * 60 * MIN)).toBe(100);
    expect(e.msToNext(T0 + 24 * 60 * MIN)).toBeNull();
  });

  it('на максимуме время впрок не копится: отсчёт — с момента траты', () => {
    const e = new Energy(null, T0);
    // Полная шкала час, затем трата: следующий пункт — через 5 минут после траты, а не сразу.
    e.trySpend(15, T0 + 60 * MIN);
    expect(e.current(T0 + 64 * MIN)).toBe(85);
    expect(e.current(T0 + 65 * MIN)).toBe(86);
  });

  it('перевод часов назад не начисляет и не отнимает', () => {
    const e = new Energy({ value: 50, anchorMs: T0 }, T0);
    expect(e.current(T0 - 60 * MIN)).toBe(50);
    expect(e.current(T0 - 60 * MIN + 5 * MIN)).toBe(51);
  });

  it('еда добавляет энергию до максимума', () => {
    const e = new Energy({ value: 80, anchorMs: T0 }, T0);
    e.add(40, T0);
    expect(e.current(T0)).toBe(100);
  });

  it('сохранение и загрузка дают то же состояние', () => {
    const e = new Energy({ value: 30, anchorMs: T0 }, T0);
    const save = e.toSave(T0 + 7 * MIN);
    const loaded = new Energy(save, T0 + 7 * MIN);
    expect(loaded.current(T0 + 10 * MIN)).toBe(e.current(T0 + 10 * MIN));
  });

  it('битый сейв не ломает энергию', () => {
    const e = new Energy({ value: Number.NaN, anchorMs: T0 }, T0);
    expect(e.current(T0)).toBe(ENERGY.max);
  });
});
