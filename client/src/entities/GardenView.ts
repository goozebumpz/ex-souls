import { formatCost } from '@ex-souls/shared/crafting/recipes.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { BUILDINGS } from '../home/buildings.ts';
import { session } from '../state/session.ts';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const WIDTH = 4;
const HEIGHT = 12;
const POST = 0x6a4a2a;
const BOARD = 0x9a7a5a;

/**
 * Табличка постройки «Грядки»: окна у грядок нет, поэтому постройка и улучшение — здесь,
 * по «Взаимодействию». Сами грядки — `PlotView`.
 */
export class GardenView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly onChanged: (text: string) => void;
  private readonly board: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, x: number, y: number, onChanged: (text: string) => void) {
    super(scene, x, y, 'block');
    this.onChanged = onChanged;
    this.setTint(POST).setDisplaySize(WIDTH, HEIGHT).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.board = scene.add.rectangle(x, y - 4, 12, 6, BOARD).setDepth(6);
    this.refresh();
  }

  actionPrompt(): ActionPrompt {
    const { buildings } = session;
    const name = BUILDINGS.garden.name.toLowerCase();
    const next = buildings.next('garden');
    const level = buildings.level('garden');
    if (!next)
      return { text: `${BUILDINGS.garden.name} ур. ${level} (максимум)`, actionable: false };
    const cost = formatCost(next.cost, (id) => item(id).name);
    const ok = buildings.check('garden', [session.safe, session.inventory]).ok;
    const what =
      level === 0
        ? `построить ${name} (${next.effect})`
        : `улучшить ${name} до ур. ${level + 1} (${next.effect})`;
    return { text: `${what}: ${cost}`, actionable: ok };
  }

  act(): void {
    if (!session.upgradeBuilding('garden')) return;
    const level = session.buildings.level('garden');
    this.onChanged(
      level === 1
        ? `Построено: ${BUILDINGS.garden.name}`
        : `${BUILDINGS.garden.name}: ур. ${level}`,
    );
    this.refresh();
  }

  private refresh(): void {
    const built = session.buildings.built('garden');
    this.setAlpha(built ? 1 : 0.5);
    this.board.setAlpha(built ? 1 : 0.5);
  }
}
