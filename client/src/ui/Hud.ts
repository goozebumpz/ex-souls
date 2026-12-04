import { ENERGY } from '@ex-souls/shared/energy/Energy.ts';
import { BUFFS } from '@ex-souls/shared/food/FoodBuff.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import { SPELLS } from '@ex-souls/shared/magic/spells.ts';
import { describeOmenEffects, OMENS, omenOf } from '@ex-souls/shared/omen/omens.ts';
import { describeStage } from '@ex-souls/shared/plague/stage.ts';
import { dayPhase, describePhase } from '@ex-souls/shared/time/dayNight.ts';
import type Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { formatDuration, formatLongDuration } from './format.ts';
import { TrailValue } from './TrailValue.ts';
import { addText } from './text.ts';

/** Полоска HP босса: вверху по центру. */
const BOSS_Y = 26;
const BOSS_WIDTH = 200;

/** home — дома (энергия, без заражения); sortie — вылазка (заражение, без энергии). */
export type HudMode = 'home' | 'sortie';

export interface HudVitals {
  /** baseMax — максимум без штрафов: «запертая» заражением часть рисуется отдельно. */
  health: { current: number; max: number; baseMax: number; ratio: number };
  stamina: { current: number; max: number; ratio: number };
  /** Доля оставшегося отката руны в слоте 0…1. */
  runeCooldown(slot: number): number;
}

const X = 8;
/** Пикселей полоски на единицу максимума: полоска растёт вместе с максимумом, как в souls. */
const PX_PER_UNIT = 0.8;
/** Ниже этой доли HP полоска пульсирует. */
const LOW_HP = 0.25;
/** Пороги заражения (PRD §5.1). */
const INFECTION_THRESHOLDS = [0.25, 0.5, 0.75];

const SLOT = 18;
const SLOT_GAP = 3;
const SLOTS_Y = GAME_HEIGHT - SLOT - 11;
/** X слота руны: после 4 быстрых слотов и зазора. */
const runeX = (i: number) => X + 4 * (SLOT + SLOT_GAP) + 6 + i * (SLOT + SLOT_GAP);
/** Сколько показывается название выбранного быстрого слота, мс. */
const SLOT_NAME_MS = 1800;

/**
 * HUD вылазки и дома: HP, стамина, мана, заражение (в вылазке), энергия (дома), быстрые слоты.
 * Рисуется поверх мира, не прокручивается с камерой.
 */
export class Hud {
  private readonly mode: HudMode;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly hpTrail = new TrailValue(1);
  private lastHp = 1;
  private elapsedMs = 0;
  private readonly slotGlyphs: Phaser.GameObjects.Text[];
  private readonly slotCounts: Phaser.GameObjects.Text[];
  private readonly slotName: Phaser.GameObjects.Text;
  private slotNameMs = 0;
  private lastSelected = -1;
  private lastSelectedItem: string | null = null;
  private readonly energyText: Phaser.GameObjects.Text | null;
  private readonly energyTimer: Phaser.GameObjects.Text | null;
  private readonly harvestText: Phaser.GameObjects.Text | null;
  private readonly plagueText: Phaser.GameObjects.Text | null;
  private readonly coinsText: Phaser.GameObjects.Text | null;
  /** Знамение дня (PRD §11) — дома, чтобы планировать вылазку. */
  private readonly omenText: Phaser.GameObjects.Text | null;
  /** Фаза дня (PRD §5.3): дома — для планирования вылазки, в вылазке — сколько до рассвета. */
  private readonly phaseText: Phaser.GameObjects.Text;
  /** Имя босса над его полоской HP (PRD §6). */
  private readonly bossName: Phaser.GameObjects.Text;
  private boss: { name: string; ratio: number } | null = null;
  private readonly toastText: Phaser.GameObjects.Text;
  private readonly buffText: Phaser.GameObjects.Text;
  private readonly runeGlyphs: Phaser.GameObjects.Text[];
  private readonly runeKeys: Phaser.GameObjects.Text[];

