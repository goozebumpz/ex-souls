import { BUFFS } from '@ex-souls/shared/food/FoodBuff.ts';
import { type ItemId, item } from '@ex-souls/shared/items/catalog.ts';
import { SPELLS, type SpellId, spellEffect } from '@ex-souls/shared/magic/spells.ts';
import Phaser from 'phaser';
import { COMBAT } from '../combat/config.ts';
import { type HitOutcome, PlayerCombat, type Swing } from '../combat/PlayerCombat.ts';
import { COLORS, DEBUG, MAX_FRAME_MS, PLAYER_SPEED } from '../config.ts';
import type { Action } from '../input/index.ts';
import { input } from '../input/index.ts';
import { RuneCaster } from '../magic/RuneCaster.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { floatText } from '../ui/floatText.ts';
import type { Vector } from './movement.ts';

/** Событие сцены: заражение пересекло порог (аргумент — текст сообщения). */
export const INFECTION_THRESHOLD_EVENT = 'infection-threshold';

/** Размер плейсхолдера игрока, px. */
const PLAYER_SIZE = 12;
/** Полуугол сектора, которым рисуется взмах, рад. */
const SWING_HALF_ANGLE = 0.9;
const HURT_FLASH_MS = 120;

function normalize(v: Vector): Vector | null {
  const length = Math.hypot(v.x, v.y);
  return length < 1e-6 ? null : { x: v.x / length, y: v.y / length };
}

const OUTCOME_TEXT: Partial<Record<HitOutcome, { text: string; color: string }>> = {
  parried: { text: 'Парирование!', color: COLORS.accent },
  blocked: { text: 'блок', color: COLORS.textDim },
  guardBroken: { text: 'блок пробит', color: COLORS.text },
  evaded: { text: 'уклонение', color: COLORS.textDim },
  warded: { text: 'оберег', color: COLORS.manaText },
};

