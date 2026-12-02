import { formatCost } from '@ex-souls/shared/crafting/recipes.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { BOSSES } from '../boss/keeper.ts';
import { BUILDINGS, type BuildingConfig, type BuildingKind } from '../home/buildings.ts';
import { session } from '../state/session.ts';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const WIDTH = 18;
const HEIGHT = 11;

/**
 * Станок на участке (верстак, печь…). Не построен — фундамент с ценой постройки;
 * построен — по «Взаимодействию» открывает окно крафта.
 */
export class StationView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly building: BuildingKind;
  private readonly label: string;
  private readonly onOpen: () => void;
  private readonly onBuilt: (name: string) => void;
  private readonly top: Phaser.GameObjects.Rectangle;
  private readonly foundation: Phaser.GameObjects.Rectangle;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    building: BuildingKind,
    label: string,
    colors: { color: number; accent: number },
    handlers: { onOpen: () => void; onBuilt: (name: string) => void },
  ) {
    super(scene, x, y, 'block');
    this.building = building;
    this.label = label;
    this.onOpen = handlers.onOpen;
    this.onBuilt = handlers.onBuilt;
    this.setTint(colors.color).setDisplaySize(WIDTH, HEIGHT).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Столешница с инструментом — чтобы отличать от сундука и сейфа.
    this.top = scene.add.rectangle(x, y - 4, WIDTH, 3, colors.accent).setDepth(6);
    // Фундамент под непостроенное.
    this.foundation = scene.add
      .rectangle(x, y, WIDTH + 4, HEIGHT + 4)
      .setStrokeStyle(1, colors.accent, 0.8)
      .setDepth(4);
    this.refresh();
  }

  actionPrompt(): ActionPrompt {
    if (session.buildings.built(this.building)) return { text: this.label, actionable: true };
    // «Кухня: построить — …»: имя в именительном, без склонения.
    const { name } = BUILDINGS[this.building];
    const locked = this.lockedReason();
    if (locked) return { text: `${name}: ${locked}`, actionable: false };
    const cost = session.buildings.next(this.building)?.cost ?? [];
    const check = session.buildings.check(this.building, [session.safe, session.inventory]);
    return {
      text: `${name}: построить — ${formatCost(cost, (id) => item(id).name)}`,
      actionable: check.ok,
    };
  }

  act(): void {
    if (session.buildings.built(this.building)) {
      this.onOpen();
      return;
    }
    if (this.lockedReason()) return;
    if (session.upgradeBuilding(this.building)) {
      this.refresh();
      this.onBuilt(BUILDINGS[this.building].name);
    }
  }

  /** Постройка ждёт победы над боссом (алтарь, PRD §7.1). */
  private lockedReason(): string | null {
    const cfg: BuildingConfig = BUILDINGS[this.building];
    const boss = cfg.requiresBoss;
    if (!boss || session.bossesDefeated.has(boss)) return null;
    return `откроется после победы над: ${BOSSES[boss]?.name ?? boss}`;
  }

  /** Непостроенное — полупрозрачный силуэт на фундаменте; тело не мешает ходить. */
  refresh(): void {
    const built = session.buildings.built(this.building);
    this.setAlpha(built ? 1 : 0.25);
    this.top.setAlpha(built ? 1 : 0.25);
    this.foundation.setVisible(!built);
    const body = this.body as Phaser.Physics.Arcade.StaticBody | null;
    if (body) body.enable = built;
  }
}