  constructor(scene: Phaser.Scene, mode: HudMode) {
    this.mode = mode;
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(100);
    const fixed = <T extends Phaser.GameObjects.Text>(t: T) => t.setScrollFactor(0).setDepth(101);

    const slotX = (i: number) => X + i * (SLOT + SLOT_GAP);
    this.slotGlyphs = session.quick.slots.map((_, i) =>
      fixed(addText(scene, slotX(i) + SLOT / 2, SLOTS_Y + SLOT / 2 - 1, '')),
    );
    this.slotCounts = session.quick.slots.map((_, i) =>
      // Количество — под ячейкой, чтобы не наезжать на значок.
      fixed(addText(scene, slotX(i) + SLOT / 2, SLOTS_Y + SLOT + 4, '')),
    );
    // Руны — справа от быстрых слотов, с отступом.
    this.runeGlyphs = session.equipment.runes.map((_, i) =>
      fixed(addText(scene, runeX(i) + SLOT / 2, SLOTS_Y + SLOT / 2 - 1, '')),
    );
    this.runeKeys = session.equipment.runes.map((_, i) =>
      fixed(addText(scene, runeX(i) + SLOT / 2, SLOTS_Y + SLOT + 4, '', { color: COLORS.textDim })),
    );
    this.slotName = fixed(addText(scene, X, SLOTS_Y - 7, '', { originX: 0, color: COLORS.accent }));

    this.energyText =
      mode === 'home'
        ? fixed(addText(scene, GAME_WIDTH - 8, 9, '', { originX: 1, color: COLORS.accent }))
        : null;
    this.energyTimer =
      mode === 'home'
        ? fixed(addText(scene, GAME_WIDTH - 8, 26, '', { originX: 1, color: COLORS.textDim }))
        : null;
    this.harvestText =
      mode === 'home'
        ? fixed(addText(scene, GAME_WIDTH - 8, 35, '', { originX: 1, color: COLORS.textDim }))
        : null;
    this.plagueText =
      mode === 'home'
        ? fixed(addText(scene, GAME_WIDTH - 8, 44, '', { originX: 1, color: COLORS.infectionText }))
        : null;
    this.coinsText =
      mode === 'home'
        ? fixed(addText(scene, GAME_WIDTH - 8, 62, '', { originX: 1, color: COLORS.accent }))
        : null;
    this.omenText =
      mode === 'home'
        ? fixed(addText(scene, GAME_WIDTH - 8, 71, '', { originX: 1, color: COLORS.textDim }))
        : null;
    this.phaseText = fixed(
      addText(scene, GAME_WIDTH - 8, mode === 'home' ? 53 : 9, '', {
        originX: 1,
        color: COLORS.textDim,
      }),
    );
    this.bossName = fixed(addText(scene, GAME_WIDTH / 2, BOSS_Y - 7, '', { color: COLORS.text }));
    // Баф от еды — под шкалами (в вылазке ниже заражения).
    this.buffText = fixed(
      addText(scene, X, mode === 'sortie' ? 36 : 30, '', { originX: 0, color: COLORS.accent }),
    );
    // Под правой колонкой HUD дома (последняя строка — знамение, y = 71).
    this.toastText = fixed(addText(scene, GAME_WIDTH / 2, 96, '', { hud: true }))
      .setWordWrapWidth(360)
      .setAlign('center')
      .setAlpha(0);
  }

  /** Сообщение по центру сверху: например, «не хватает энергии». */
  toast(text: string, ms = 3500): void {
    const t = this.toastText;
    t.scene.tweens.killTweensOf(t);
    t.setText(text).setAlpha(1);
    t.scene.tweens.add({ targets: t, alpha: 0, delay: ms, duration: 500 });
  }

