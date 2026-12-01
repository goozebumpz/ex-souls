import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDINGS, keyLabel, mergeBindings } from './bindings.ts';
import { applyDeadzone } from './gamepad.ts';
import { resolveActions } from './resolve.ts';

const noPad = { buttons: [], leftStick: { x: 0, y: 0 } };

describe('resolveActions', () => {
  it('клавиша включает привязанное действие', () => {
    const active = resolveActions(DEFAULT_BINDINGS, { ...noPad, keys: new Set(['KeyW']) });
    expect(active.has('moveUp')).toBe(true);
    expect(active.has('moveDown')).toBe(false);
  });

  it('кнопка геймпада включает действие', () => {
    const buttons: boolean[] = [];
    buttons[5] = true;
    const active = resolveActions(DEFAULT_BINDINGS, {
      keys: new Set(),
      buttons,
      leftStick: { x: 0, y: 0 },
    });
    expect(active.has('attack')).toBe(true);
  });

  it('отклонённый стик нажимает направления, слабый — нет', () => {
    const strong = resolveActions(DEFAULT_BINDINGS, {
      keys: new Set(),
      buttons: [],
      leftStick: { x: 0.8, y: -0.1 },
    });
    expect([...strong]).toEqual(['moveRight']);
  });
});

describe('mergeBindings', () => {
  it('без сейва — дефолты', () => {
    expect(mergeBindings(null)).toEqual(DEFAULT_BINDINGS);
  });

  it('берёт валидные привязки и игнорирует мусор', () => {
    const merged = mergeBindings({
      keyboardMouse: { roll: ['KeyQ'], attack: [42], unknown: ['KeyZ'] },
      gamepad: { block: [7], run: [-1] },
    });
    expect(merged.keyboardMouse.roll).toEqual(['KeyQ']);
    expect(merged.keyboardMouse.attack).toEqual(DEFAULT_BINDINGS.keyboardMouse.attack);
    expect(merged.gamepad.block).toEqual([7]);
    expect(merged.gamepad.run).toEqual(DEFAULT_BINDINGS.gamepad.run);
  });

  it('не мутирует дефолты', () => {
    mergeBindings({ keyboardMouse: { roll: ['KeyQ'] } });
    expect(DEFAULT_BINDINGS.keyboardMouse.roll).toEqual(['Space']);
  });
});

describe('applyDeadzone', () => {
  it('гасит дрейф стика', () => {
    expect(applyDeadzone({ x: 0.1, y: 0.1 })).toEqual({ x: 0, y: 0 });
  });

  it('полное отклонение остаётся единичным', () => {
    const v = applyDeadzone({ x: 1, y: 0 });
    expect(v.x).toBeCloseTo(1);
  });

  it('нарастает плавно от границы зоны', () => {
    expect(applyDeadzone({ x: 0.21, y: 0 }).x).toBeLessThan(0.05);
  });
});

describe('keyLabel', () => {
  it('переводит коды в подписи', () => {
    expect(keyLabel('KeyW')).toBe('W');
    expect(keyLabel('Digit3')).toBe('3');
    expect(keyLabel('Mouse0')).toBe('ЛКМ');
    expect(keyLabel('Escape')).toBe('Esc');
  });
});
