import { CROPS, rollHarvest } from '@ex-souls/shared/home/crops.ts';
import { describe, expect, it } from 'vitest';
import { Garden } from './Garden.ts';

const GROW = CROPS.turnip.growMs;

describe('Garden', () => {
  it('пустая грядка', () => {
    expect(new Garden().stage('a', 0)).toEqual({ kind: 'empty' });
  });

  it('растёт по реальному времени и созревает', () => {
    const g = new Garden();
    expect(g.plant('a', 'turnip', 1000)).toBe(true);
    expect(g.stage('a', 1000 + GROW / 4)).toEqual({
      kind: 'growing',
      crop: 'turnip',
      progress: 0.25,
      msLeft: (GROW * 3) / 4,
    });
    expect(g.stage('a', 1000 + GROW)).toEqual({ kind: 'ripe', crop: 'turnip' });
  });

  it('на занятую грядку не сажается', () => {
    const g = new Garden();
    g.plant('a', 'turnip', 0);
    expect(g.plant('a', 'herb', 0)).toBe(false);
  });

  it('собрать можно только созревшее, после сбора грядка пустая', () => {
    const g = new Garden();
    g.plant('a', 'herb', 0);
    expect(g.harvest('a', CROPS.herb.growMs - 1)).toBeNull();
    expect(g.harvest('a', CROPS.herb.growMs)).toBe('herb');
    expect(g.stage('a', CROPS.herb.growMs)).toEqual({ kind: 'empty' });
  });

  it('часы назад — прогресс не отрицательный', () => {
    const g = new Garden();
    g.plant('a', 'turnip', 10_000);
    const stage = g.stage('a', 0);
    expect(stage.kind === 'growing' && stage.progress).toBe(0);
  });

  it('рост идёт и офлайн: восстанавливается из сейва', () => {
    const g = new Garden();
    g.plant('a', 'turnip', 0);
    const restored = new Garden(JSON.parse(JSON.stringify(g.toSave())));
    expect(restored.stage('a', GROW)).toEqual({ kind: 'ripe', crop: 'turnip' });
  });

  it('битый сейв игнорируется', () => {
    const g = new Garden({ a: { crop: 'cactus', plantedAt: 0 }, b: null, c: { crop: 'herb' } });
    expect(g.toSave()).toEqual({});
    expect(new Garden('мусор').toSave()).toEqual({});
  });
});

describe('rollHarvest', () => {
  it('урожай и семена в пределах конфига', () => {
    expect(rollHarvest('turnip', () => 0)).toEqual({ produce: 2, seeds: 1 });
    expect(rollHarvest('turnip', () => 0.999)).toEqual({ produce: 3, seeds: 2 });
  });
});
