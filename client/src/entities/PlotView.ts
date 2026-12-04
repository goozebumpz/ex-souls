import { CROPS, type CropKind, HARVEST_MS, rollHarvest } from '@ex-souls/shared/home/crops.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { countIn, takeFrom } from '../crafting/craft.ts';
import { GARDEN_PLOTS_BY_LEVEL } from '../home/buildings.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { floatText } from '../ui/floatText.ts';
import { formatDuration } from '../ui/format.ts';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const WIDTH = 14;
const HEIGHT = 10;
const SOIL = 0x3a2a1a;
const SOIL_EDGE = 0x5a4430;
/** Зелёный росток, пока не созрело; созревшее — цвета культуры. */
const SPROUT = 0x7fc06a;

/** Что грядке нужно от сцены. */
export interface PlotContext {
  /** Сбор — действие игрока с кольцом прогресса; false — сейчас нельзя. */
  startAction(durationMs: number, onDone: () => void): boolean;
  /** Выбрать семена, если их несколько видов. */
  pickSeed(onPick: (crop: CropKind) => void): void;
  toast(text: string): void;
  /** Не влезло в инвентарь — положить рядом на землю. */
  dropNear(x: number, y: number, itemId: string, count: number): void;
}

/** Семена берутся сначала из сейфа, потом из инвентаря — как ресурсы для крафта. */
function seedStores() {
  return [session.safe, session.inventory];
}

/** Культуры, для которых есть семена. */
export function availableCrops(): CropKind[] {
  return (Object.keys(CROPS) as CropKind[]).filter((k) => countIn(seedStores(), CROPS[k].seed) > 0);
}

/**
 * Грядка на участке: посадка семян, рост по реальному времени, сбор урожая.
 * Открыта, если её номер меньше числа грядок на уровне постройки «Грядки».
 */
export class PlotView extends Phaser.GameObjects.Rectangle implements Actionable {
  private readonly plotId: string;
  private readonly index: number;
  private readonly ctx: PlotContext;
  private readonly sprout: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, x: number, y: number, index: number, ctx: PlotContext) {
    super(scene, x, y, WIDTH, HEIGHT, SOIL);
    this.plotId = `home:plot:${index}`;
    this.index = index;
    this.ctx = ctx;
    // По грядке можно ходить: тела нет.
    this.setStrokeStyle(1, SOIL_EDGE).setDepth(3);
    scene.add.existing(this);
    this.sprout = scene.add.rectangle(x, y, 2, 2, SPROUT).setOrigin(0.5, 1).setDepth(4);
    this.refresh();
  }

  private open(): boolean {
    return this.index < (GARDEN_PLOTS_BY_LEVEL[session.buildings.level('garden')] ?? 0);
  }

  actionPrompt(): ActionPrompt | null {
    // Грядки не построены — говорит табличка.
    if (!session.buildings.built('garden')) return null;
    if (!this.open()) {
      const need = GARDEN_PLOTS_BY_LEVEL.findIndex((n) => n > this.index);
      return { text: `грядка закрыта · нужны грядки ур. ${need}`, actionable: false };
    }
    const stage = session.garden.stage(this.plotId, clock.now());
    if (stage.kind === 'ripe')
      return { text: `собрать: ${CROPS[stage.crop].name}`, actionable: true };
    if (stage.kind === 'growing') {
      return {
        text: `${CROPS[stage.crop].name}: созреет через ${formatDuration(stage.msLeft)}`,
        actionable: false,
      };
    }
    const crops = availableCrops();
    const [only] = crops;
    if (!only) return { text: 'грядка пуста · нет семян', actionable: false };
    if (crops.length > 1) return { text: 'посадить…', actionable: true };
    const seeds = countIn(seedStores(), CROPS[only].seed);
    return { text: `посадить: ${CROPS[only].name} (семян ${seeds})`, actionable: true };
  }

  act(): void {
    if (!session.buildings.built('garden') || !this.open()) return;
    const stage = session.garden.stage(this.plotId, clock.now());
    if (stage.kind === 'ripe') {
      this.harvest();
      return;
    }
    if (stage.kind !== 'empty') return;
    const crops = availableCrops();
    const [only] = crops;
    if (!only) return;
    if (crops.length === 1) this.plant(only);
    else this.ctx.pickSeed((crop) => this.plant(crop));
  }

  private plant(crop: CropKind): void {
    const { seed, name } = CROPS[crop];
    if (session.garden.stage(this.plotId, clock.now()).kind !== 'empty') return;
    if (takeFrom(seedStores(), seed, 1) === 0) return;
    session.garden.plant(this.plotId, crop, clock.now());
    floatText(this.scene, this.x, this.y - 10, `Посажено: ${name}`, { color: COLORS.textDim });
    session.persist();
    this.refresh();
  }

  private harvest(): void {
    this.ctx.startAction(HARVEST_MS, () => {
      const crop = session.garden.harvest(this.plotId, clock.now());
      if (!crop) return;
      const cfg = CROPS[crop];
      const { produce, seeds } = rollHarvest(crop);
      const give = (id: typeof cfg.produce | typeof cfg.seed, count: number) => {
        const left = session.inventory.add(id, count);
        if (left > 0) this.ctx.dropNear(this.x, this.y + 12, id, left);
      };
      give(cfg.produce, produce);
      if (seeds > 0) give(cfg.seed, seeds);
      const seedText = seeds > 0 ? `, ${item(cfg.seed).name.toLowerCase()} ${seeds}` : '';
      floatText(
        this.scene,
        this.x,
        this.y - 14,
        `+${produce} ${item(cfg.produce).name}${seedText}`,
        {
          color: COLORS.heal,
        },
      );
      session.persist();
      this.refresh();
    });
  }

  /** Росток растёт с прогрессом; созревшее — крупное и яркое. Вызывается каждый кадр. */
  refresh(): void {
    const built = session.buildings.built('garden');
    const open = built && this.open();
    this.setAlpha(open ? 1 : built ? 0.35 : 0.15);
    const stage = session.garden.stage(this.plotId, clock.now());
    if (!open || stage.kind === 'empty') {
      this.sprout.setVisible(false);
      return;
    }
    const { color } = CROPS[stage.crop];
    const progress = stage.kind === 'ripe' ? 1 : stage.progress;
    const w = 3 + Math.round(7 * progress);
    const h = 2 + Math.round(8 * progress);
    this.sprout
      .setVisible(true)
      .setSize(w, h)
      .setFillStyle(stage.kind === 'ripe' ? color : SPROUT, stage.kind === 'ripe' ? 1 : 0.8)
      .setPosition(this.x, this.y + HEIGHT / 2 - 1);
  }
}