  update(vitals: HudVitals, dtMs: number): void {
    this.elapsedMs += dtMs;
    const g = this.g;
    g.clear();

    // HP: хвост потерянного и пульс при низком здоровье.
    const hp = vitals.health;
    if (hp.ratio < this.lastHp) this.hpTrail.hit();
    this.lastHp = hp.ratio;
    const trail = this.hpTrail.update(hp.ratio, dtMs);
    const hpWidth = hp.max * PX_PER_UNIT;
    const baseWidth = hp.baseMax * PX_PER_UNIT;
    this.frame(8, baseWidth, 5);
    // Часть максимума, отнятая заражением.
    if (baseWidth > hpWidth)
      g.fillStyle(COLORS.hpLocked, 1).fillRect(X + hpWidth, 8, baseWidth - hpWidth, 5);
    g.fillStyle(COLORS.hpTrail, 0.8).fillRect(X, 8, hpWidth * trail, 5);
    const pulse =
      hp.ratio > 0 && hp.ratio < LOW_HP ? 0.55 + 0.45 * Math.sin(this.elapsedMs / 120) : 1;
    g.fillStyle(COLORS.hp, pulse).fillRect(X, 8, hpWidth * hp.ratio, 5);

    this.bar(15, vitals.stamina.max * PX_PER_UNIT, 3, COLORS.stamina, vitals.stamina.ratio);
    this.bar(20, session.mana.max * PX_PER_UNIT, 3, COLORS.mana, session.mana.ratio);

    if (this.mode === 'sortie') this.drawInfection(25);
    this.drawPhase();
    if (this.energyText) this.drawEnergy();
    const buff = session.foodBuff.active(clock.now());
    this.buffText.setText(buff ? `${BUFFS[buff.kind].name} · ${formatDuration(buff.msLeft)}` : '');
    this.drawQuickSlots(dtMs);
    this.drawBoss();
    this.drawRunes(vitals);
  }

  /** Слоты рун: значок, затемнение отката сверху вниз, тусклый — если не хватает маны. */
  private drawRunes(vitals: HudVitals): void {
    const { equipment, mana } = session;
    equipment.runes.forEach((id, i) => {
      const x = runeX(i);
      const spell = equipment.spellIn(i);
      this.g.fillStyle(COLORS.barBackground, 0.85).fillRect(x, SLOTS_Y, SLOT, SLOT);
      if (id && spell) {
        const affordable = mana.current >= SPELLS[spell].manaCost;
        this.g
          .fillStyle(item(id).color, affordable ? 1 : 0.3)
          .fillRect(x + 2, SLOTS_Y + 2, SLOT - 4, SLOT - 4);
        const cd = vitals.runeCooldown(i);
        if (cd > 0) {
          const h = Math.ceil((SLOT - 4) * cd);
          this.g.fillStyle(COLORS.background, 0.7).fillRect(x + 2, SLOTS_Y + 2, SLOT - 4, h);
        }
      }
      this.g.lineStyle(1, COLORS.mana, 1).strokeRect(x, SLOTS_Y, SLOT, SLOT);
      this.runeGlyphs[i]?.setText(id ? item(id).glyph : '').setAlpha(id ? 1 : 0.35);
      this.runeKeys[i]?.setText(input.label(i === 0 ? 'rune1' : 'rune2'));
    });
  }

  private drawInfection(y: number): void {
    const width = session.infection.max * PX_PER_UNIT;
    this.bar(y, width, 3, COLORS.infection, session.infection.ratio);
    // Отметки порогов: видно, сколько до следующего эффекта.
    this.g.fillStyle(COLORS.thresholdTick, 0.7);
    for (const t of INFECTION_THRESHOLDS) this.g.fillRect(X + width * t, y - 1, 1, 5);
  }

  /** Полоска босса вверху по центру; null — боя нет. */
  setBoss(boss: { name: string; ratio: number } | null): void {
    this.boss = boss;
  }

  private drawBoss(): void {
    const boss = this.boss;
    this.bossName.setText(boss?.name ?? '');
    if (!boss) return;
    const x = (GAME_WIDTH - BOSS_WIDTH) / 2;
    this.g.fillStyle(COLORS.barBackground, 0.85).fillRect(x - 1, BOSS_Y - 1, BOSS_WIDTH + 2, 5);
    this.g.fillStyle(COLORS.hp, 1).fillRect(x, BOSS_Y, BOSS_WIDTH * Math.max(0, boss.ratio), 3);
  }

  private drawPhase(): void {
    const now = clock.now();
    const night = dayPhase(now).night;
    this.phaseText
      .setText(describePhase(now, formatDuration))
      .setColor(night ? COLORS.manaText : COLORS.textDim);
  }

