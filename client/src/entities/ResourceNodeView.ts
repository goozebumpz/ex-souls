import { RESOURCE_NODES, type ResourceKind } from '@ex-souls/shared/home/config.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { floatText } from '../ui/floatText.ts';
import { formatDuration } from '../ui/format.ts';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const SIZE = 14;

/** Что узлу нужно от сцены. */
export interface NodeContext {
  /** Начать добычу (действие игрока с кольцом прогресса); false — сейчас нельзя. */
  startGather(durationMs: number, onDone: () => void): boolean;
  toast(text: string): void;
  /** Не влезло в инвентарь — положить рядом на землю. */
  dropNear(x: number, y: number, itemId: string, count: number): void;
}

/** Узел ресурса на участке: добыча по E, восстановление по таймеру, общий суточный лимит. */
export class ResourceNodeView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly nodeId: string;
  private readonly kind: ResourceKind;
  private readonly ctx: NodeContext;
  private readonly detail: Phaser.GameObjects.Rectangle;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    nodeId: string,
    kind: ResourceKind,
    ctx: NodeContext,
  ) {
    super(scene, x, y, 'block');
    this.nodeId = nodeId;
    this.kind = kind;
    this.ctx = ctx;
    const cfg = RESOURCE_NODES[kind];
    this.setTint(cfg.color).setDisplaySize(SIZE, SIZE).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Деталь, по которой узлы различаются: крона, сколы камня, рыжие прожилки руды.
    this.detail = scene.add.rectangle(x, y - 3, SIZE - 6, 5, cfg.accent).setDepth(6);
    this.refresh();
  }

  actionPrompt(): ActionPrompt | null {
    const cfg = RESOURCE_NODES[this.kind];
    const block = session.home.blocked(this.nodeId, clock.now());
    if (!block) return { text: `добыть: ${cfg.name}`, actionable: true };
    if (block.kind === 'depleted') {
      return {
        text: `${cfg.name}: восстановится через ${formatDuration(block.msLeft)}`,
        actionable: false,
      };
    }
    return {
      text: `Сбор на сегодня окончен · сброс через ${formatDuration(block.msToReset)}`,
      actionable: false,
    };
  }

  act(): void {
    const cfg = RESOURCE_NODES[this.kind];
    const { home, inventory } = session;
    if (home.blocked(this.nodeId, clock.now())) return;
    if (inventory.spaceFor(cfg.item) === 0) {
      this.ctx.toast('Нет места в инвентаре');
      return;
    }
    this.ctx.startGather(cfg.gatherMs, () => {
      if (!home.harvest(this.nodeId, cfg.respawnMs, clock.now())) return;
      const [min, max] = cfg.yield;
      const amount = min + Math.floor(Math.random() * (max - min + 1));
      const left = inventory.add(cfg.item, amount);
      if (left > 0) this.ctx.dropNear(this.x, this.y + 12, cfg.item, left);
      floatText(this.scene, this.x, this.y - 14, `+${amount} ${item(cfg.item).name}`, {
        color: COLORS.heal,
      });
      session.persist();
      this.refresh();
    });
  }

  /** Истощённый узел тускнеет; восстановление проверяется каждый кадр. */
  refresh(): void {
    const ready = session.home.isReady(this.nodeId, clock.now());
    this.setAlpha(ready ? 1 : 0.35);
    this.detail.setAlpha(ready ? 1 : 0.2);
  }
}
