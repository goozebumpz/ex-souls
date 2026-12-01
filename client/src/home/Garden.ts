import { CROPS, type CropKind, isCropKind } from './crops.ts';

export interface PlotSave {
  crop: CropKind;
  /** Когда посажено (мс): рост считается от него, поэтому идёт и офлайн. */
  plantedAt: number;
}

/** Грядка → что на ней растёт. Пустые грядки в сейве не хранятся. */
export type GardenSave = Record<string, PlotSave>;

export type PlotStage =
  | { kind: 'empty' }
  /** progress 0…1. */
  | { kind: 'growing'; crop: CropKind; progress: number; msLeft: number }
  | { kind: 'ripe'; crop: CropKind };

/**
 * Посадки на грядках (PRD §7.1). Время — снаружи (clock), чтобы позже перейти на серверное (T-602).
 * Сколько грядок открыто — уровень постройки (`home/buildings.ts`).
 */
export class Garden {
  private readonly plots: Record<string, PlotSave> = {};

  constructor(save?: unknown) {
    if (typeof save !== 'object' || save === null) return;
    for (const [id, plot] of Object.entries(save)) {
      const p = plot as Partial<PlotSave> | null;
      if (p && isCropKind(p.crop) && Number.isFinite(p.plantedAt)) {
        this.plots[id] = { crop: p.crop, plantedAt: p.plantedAt as number };
      }
    }
  }

  stage(plotId: string, nowMs: number): PlotStage {
    const plot = this.plots[plotId];
    if (!plot) return { kind: 'empty' };
    const { growMs } = CROPS[plot.crop];
    // Часы переведены назад — рост не отрицательный.
    const elapsed = Math.max(0, nowMs - plot.plantedAt);
    if (elapsed >= growMs) return { kind: 'ripe', crop: plot.crop };
    return {
      kind: 'growing',
      crop: plot.crop,
      progress: elapsed / growMs,
      msLeft: growMs - elapsed,
    };
  }

  /** Посадить на пустую грядку. false — занята. */
  plant(plotId: string, crop: CropKind, nowMs: number): boolean {
    if (this.plots[plotId]) return false;
    this.plots[plotId] = { crop, plantedAt: nowMs };
    return true;
  }

  /** Собрать созревшее: грядка пустеет. null — нечего собирать. */
  harvest(plotId: string, nowMs: number): CropKind | null {
    const stage = this.stage(plotId, nowMs);
    if (stage.kind !== 'ripe') return null;
    delete this.plots[plotId];
    return stage.crop;
  }

  toSave(): GardenSave {
    return Object.fromEntries(Object.entries(this.plots).map(([id, p]) => [id, { ...p }]));
  }
}