  private drawEnergy(): void {
    const { energy } = session;
    const now = clock.now();
    this.energyText?.setText(`Энергия ${energy.current(now)}/${energy.max}`);
    const toNext = energy.msToNext(now);
    this.energyTimer?.setText(toNext === null ? '' : `+1 через ${formatDuration(toNext)}`);
    const { home } = session;
    this.harvestText?.setText(
      `Сбор сегодня ${home.harvestsToday(now)}/${home.dailyLimit} · сброс через ${formatDuration(home.msToDailyReset(now))}`,
    );
    this.coinsText?.setText(`Монеты: ${session.coins}`);
    const omen = omenOf(now);
    this.omenText?.setText(`Знамение: ${OMENS[omen].name} — ${describeOmenEffects(omen)}`);
    this.plagueText?.setText(describeStage(now, formatLongDuration, session.plagueVictories));
    const width = 70;
    const x = GAME_WIDTH - 8 - width;
    this.g.fillStyle(COLORS.barBackground, 0.8).fillRect(x - 1, 16, width + 2, 4);
    this.g.fillStyle(COLORS.energy, 1).fillRect(x, 17, width * energy.ratio(now), 2);
  }

  private drawQuickSlots(dtMs: number): void {
    const { quick, inventory } = session;
    const selectedItem = quick.slots[quick.selected] ?? null;
    // Сменили слот или предмет в нём — ненадолго показываем название.
    if (quick.selected !== this.lastSelected || selectedItem !== this.lastSelectedItem) {
      this.lastSelected = quick.selected;
      this.lastSelectedItem = selectedItem;
      this.slotNameMs = selectedItem ? SLOT_NAME_MS : 0;
    }
    this.slotNameMs = Math.max(0, this.slotNameMs - dtMs);
    this.slotName
      .setText(selectedItem ? item(selectedItem).name : '')
      .setAlpha(Math.min(1, this.slotNameMs / 300));

    quick.slots.forEach((id, i) => {
      const x = X + i * (SLOT + SLOT_GAP);
      const count = id ? inventory.count(id) : 0;
      this.g.fillStyle(COLORS.barBackground, 0.85).fillRect(x, SLOTS_Y, SLOT, SLOT);
      if (id) {
        this.g
          .fillStyle(item(id).color, count > 0 ? 1 : 0.25)
          .fillRect(x + 2, SLOTS_Y + 2, SLOT - 4, SLOT - 4);
      }
      const selected = i === quick.selected;
      this.g
        .lineStyle(1, selected ? COLORS.swingHeavy : 0x3a3530, 1)
        .strokeRect(x, SLOTS_Y, SLOT, SLOT);
      this.slotGlyphs[i]?.setText(id ? item(id).glyph : String(i + 1)).setAlpha(id ? 1 : 0.35);
      this.slotCounts[i]?.setText(id ? String(count) : '');
    });
  }

  private frame(y: number, width: number, height: number): void {
    this.g.fillStyle(COLORS.barBackground, 0.8).fillRect(X - 1, y - 1, width + 2, height + 2);
  }

  private bar(y: number, width: number, height: number, color: number, ratio: number): void {
    this.frame(y, width, height);
    this.g.fillStyle(color, 1).fillRect(X, y, Math.round(width * Math.max(0, ratio)), height);
  }
}

/** Подсказка при нехватке энергии (PRD §3: что делать, а не просто «нельзя»). */
export function notEnoughEnergyText(
  cost: number,
  have: number,
  food: string | null = null,
): string {
  const missing = cost - have;
  const minutes = Math.ceil((missing * ENERGY.regenIntervalMs) / 60_000);
  const advice = food
    ? `В инвентаре есть еда (${food}) — поешьте`
    : 'Приготовьте еду на кухне, соберите урожай';
  return `Не хватает энергии: нужно ${cost}, есть ${have}.\n${advice} или подождите ~${minutes} мин.`;
}

/** Еда в инвентаре, которой можно поесть прямо сейчас (для подсказки при нехватке энергии). */
export function foodInInventory(): string | null {
  for (const stack of session.inventory.slots) {
    if (!stack) continue;
    const def = item(stack.id);
    if (def.kind === 'consumable' && def.effect.kind === 'food') return def.name;
  }
  return null;
}
