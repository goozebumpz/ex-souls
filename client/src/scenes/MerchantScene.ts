import { type ItemId, item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { countIn } from '../crafting/craft.ts';
import { input } from '../input/index.ts';
import { itemStats } from '../items/describe.ts';
import {
  type Good,
  MERCHANTS,
  type MerchantId,
  SELL_PRICES,
  sellable,
} from '../merchant/Merchant.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { formatDuration } from '../ui/format.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const LIST_X = 16;
const LIST_Y = 52;
const ROW = 14;
const VISIBLE_ROWS = 11;
const DETAIL_X = 220;

type Tab = 'buy' | 'sell';

interface Row {
  id: ItemId;
  good?: Good;
  count?: number;
}

/**
 * Торговля со Старым Бреном (PRD §10): покупка с дневными лимитами, продажа с дневным потолком
 * выручки. Покупка — в инвентарь, нет места — в сейф; продажа — из инвентаря, потом из сейфа.
 */
export class MerchantScene extends Phaser.Scene {
  private merchant: MerchantId = 'bren';
  private tab: Tab = 'buy';
  private cursor = 0;
  private top = 0;
  private g!: Phaser.GameObjects.Graphics;
  private tabs!: Record<Tab, Phaser.GameObjects.Text>;
  private rows: Phaser.GameObjects.Text[] = [];
  private coinsText!: Phaser.GameObjects.Text;
  private detailName!: Phaser.GameObjects.Text;
  private detail!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Merchant);
  }

  init(data: { merchant?: MerchantId } = {}): void {
    this.merchant = data.merchant ?? 'bren';
  }

  create(): void {
    session.modalOpen = true;
    this.tab = 'buy';
    this.cursor = 0;
    this.top = 0;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.96).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };
    const info = MERCHANTS[this.merchant];
    addText(this, LIST_X, 14, info.name, { ...left, size: 16 });
    this.status = addText(this, LIST_X, GAME_HEIGHT - 30, '', { ...left, color: COLORS.textDim })
      .setWordWrapWidth(GAME_WIDTH - 32)
      .setOrigin(0, 0.5);
    this.coinsText = addText(this, GAME_WIDTH - 16, 14, '', { originX: 1, color: COLORS.accent });
    const tab = (x: number, t: Tab, label: string) =>
      addText(this, x, LIST_Y - 20, label, left)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.switchTab(t));
    this.tabs = { buy: tab(LIST_X, 'buy', 'Купить'), sell: tab(LIST_X + 70, 'sell', 'Продать') };
    this.rows = Array.from({ length: VISIBLE_ROWS }, (_, r) =>
      addText(this, LIST_X + 4, LIST_Y + r * ROW, '', left)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          const i = this.top + r;
          if (this.cursor === i) this.trade();
          else this.cursor = i;
        }),
    );
    this.detailName = addText(this, DETAIL_X, LIST_Y - 6, '', { ...left, size: 16 });
    this.detail = addText(this, DETAIL_X, LIST_Y + 8, '', left)
      .setOrigin(0, 0)
      .setLineSpacing(3)
      .setWordWrapWidth(GAME_WIDTH - DETAIL_X - 16);
    this.status.setText(`«${info.greeting}»`);
    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(
      this,
      hint,
      () =>
        `${input.label('confirm')}/клик — ${this.tab === 'buy' ? 'купить' : 'продать'} 1   ` +
        `${input.label('moveLeft')}/${input.label('moveRight')} — купить/продать   ${input.label('back')} — уйти`,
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
    if (input.justPressed('moveLeft')) this.switchTab('buy');
    if (input.justPressed('moveRight')) this.switchTab('sell');
    const n = this.list().length;
    if (n > 0) {
      if (input.justPressed('moveUp')) this.cursor = (this.cursor - 1 + n) % n;
      if (input.justPressed('moveDown')) this.cursor = (this.cursor + 1) % n;
    }
    if (input.justPressed('confirm')) this.trade();
    this.render();
  }

  private switchTab(tab: Tab): void {
    if (this.tab === tab) return;
    this.tab = tab;
    this.cursor = 0;
    this.top = 0;
    this.status.setText('');
  }

  private list(): Row[] {
    if (this.tab === 'buy')
      return MERCHANTS[this.merchant].goods.map((good) => ({ id: good.item, good }));
    return sellable([session.inventory, session.safe]).map((s) => ({ id: s.id, count: s.count }));
  }

  private trade(): void {
    const row = this.list()[this.cursor];
    if (!row) return;
    const now = clock.now();
    const name = item(row.id).name;
    if (row.good) {
      const outputs = [session.inventory, session.safe];
      const check = session.merchant.checkBuy(row.good, session.coins, outputs, now, this.merchant);
      if (!check.ok) {
        this.status.setText(
          check.reason === 'coins'
            ? `Не хватает монет: нужно ${check.need}, есть ${session.coins}`
            : check.reason === 'limit'
              ? this.merchant === 'bren'
                ? `На сегодня всё. Новый товар через ${formatDuration(session.home.msToDailyReset(now))}`
                : 'Этого больше нет'
              : 'Некуда положить: освободите место в инвентаре или сейфе',
        );
        return;
      }
      session.coins -= session.merchant.buy(row.good, session.coins, outputs, now, this.merchant);
      const inSafe = session.inventory.count(row.id) === 0;
      this.status.setText(`Куплено: ${name}${inSafe ? ' (в сейфе)' : ''}`);
      return;
    }
    const sources = [session.inventory, session.safe];
    const check = session.merchant.checkSell(row.id, sources, now);
    if (!check.ok) {
      this.status.setText(
        check.reason === 'cap'
          ? `Брен больше не берёт сегодня: монеты кончились. Через ${formatDuration(session.home.msToDailyReset(now))}`
          : 'Это Брен не купит',
      );
      return;
    }
    session.coins += session.merchant.sell(row.id, sources, now);
    this.status.setText(`Продано: ${name} за ${check.coins}`);
  }

  private render(): void {
    const now = clock.now();
    this.coinsText.setText(`Монеты: ${session.coins}`);
    for (const t of ['buy', 'sell'] as const)
      this.tabs[t].setColor(t === this.tab ? COLORS.accent : COLORS.textDim);
    const list = this.list();
    this.cursor = Math.min(this.cursor, Math.max(0, list.length - 1));
    const visible = this.rows.length;
    this.top = Math.max(0, Math.min(Math.max(this.top, this.cursor - visible + 1), this.cursor));
    this.g.clear();
    this.rows.forEach((text, r) => {
      const row = list[this.top + r];
      if (!row) {
        text.setText('');
        return;
      }
      const selected = this.top + r === this.cursor;
      if (selected)
        this.g.fillStyle(COLORS.swingHeavy, 0.15).fillRect(LIST_X, LIST_Y + r * ROW - 7, 190, 13);
      const name = item(row.id).name;
      if (row.good) {
        const left = session.merchant.leftToday(row.good, now, this.merchant);
        const can = left > 0 && session.coins >= row.good.price;
        text
          .setText(`${name}  ${row.good.price}`)
          .setColor(can ? (selected ? COLORS.accent : COLORS.text) : COLORS.textDim);
      } else {
        text
          .setText(`${name} ×${row.count}  ${SELL_PRICES[row.id] ?? 0}`)
          .setColor(selected ? COLORS.accent : COLORS.text);
      }
    });

    const row = list[this.cursor];
    if (!row) {
      this.detailName.setText('');
      this.detail.setText(this.tab === 'sell' ? 'Продать нечего.' : '');
      return;
    }
    const def = item(row.id);
    this.detailName.setText(def.name);
    const lines = [itemStats(def), ''];
    if (row.good) {
      lines.push(`Цена: ${row.good.price}`);
      lines.push(
        `Сегодня ещё: ${session.merchant.leftToday(row.good, now, this.merchant)} из ${row.good.dailyLimit}`,
      );
      lines.push(`У тебя: ${countIn([session.inventory, session.safe], row.id)}`);
    } else {
      lines.push(`Брен даст: ${SELL_PRICES[row.id] ?? 0} за штуку`);
      lines.push(`Выручка сегодня: ещё до ${session.merchant.sellCapLeft(now)} монет`);
    }
    lines.push('', def.description);
    this.detail.setText(lines.join('\n'));
  }
}
