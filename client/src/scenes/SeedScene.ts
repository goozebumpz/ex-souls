import { CROPS, type CropKind } from '@ex-souls/shared/home/crops.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { countIn } from '../crafting/craft.ts';
import { input } from '../input/index.ts';
import { session } from '../state/session.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const LIST_X = 16;
const LIST_Y = 44;
const ROW = 15;

export interface SeedSceneData {
  onPick: (crop: CropKind) => void;
}

/** Выбор семян для грядки, когда их несколько видов. Семена — из сейфа и инвентаря. */
export class SeedScene extends Phaser.Scene {
  private data_!: SeedSceneData;
  private crops: CropKind[] = [];
  private cursor = 0;
  private g!: Phaser.GameObjects.Graphics;
  private rows: Phaser.GameObjects.Text[] = [];
  private status!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Seeds);
  }

  init(data: SeedSceneData): void {
    this.data_ = data;
  }

  create(): void {
    session.modalOpen = true;
    this.cursor = 0;
    this.crops = Object.keys(CROPS) as CropKind[];
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.96).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };
    addText(this, LIST_X, 14, 'Посадка', { ...left, size: 16 });
    addText(this, LIST_X, LIST_Y - 12, 'Семена (есть) · рост · урожай', {
      ...left,
      color: COLORS.textDim,
    });
    this.rows = this.crops.map((_, i) =>
      addText(this, LIST_X + 4, LIST_Y + i * ROW, '', left)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          if (this.cursor === i) this.pick();
          else this.cursor = i;
        }),
    );
    this.status = addText(this, LIST_X, GAME_HEIGHT - 32, '', { ...left, color: COLORS.textDim });
    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(
      this,
      hint,
      () =>
        `${input.label('confirm')}/клик — посадить   ${input.label('back')} — закрыть   ` +
        'семена — из сейфа и инвентаря',
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
    });
    this.render();
  }

  update(): void {
    if (input.justPressed('back') || input.justPressed('inventory')) {
      input.consume('back', 'inventory', 'pause', 'interact');
      this.scene.stop();
      return;
    }
    const n = this.crops.length;
    if (input.justPressed('moveUp')) this.cursor = (this.cursor - 1 + n) % n;
    if (input.justPressed('moveDown')) this.cursor = (this.cursor + 1) % n;
    if (input.justPressed('confirm')) this.pick();
    this.render();
  }

  private seeds(crop: CropKind): number {
    return countIn([session.safe, session.inventory], CROPS[crop].seed);
  }

  private pick(): void {
    const crop = this.crops[this.cursor];
    if (!crop) return;
    if (this.seeds(crop) === 0) {
      this.status.setText(`Нет: ${item(CROPS[crop].seed).name}`);
      return;
    }
    // Закрываемся до посадки: E/Enter этого кадра не должен сработать в сцене дома.
    input.consume('confirm', 'interact', 'takeAll');
    this.scene.stop();
    this.data_.onPick(crop);
  }

  private render(): void {
    this.g.clear();
    this.crops.forEach((crop, i) => {
      const row = this.rows[i];
      if (!row) return;
      const cfg = CROPS[crop];
      const have = this.seeds(crop);
      const selected = i === this.cursor;
      if (selected)
        this.g.fillStyle(COLORS.swingHeavy, 0.15).fillRect(LIST_X, LIST_Y + i * ROW - 7, 300, 14);
      row
        .setText(
          `${cfg.name} (${have}) · ${Math.round(cfg.growMs / 60_000)} мин · ` +
            `${item(cfg.produce).name.toLowerCase()} ${cfg.yield[0]}–${cfg.yield[1]}`,
        )
        .setColor(have > 0 ? (selected ? COLORS.accent : COLORS.text) : COLORS.textDim);
    });
  }
}