/** Игрок: блок-плейсхолдер с top-down движением, боем, стаминой и HP. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  /** Последнее ненулевое направление движения. */
  facing: Vector = { x: 0, y: 1 };
  readonly combat = new PlayerCombat();
  private readonly fx: Phaser.GameObjects.Graphics;
  /** Стамина кончилась на бегу — бег недоступен, пока не отпустят кнопку. */
  private runLocked = false;
  private hurtMs = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'block');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setTint(COLORS.player).setDisplaySize(PLAYER_SIZE, PLAYER_SIZE).setDepth(10);
    this.setCollideWorldBounds(true);
    this.fx = scene.add.graphics().setDepth(9);
  }

  get stamina() {
    return this.combat.stamina;
  }

  get health() {
    return this.combat.health;
  }

  isAlive(): boolean {
    return !this.health.dead;
  }

  /** Вызывать из update() сцены. */
  tick(deltaMs: number): void {
    const dt = Math.min(deltaMs, MAX_FRAME_MS);
    if (this.health.dead) {
      this.setVelocity(0, 0);
      this.fx.clear();
      this.setTint(COLORS.corpse).setAlpha(0.6);
      return;
    }
    // Открыто окно — персонаж стоит и не реагирует на ввод (мир при этом не на паузе).
    const controls = !session.modalOpen;
    const held = (a: Action) => controls && input.isDown(a);
    const pressed = (a: Action) => controls && input.justPressed(a);
    const move = controls ? input.move() : { x: 0, y: 0 };
    const moveDir = normalize(move);
    if (moveDir) this.facing = moveDir;

    const { equipment } = session;
    this.combat.weaponDamage = equipment.weaponDamage ?? COMBAT.light.damage;
    this.combat.armorReduction = equipment.armorReduction;

    this.combat.update(dt, {
      attackDown: held('attack'),
      rollPressed: pressed('roll'),
      blockDown: held('block'),
      aim: this.aimDirection(moveDir),
      rollDir: moveDir ?? this.facing,
    });
    if (controls) {
      this.handleQuickSlots(pressed);
      this.handleRunes(pressed);
    }

    const roll = this.combat.rollVelocity;
    if (roll) {
      this.setVelocity(roll.x, roll.y);
    } else {
      const speed = this.moveSpeed(moveDir !== null && controls, dt);
      this.setVelocity(move.x * speed, move.y * speed);
    }
    this.applyInfection(dt);
    this.hurtMs = Math.max(0, this.hurtMs - dt);
    this.drawState();
  }

  /** Удар по игроку от атакующего в точке `from`; пропущенный удар заражённого добавляет заражение. */
  receiveHit(damage: number, from: { x: number; y: number }, infection = 0): HitOutcome {
    const toAttacker = normalize({ x: from.x - this.x, y: from.y - this.y }) ?? this.facing;
    const before = this.health.current;
    const outcome = this.combat.receiveHit(damage, toAttacker);
    if (outcome === 'hit' || outcome === 'guardBroken') {
      this.hurtMs = HURT_FLASH_MS;
      // Показываем урон после брони.
      floatText(this.scene, this.x, this.y - 12, `-${Math.round(before - this.health.current)}`, {
        color: COLORS.text,
      });
      if (infection > 0) this.infect(infection);
    }
    const label = OUTCOME_TEXT[outcome];
    if (label) floatText(this.scene, this.x, this.y - 20, label.text, { color: label.color });
    return outcome;
  }

  /** 1–4 — использовать слот; геймпад: Y — следующий слот, X — использовать выбранный. */
  private handleQuickSlots(pressed: (a: Action) => boolean): void {
    const { quick } = session;
    const direct = (['quick1', 'quick2', 'quick3', 'quick4'] as const).findIndex((a) => pressed(a));
    if (direct !== -1) {
      quick.selected = direct;
      this.useQuickSlot(direct);
    }
    if (pressed('cycleQuick')) quick.cycle();
    if (pressed('useQuick')) this.useQuickSlot(quick.selected);
  }

  private useQuickSlot(index: number): void {
    const id = session.quick.slots[index];
    if (!id) return;
    if (session.inventory.count(id) === 0) {
      floatText(this.scene, this.x, this.y - 16, 'закончилось', { color: COLORS.textDim });
      return;
    }
    this.useItem(id);
  }

  /** Откаты рун: время сцены, поэтому на паузе откат не идёт. */
  private readonly runeCaster = new RuneCaster();

  /** Доля оставшегося отката руны в слоте 0…1 — для HUD. */
  runeCooldown(slot: number): number {
    return this.runeCaster.cooldownRatio(
      slot,
      session.equipment.spellIn(slot),
      this.scene.time.now,
    );
  }

  /** Q/C (RT/RS) — заклинание руны из слота (PRD §8). */
  private handleRunes(pressed: (a: Action) => boolean): void {
    if (pressed('rune1')) this.castRune(0);
    if (pressed('rune2')) this.castRune(1);
  }

  private castRune(slot: number): void {
    const spell = session.equipment.spellIn(slot);
    const check = this.runeCaster.check(slot, spell, session.mana.current, this.scene.time.now);
    if (!check.ok) {
      const text =
        check.reason === 'empty'
          ? `слот руны ${slot + 1} пуст`
          : check.reason === 'cooldown'
            ? `откат ${Math.ceil(check.msLeft / 1000)} с`
            : 'мало маны';
      floatText(this.scene, this.x, this.y - 16, text, { color: COLORS.textDim });
      return;
    }
    // Бесполезный каст не тратит ману и откат.
    const useless = spellUselessReason(check.spell, this.health.current >= this.health.max);
    if (useless) {
      floatText(this.scene, this.x, this.y - 16, useless, { color: COLORS.textDim });
      return;
    }
    // Каст — как питьё: персонаж занят, перекат и удар недоступны; мана тратится по завершении.
    // Ранг запоминаем на старте каста: сила — у той руны, что была в слоте.
    const rank = session.equipment.runeRank(slot);
    this.combat.startUse(SPELLS[check.spell].castMs, () =>
      this.applySpell(slot, check.spell, rank),
    );
  }

  private applySpell(slot: number, spell: SpellId, rank: number): void {
    const cfg = SPELLS[spell];
    const effect = spellEffect(spell, rank);
    const now = this.scene.time.now;
    if (!this.runeCaster.check(slot, spell, session.mana.current, now).ok) return;
    session.mana.add(-cfg.manaCost);
    this.runeCaster.startCooldown(slot, spell, now);
    // Вспышка руны.
    const ring = this.scene.add.circle(this.x, this.y, 6).setStrokeStyle(2, cfg.color).setDepth(20);
    this.scene.tweens.add({
      targets: ring,
      scale: 3,
      alpha: 0,
      duration: 400,
      onComplete: () => ring.destroy(),
    });
    switch (effect.kind) {
      case 'cureInfection': {
        const before = session.infection.current;
        session.infection.reduce(effect.amount);
        const cured = Math.round(before - session.infection.current);
        floatText(this.scene, this.x, this.y - 12, cured > 0 ? `−${cured} Тлен` : 'Тлена нет', {
          color: COLORS.heal,
        });
        return;
      }
      case 'heal': {
        const before = this.health.current;
        this.health.heal(effect.amount);
        const healed = Math.round(this.health.current - before);
        floatText(this.scene, this.x, this.y - 12, `+${healed}`, { color: COLORS.heal });
        return;
      }
      case 'ward':
        this.combat.applyWard(effect.amount, effect.durationMs);
        floatText(this.scene, this.x, this.y - 12, 'оберег', { color: COLORS.manaText });
        return;
    }
  }

  /** Действие с кольцом прогресса (добыча ресурса): то же состояние, что и питьё отвара. */
  startAction(durationMs: number, onDone: () => void): boolean {
    return this.combat.startUse(durationMs, onDone);
  }

  /** Начать использование расходника (из быстрого слота или инвентаря). false — сейчас нельзя. */
  useItem(id: ItemId): boolean {
    const def = item(id);
    if (def.kind !== 'consumable' || session.inventory.count(id) === 0) return false;
    const blocked = useBlockReason(id);
    if (blocked) {
      floatText(this.scene, this.x, this.y - 16, blocked, { color: COLORS.textDim });
      return false;
    }
    return this.combat.startUse(def.useMs, () => this.applyConsumable(id));
  }

  /** Эффект расходника. Предмет тратится только при успешном использовании. */
  private applyConsumable(id: ItemId): void {
    const def = item(id);
    if (def.kind !== 'consumable' || session.inventory.remove(id, 1) === 0) return;
    const { effect } = def;
    switch (effect.kind) {
      case 'heal': {
        const before = this.health.current;
        this.health.heal(effect.amount);
        const healed = Math.round(this.health.current - before);
        floatText(this.scene, this.x, this.y - 12, `+${healed}`, { color: COLORS.heal });
        return;
      }
      case 'cureInfection': {
        const before = session.infection.current;
        session.infection.reduce(effect.amount);
        const cured = Math.round(before - session.infection.current);
        floatText(this.scene, this.x, this.y - 12, cured > 0 ? `−${cured} Тлен` : 'Тлена нет', {
          color: COLORS.heal,
        });
        return;
      }
      case 'restoreMana': {
        const before = session.mana.current;
        session.mana.add(effect.amount);
        const gained = Math.round(session.mana.current - before);
        floatText(this.scene, this.x, this.y - 12, `+${gained} маны`, { color: COLORS.manaText });
        return;
      }
      case 'food': {
        const now = clock.now();
        const before = session.energy.current(now);
        session.energy.add(effect.energy, now);
        const gained = session.energy.current(now) - before;
        if (effect.buff) session.foodBuff.apply(effect.buff.kind, effect.buff.durationMs, now);
        const buffText = effect.buff ? ` · ${BUFFS[effect.buff.kind].name}` : '';
        floatText(this.scene, this.x, this.y - 12, `+${gained} энергии${buffText}`, {
          color: COLORS.accent,
        });
        session.persist();
        return;
      }
    }
  }

  /** Эффекты порогов заражения (PRD §5.1): выносливость, максимум HP, урон на 100%. */
  private applyInfection(dt: number): void {
    const { infection } = session;
    this.health.setMaxMultiplier(infection.maxHpMultiplier);
    this.stamina.update(
      dt,
      infection.staminaRegenMultiplier * session.foodBuff.staminaMultiplier(clock.now()),
    );
    if (infection.damagePerSec > 0) this.health.damage((infection.damagePerSec * dt) / 1000);
  }

  /** Добавить заражение; о новом пороге сообщает сцене (она покажет сообщение). */
  infect(amount: number): void {
    const crossed = session.infection.add(amount);
    floatText(this.scene, this.x + 8, this.y - 20, `+${Math.round(amount)} Тлен`, {
      color: COLORS.infectionText,
    });
    if (crossed) this.scene.events.emit(INFECTION_THRESHOLD_EVENT, crossed);
  }

  /** Хитбокс удара: круг перед игроком. */
  hitCircle(swing: Swing): Phaser.Geom.Circle {
    return new Phaser.Geom.Circle(
      this.x + swing.dir.x * swing.reach,
      this.y + swing.dir.y * swing.reach,
      swing.radius,
    );
  }

  /** Ходьба или бег (бег тратит стамину; кончилась — ходьба до отпускания кнопки). */
  private moveSpeed(moving: boolean, dt: number): number {
    const runHeld = input.isDown('run');
    if (!runHeld) this.runLocked = false;
    const wantsRun = runHeld && moving && !this.runLocked && this.combat.canRun;
    if (wantsRun) {
      if (this.stamina.drain(COMBAT.cost.runPerSec, dt)) return COMBAT.player.runSpeed;
      this.runLocked = true;
    }
    return PLAYER_SPEED * this.combat.moveMultiplier;
  }

  /** Мышь — к курсору; геймпад — правый стик, иначе направление движения. */
  private aimDirection(moveDir: Vector | null): Vector {
    if (input.activeDevice === 'gamepad') {
      return normalize(input.aimStick() ?? { x: 0, y: 0 }) ?? moveDir ?? this.facing;
    }
    const pointer = this.scene.input.activePointer;
    const world = pointer.positionToCamera(this.scene.cameras.main) as Phaser.Math.Vector2;
    return normalize({ x: world.x - this.x, y: world.y - this.y }) ?? this.facing;
  }

  private drawState(): void {
    const s = this.combat.state;
    this.fx.clear();
    this.setAlpha(1).setTint(this.hurtMs > 0 ? COLORS.playerHurt : COLORS.player);
    // После воскрешения — мерцание, пока действует неуязвимость.
    if (this.combat.graceMs > 0) this.setAlpha(Math.floor(this.combat.graceMs / 120) % 2 ? 0.4 : 1);
    // Оберег — круг вокруг персонажа; тускнеет по мере того, как поглощает урон.
    const ward = this.combat.ward;
    if (ward) {
      this.fx.lineStyle(1, COLORS.shield, 0.3 + 0.6 * (ward.amount / ward.maxAmount));
      this.fx.strokeCircle(this.x, this.y, 13);
    }

    switch (s.kind) {
      case 'roll':
        this.setAlpha(this.combat.invulnerable ? 0.4 : 0.75);
        return;
      case 'stagger':
        this.setTint(COLORS.playerHurt);
        return;
      case 'using': {
        // Кольцо использования предмета.
        const progress = this.combat.useProgress ?? 0;
        this.fx.lineStyle(2, COLORS.useRing, 0.9);
        this.fx.beginPath();
        this.fx.arc(this.x, this.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        this.fx.strokePath();
        return;
      }
      case 'blocking': {
        // Щит: дуга спереди; в окне парирования — яркая.
        const angle = Math.atan2(s.dir.y, s.dir.x);
        const parry = this.combat.parrying;
        this.fx.lineStyle(parry ? 3 : 2, parry ? COLORS.swingHeavy : COLORS.shield, 1);
        this.fx.beginPath();
        this.fx.arc(this.x, this.y, 10, angle - Math.PI / 2, angle + Math.PI / 2);
        this.fx.strokePath();
        return;
      }
      case 'charging': {
        // Кольцо заряда тяжёлой атаки.
        const charge = this.combat.chargeProgress ?? 0;
        this.fx.lineStyle(2, COLORS.swingHeavy, 0.9);
        this.fx.beginPath();
        this.fx.arc(this.x, this.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
        this.fx.strokePath();
        return;
      }
      case 'attack':
        break;
      default:
        return;
    }

    if (s.phase === 'windup') {
      this.setTint(COLORS.playerWindup);
      return;
    }
    if (s.phase !== 'active') return;

    const { swing } = s;
    const heavy = swing.kind === 'heavy';
    const angle = Math.atan2(swing.dir.y, swing.dir.x);
    this.fx.fillStyle(heavy ? COLORS.swingHeavy : COLORS.swingLight, heavy ? 0.5 : 0.35);
    this.fx.slice(
      this.x,
      this.y,
      swing.reach + swing.radius,
      angle - SWING_HALF_ANGLE,
      angle + SWING_HALF_ANGLE,
    );
    this.fx.fillPath();

    if (DEBUG) {
      const c = this.hitCircle(swing);
      this.fx.lineStyle(1, 0xff3030, 1).strokeCircle(c.x, c.y, c.radius);
    }
  }
}

/**
 * Почему расходник сейчас бесполезен (null — можно): еда без бафа при полной энергии
 * и настой маны при полной мане не тратятся.
 */
export function useBlockReason(id: ItemId): string | null {
  const def = item(id);
  if (def.kind !== 'consumable') return null;
  if (def.effect.kind === 'restoreMana') {
    return session.mana.current >= session.mana.max ? 'мана полная' : null;
  }
  if (def.effect.kind !== 'food' || def.effect.buff) return null;
  const { energy } = session;
  return energy.current(clock.now()) >= energy.max ? 'энергия полная' : null;
}

/** Почему заклинание сейчас ничего не даст (null — даст): очищение без Тлена, лечение при полном HP. */
function spellUselessReason(spell: SpellId, fullHp: boolean): string | null {
  const { effect } = SPELLS[spell];
  if (effect.kind === 'cureInfection' && session.infection.current <= 0) return 'Тлена нет';
  if (effect.kind === 'heal' && fullHp) return 'здоровье полное';
  return null;
}
