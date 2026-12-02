import type { Recipe } from '@ex-souls/shared/crafting/recipes.ts';
import { formatCost } from '@ex-souls/shared/crafting/recipes.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { checkCraft, countIn, craft } from '../crafting/craft.ts';
import { BUILDINGS, type BuildingKind } from '../home/buildings.ts';
import { input } from '../input/index.ts';
import { itemStats } from '../items/describe.ts';
import { session } from '../state/session.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const LIST_X = 16;
const LIST_Y = 44;
const ROW = 15;
const DETAIL_X = 200;
/** Сколько строк рецептов видно; длинный список прокручивается за курсором. */
const VISIBLE_ROWS = 12;
/** Цвет стрелок прокрутки — как приглушённый текст. */
const SCROLL_MARK = 0x7a7366;

export interface WorkbenchSceneData {
  title: string;
  recipes: Recipe[];
  /** Постройка-станок: её уровень — уровень рецептов; улучшается здесь же (U). */
  building: BuildingKind;
}

/**
 * Окно станка (верстак; позже — кухня, печь, алтарь): список рецептов, ингредиенты «есть/нужно», крафт.
 * Ингредиенты — сначала из сейфа, потом из инвентаря; результат — в инвентарь, нет места — в сейф.
 */
export class WorkbenchScene extends Phaser.Scene {
  private data_!: WorkbenchSceneData;
  private cursor = 0;
  /** Первый видимый рецепт. */
  private top = 0;
  private g!: Phaser.GameObjects.Graphics;
  private rows: Phaser.GameObjects.Text[] = [];
  private detailName!: Phaser.GameObjects.Text;
  private detailStats!: Phaser.GameObjects.Text;
  private ingredients!: Phaser.GameObjects.Text;
  private needLabel!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Workbench);
  }

  /** Уровень станка = уровень постройки. */
  private get tier(): number {
    return session.buildings.level(this.data_.building);
  }

  init(data: WorkbenchSceneData): void {
    this.data_ = data;
  }

  create(): void {
    session.modalOpen = true;
    this.cursor = 0;
    this.top = 0;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.96).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };

    addText(this, LIST_X, 14, this.data_.title, { ...left, size: 16 });
    this.levelText = addText(this, GAME_WIDTH - 16, 14, '', { originX: 1, color: COLORS.textDim })
      .setAlign('right')
      .setWordWrapWidth(260);
    addText(this, LIST_X, LIST_Y - 12, 'Рецепты', { ...left, color: COLORS.textDim });
    const visible = Math.min(VISIBLE_ROWS, this.data_.recipes.length);
    this.rows = Array.from({ length: visible }, (_, r) =>
      addText(this, LIST_X + 4, LIST_Y + r * ROW, '', left)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          // Первый клик выбирает, повторный — крафтит.
          const i = this.top + r;
          if (this.cursor === i) this.craftSelected();
          else this.cursor = i;
        }),
    );
    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
        const n = this.data_.recipes.length;
        this.cursor = Math.min(n - 1, Math.max(0, this.cursor + Math.sign(dy)));
      },
    );

    this.detailName = addText(this, DETAIL_X, LIST_Y, '', { ...left, size: 16 });
    this.detailStats = addText(this, DETAIL_X, LIST_Y + 12, '', { ...left, color: COLORS.accent })
      .setOrigin(0, 0)
      .setWordWrapWidth(GAME_WIDTH - DETAIL_X - 16);
    this.needLabel = addText(this, DETAIL_X, LIST_Y + 34, 'Нужно (есть / нужно):', {
      ...left,
      color: COLORS.textDim,
    });
    this.ingredients = addText(this, DETAIL_X, LIST_Y + 46, '', left)
      .setOrigin(0, 0)
      .setLineSpacing(3);
    this.status = addText(this, LIST_X, GAME_HEIGHT - 32, '', { ...left, color: COLORS.textDim });

    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(
      this,
      hint,
      () =>
        `${input.label('confirm')}/клик — создать   ${input.label('upgrade')} — улучшить   ` +
        `${input.label('back')} — закрыть   ресурсы — из сейфа и инвентаря`,
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
      session.persist();
    });
    this.render();
  }

  update(): void {
    if (input.justPressed('back') || input.justPressed('inventory')) {
      input.consume('back', 'inventory', 'pause', 'interact');
      this.scene.stop();
      return;
    }
    const n = this.data_.recipes.length;
    if (input.justPressed('moveUp')) this.cursor = (this.cursor - 1 + n) % n;
    if (input.justPressed('moveDown')) this.cursor = (this.cursor + 1) % n;
    if (input.justPressed('confirm')) this.craftSelected();
    if (input.justPressed('upgrade')) this.upgrade();
    this.render();
  }

  private upgrade(): void {
    const kind = this.data_.building;
    const check = session.buildings.check(kind, [session.safe, session.inventory]);
    if (!check.ok) {
      this.status.setText(
        check.reason === 'maxLevel'
          ? 'Максимальный уровень'
          : `Для улучшения не хватает: ${formatCost(check.missing, (id) => item(id).name)}`,
      );
      return;
    }
    session.upgradeBuilding(kind);
    this.status.setText(`${BUILDINGS[kind].name}: уровень ${this.tier}`);
  }

  private stores() {
    return {
      sources: [session.safe, session.inventory],
      outputs: [session.inventory, session.safe],
    };
  }

  private craftSelected(): void {
    const recipe = this.data_.recipes[this.cursor];
    if (!recipe) return;
    const { sources, outputs } = this.stores();
    const check = checkCraft(recipe, sources, outputs, this.tier);
    if (!check.ok) {
      this.status.setText(
        check.reason === 'tier'
          ? `Нужен станок уровня ${check.needTier}`
          : check.reason === 'noSpace'
            ? 'Некуда положить: освободите место в инвентаре или сейфе'
            : `Не хватает: ${check.missing.map((m) => `${item(m.item).name} ×${m.count}`).join(', ')}` +
              (check.missing.some((m) => session.equipment.runes.includes(m.item))
                ? ' (надетую руну снимите в инвентаре)'
                : ''),
      );
      return;
    }
    craft(recipe, sources, outputs, this.tier);
    const inInventory = session.inventory.count(recipe.output) > 0;
    this.status.setText(
      `Создано: ${item(recipe.output).name}${recipe.count > 1 ? ` ×${recipe.count}` : ''}` +
        (inInventory ? '' : ' (в сейфе)'),
    );
  }

  private render(): void {
    const { sources, outputs } = this.stores();
    const tier = this.tier;
    this.g.clear();
    const next = session.buildings.next(this.data_.building);
    this.levelText.setText(
      next
        ? `Уровень ${tier} → ${tier + 1}: ${next.effect}\nЦена: ${formatCost(next.cost, (id) => item(id).name)}`
        : `Уровень ${tier} (максимум)`,
    );
    const n = this.data_.recipes.length;
    const visible = this.rows.length;
    // Курсор всегда в видимом окне списка.
    this.top = Math.min(Math.max(this.top, this.cursor - visible + 1), this.cursor, n - visible);
    this.rows.forEach((row, r) => {
      const i = this.top + r;
      const recipe = this.data_.recipes[i];
      if (!recipe) return;
      const check = checkCraft(recipe, sources, outputs, tier);
      const selected = i === this.cursor;
      if (selected)
        this.g.fillStyle(COLORS.swingHeavy, 0.15).fillRect(LIST_X, LIST_Y + r * ROW - 7, 170, 14);
      const lock = recipe.tier > tier ? `  [ур. ${recipe.tier}]` : '';
      row
        .setText(`${item(recipe.output).name}${lock}`)
        .setColor(check.ok ? (selected ? COLORS.accent : COLORS.text) : COLORS.textDim);
    });

    // Есть ещё рецепты выше/ниже — треугольники у края списка.
    this.g.fillStyle(SCROLL_MARK, 1);
    const ax = LIST_X + 176;
    if (this.top > 0) this.g.fillTriangle(ax - 4, LIST_Y - 4, ax + 4, LIST_Y - 4, ax, LIST_Y - 9);
    const bottom = LIST_Y + (visible - 1) * ROW + 4;
    if (this.top + visible < n) this.g.fillTriangle(ax - 4, bottom, ax + 4, bottom, ax, bottom + 5);

    const recipe = this.data_.recipes[this.cursor];
    if (!recipe) return;
    const def = item(recipe.output);
    this.detailName.setText(def.name + (recipe.count > 1 ? ` ×${recipe.count}` : ''));
    this.detailStats.setText(
      recipe.tier > tier ? `${itemStats(def)} · нужен станок ур. ${recipe.tier}` : itemStats(def),
    );
    // Свойства бывают в две строки (руны): «Нужно» — сразу под ними.
    const needY = this.detailStats.y + this.detailStats.height + 12;
    this.needLabel.setY(needY);
    this.ingredients.setY(needY + 12);
    this.ingredients.setText(
      recipe.ingredients
        .map((ing) => {
          const have = countIn(sources, ing.item);
          return `${have >= ing.count ? '✓' : '✗'} ${item(ing.item).name}  ${have} / ${ing.count}`;
        })
        .join('\n'),
    );
  }
}
