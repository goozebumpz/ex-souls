import type { Vector } from '../entities/movement.ts';
import { COMBAT } from './config.ts';
import { Health } from './Health.ts';
import { Stamina } from './Stamina.ts';

export type SwingKind = 'light' | 'heavy';

/** Один удар. Пока фаза active, его хитбокс бьёт каждую цель не больше одного раза. */
export interface Swing {
  id: number;
  kind: SwingKind;
  /** 1…3 для лёгких атак, 0 для тяжёлой. */
  comboStep: number;
  damage: number;
  /** Единичный вектор направления удара, фиксируется в начале удара. */
  dir: Vector;
  reach: number;
  radius: number;
  hitTargets: Set<unknown>;
}

export type AttackPhase = 'windup' | 'active' | 'recovery';

export type CombatState =
  | { kind: 'idle' }
  | { kind: 'pressing'; heldMs: number }
  | { kind: 'charging'; heldMs: number }
  | { kind: 'attack'; swing: Swing; phase: AttackPhase; phaseMs: number }
  | { kind: 'roll'; dir: Vector; elapsedMs: number }
  | { kind: 'rollRecovery'; elapsedMs: number }
  | { kind: 'blocking'; heldMs: number; dir: Vector; canParry: boolean }
  | { kind: 'stagger'; remainingMs: number }
  /** Использует предмет (отвар и т. п.): эффект — по окончании, удар по игроку прерывает. */
  | { kind: 'using'; elapsedMs: number; durationMs: number; onDone: () => void };

export interface CombatInput {
  /** Кнопка атаки зажата сейчас. */
  attackDown: boolean;
  /** Перекат нажат в этом кадре. */
  rollPressed: boolean;
  /** Кнопка блока зажата сейчас. */
  blockDown: boolean;
  /** Куда бить и куда держать щит (курсор / правый стик / движение). */
  aim: Vector;
  /** Куда катиться (движение, иначе взгляд). */
  rollDir: Vector;
}

/**
 * Чем закончился удар по игроку:
 * evaded — i-frames переката; parried — парирование (атакующий оглушён); blocked — принят на блок за стамину;
 * guardBroken — на блок не хватило стамины; hit — пропущен.
 */
/** warded — удар целиком поглотил оберег (руна, T-402): ни урона, ни оглушения, ни заражения. */
export type HitOutcome = 'evaded' | 'parried' | 'blocked' | 'guardBroken' | 'warded' | 'hit';

/** Оберег: поглощает урон (после брони), пока не кончится запас или время. */
export interface Ward {
  amount: number;
  maxAmount: number;
  remainingMs: number;
}

/**
 * Боевая машина состояний игрока: лёгкая атака с комбо, заряженная тяжёлая, перекат с i-frames,
 * блок с парированием, стамина и HP. Без Phaser: сцена передаёт время и ввод, читает состояние.
 */
export class PlayerCombat {
  state: CombatState = { kind: 'idle' };
  readonly stamina: Stamina;
  readonly health: Health;
  /** Базовый урон лёгкого удара — от экипированного оружия. */
  weaponDamage: number = COMBAT.light.damage;
  /** Доля урона, которую срезает броня (0…1). */
  armorReduction = 0;
  private prevAttackDown = false;
  /** Возраст отложенного нажатия, мс; null — нажатия нет. */
  private bufferedAttack: number | null = null;
  private bufferedRoll: number | null = null;
  private nextSwingId = 1;
  private msSinceBlock = Number.POSITIVE_INFINITY;
  /** Действующий оберег (null — нет). */
  ward: Ward | null = null;
  /** Неуязвимость после воскрешения талисманом (T-207), мс. */
  graceMs = 0;

  constructor(stamina = new Stamina(), health = new Health(COMBAT.player.hp)) {
    this.stamina = stamina;
    this.health = health;
  }

  update(dtMs: number, input: CombatInput): void {
    const attackPressed = input.attackDown && !this.prevAttackDown;
    this.prevAttackDown = input.attackDown;
    this.bufferedAttack = ageBuffer(this.bufferedAttack, dtMs, attackPressed);
    this.bufferedRoll = ageBuffer(this.bufferedRoll, dtMs, input.rollPressed);
    if (this.state.kind !== 'blocking') this.msSinceBlock += dtMs;
    this.graceMs = Math.max(0, this.graceMs - dtMs);
    if (this.ward) {
      this.ward.remainingMs -= dtMs;
      if (this.ward.remainingMs <= 0) this.ward = null;
    }

    const s = this.state;
    switch (s.kind) {
      case 'idle':
        if (this.tryRoll(input.rollDir)) return;
        if (input.blockDown) {
          this.startBlock(input.aim);
          return;
        }
        if (this.takeAttack()) {
          // Кнопка уже отпущена (короткий тап, отложенный во время переката) — сразу лёгкая атака.
          if (input.attackDown) this.state = { kind: 'pressing', heldMs: 0 };
          else this.startLight(1, input.aim);
        }
        return;

      case 'pressing': {
        if (this.tryRoll(input.rollDir)) return;
        const held = s.heldMs + dtMs;
        if (!input.attackDown) this.startLight(1, input.aim);
        else if (held >= COMBAT.holdThresholdMs) this.state = { kind: 'charging', heldMs: held };
        else s.heldMs = held;
        return;
      }

      case 'charging': {
        if (this.tryRoll(input.rollDir)) return;
        // Отпустил до конца заряда — удар отменяется.
        if (!input.attackDown) {
          this.state = { kind: 'idle' };
          return;
        }
        const held = s.heldMs + dtMs;
        if (held >= COMBAT.heavy.chargeMs) this.startHeavy(input.aim);
        else s.heldMs = held;
        return;
      }

      case 'attack':
        this.updateAttack(s, dtMs, input);
        return;

      case 'roll': {
        const elapsed = s.elapsedMs + dtMs;
        if (elapsed >= COMBAT.roll.durationMs) {
          this.state = { kind: 'rollRecovery', elapsedMs: elapsed - COMBAT.roll.durationMs };
        } else {
          s.elapsedMs = elapsed;
        }
        return;
      }

      case 'rollRecovery': {
        const elapsed = s.elapsedMs + dtMs;
        if (elapsed >= COMBAT.roll.recoveryMs) this.state = { kind: 'idle' };
        else s.elapsedMs = elapsed;
        return;
      }

      case 'blocking':
        if (this.tryRoll(input.rollDir)) return;
        if (!input.blockDown) {
          this.state = { kind: 'idle' };
          this.msSinceBlock = 0;
          return;
        }
        s.heldMs += dtMs;
        s.dir = input.aim;
        return;

      case 'stagger':
        s.remainingMs -= dtMs;
        if (s.remainingMs <= 0) this.state = { kind: 'idle' };
        return;

      case 'using':
        s.elapsedMs += dtMs;
        if (s.elapsedMs >= s.durationMs) {
          this.state = { kind: 'idle' };
          s.onDone();
        }
        return;
    }
  }

  /** Начать использование предмета. Только из свободного состояния; false — сейчас нельзя. */
  startUse(durationMs: number, onDone: () => void): boolean {
    if (this.state.kind !== 'idle' || this.health.dead) return false;
    this.state = { kind: 'using', elapsedMs: 0, durationMs, onDone };
    return true;
  }

  /** Прогресс использования 0…1 (null — ничего не использует). */
  get useProgress(): number | null {
    const s = this.state;
    return s.kind === 'using' ? Math.min(1, s.elapsedMs / s.durationMs) : null;
  }

  /**
   * Удар по игроку. `toAttacker` — единичный вектор от игрока к атакующему: блок держит только спереди (±90°).
   */
  receiveHit(damage: number, toAttacker: Vector): HitOutcome {
    if (this.health.dead) return 'hit';
    if (this.invulnerable) return 'evaded';

    const s = this.state;
    if (s.kind === 'blocking' && s.dir.x * toAttacker.x + s.dir.y * toAttacker.y > 0) {
      if (s.canParry && s.heldMs < COMBAT.block.parryWindowMs) return 'parried';
      if (this.stamina.current >= COMBAT.cost.blockPerHit) {
        this.stamina.trySpend(COMBAT.cost.blockPerHit);
        return 'blocked';
      }
      this.stamina.exhaust();
      return this.takeDamage(damage, COMBAT.stagger.guardBreakMs) ? 'guardBroken' : 'warded';
    }

    return this.takeDamage(damage, COMBAT.stagger.hitMs) ? 'hit' : 'warded';
  }

  /** Воскрешение (талисман, PRD §4): доля HP, свободное состояние, короткая неуязвимость. */
  revive(hpRatio: number, graceMs: number): void {
    this.health.current = Math.max(1, this.health.max * hpRatio);
    this.state = { kind: 'idle' };
    this.graceMs = graceMs;
  }

  /** Наложить оберег: новый заменяет прежний. */
  applyWard(amount: number, durationMs: number): void {
    this.ward = { amount, maxAmount: amount, remainingMs: durationMs };
  }

  /** Удар, хитбокс которого сейчас активен. */
  get activeSwing(): Swing | null {
    const s = this.state;
    return s.kind === 'attack' && s.phase === 'active' ? s.swing : null;
  }

  get invulnerable(): boolean {
    const s = this.state;
    if (this.graceMs > 0) return true;
    return s.kind === 'roll' && s.elapsedMs < COMBAT.roll.iframesMs;
  }

  /** Сейчас идёт окно парирования. */
  get parrying(): boolean {
    const s = this.state;
    return s.kind === 'blocking' && s.canParry && s.heldMs < COMBAT.block.parryWindowMs;
  }

  /** Можно ли сейчас бежать (бег — только в свободном состоянии). */
  get canRun(): boolean {
    return this.state.kind === 'idle' || this.state.kind === 'pressing';
  }

  /** Скорость переката, если игрок катится (движение тогда задаётся им, а не вводом). */
  get rollVelocity(): Vector | null {
    const s = this.state;
    if (s.kind !== 'roll') return null;
    return { x: s.dir.x * COMBAT.roll.speed, y: s.dir.y * COMBAT.roll.speed };
  }

  /** Множитель скорости ходьбы в текущем состоянии. */
  get moveMultiplier(): number {
    const m = COMBAT.moveMultiplier;
    const s = this.state;
    switch (s.kind) {
      case 'charging':
        return m.charging;
      case 'attack':
        return s.phase === 'recovery' ? m.attackRecovery : m.attackCommitted;
      case 'rollRecovery':
        return m.rollRecovery;
      case 'blocking':
        return m.blocking;
      case 'using':
        return m.using;
      case 'roll':
      case 'stagger':
        return 0;
      default:
        return 1;
    }
  }

  /** Прогресс заряда тяжёлой атаки 0…1 (null — не заряжаем). */
  get chargeProgress(): number | null {
    const s = this.state;
    return s.kind === 'charging' ? Math.min(1, s.heldMs / COMBAT.heavy.chargeMs) : null;
  }

  private updateAttack(
    s: Extract<CombatState, { kind: 'attack' }>,
    dtMs: number,
    input: CombatInput,
  ): void {
    s.phaseMs += dtMs;
    // Переходим по фазам, перенося остаток времени (большой dt может перескочить фазу).
    for (;;) {
      const duration = phaseDuration(s.swing, s.phase);
      if (s.phaseMs < duration) break;
      s.phaseMs -= duration;
      if (s.phase === 'windup') s.phase = 'active';
      else if (s.phase === 'active') s.phase = 'recovery';
      else {
        this.state = { kind: 'idle' };
        // Комбо не продолжили — следующее нажатие начнёт его заново.
        this.update(0, { ...input, rollPressed: false });
        return;
      }
    }

    if (s.phase !== 'recovery') return;
    if (this.tryRoll(input.rollDir)) return;
    if (input.blockDown) {
      this.startBlock(input.aim);
      return;
    }
    const { kind, comboStep } = s.swing;
    if (kind === 'light' && comboStep < COMBAT.light.comboMultipliers.length && this.takeAttack()) {
      this.startLight(comboStep + 1, input.aim);
    }
  }

  private startLight(step: number, aim: Vector): void {
    if (!this.stamina.trySpend(COMBAT.cost.light)) {
      this.state = { kind: 'idle' };
      return;
    }
    const l = COMBAT.light;
    const multiplier = l.comboMultipliers[step - 1] ?? 1;
    this.startSwing(
      'light',
      step,
      this.weaponDamage * multiplier,
      aim,
      l.reach,
      l.radius,
      'windup',
    );
  }

  private startHeavy(aim: Vector): void {
    if (!this.stamina.trySpend(COMBAT.cost.heavy)) {
      this.state = { kind: 'idle' };
      return;
    }
    const h = COMBAT.heavy;
    const damage = this.weaponDamage * h.damageMultiplier;
    // Заряд и был замахом — удар сразу активен.
    this.startSwing('heavy', 0, damage, aim, h.reach, h.radius, 'active');
  }

  private startSwing(
    kind: SwingKind,
    comboStep: number,
    damage: number,
    dir: Vector,
    reach: number,
    radius: number,
    phase: AttackPhase,
  ): void {
    const swing: Swing = {
      id: this.nextSwingId++,
      kind,
      comboStep,
      damage,
      dir,
      reach,
      radius,
      hitTargets: new Set(),
    };
    this.state = { kind: 'attack', swing, phase, phaseMs: 0 };
  }

  /** Перекат, если он запрошен и хватает стамины. */
  private tryRoll(dir: Vector): boolean {
    if (this.bufferedRoll === null || !this.stamina.canAct) return false;
    this.bufferedRoll = null;
    this.stamina.trySpend(COMBAT.cost.roll);
    this.bufferedAttack = null;
    this.state = { kind: 'roll', dir, elapsedMs: 0 };
    return true;
  }

  private startBlock(dir: Vector): void {
    const canParry = this.msSinceBlock >= COMBAT.block.parryCooldownMs;
    this.state = { kind: 'blocking', heldMs: 0, dir, canParry };
  }

  /** Урон после брони и оберега. false — оберег поглотил всё: ни урона, ни оглушения. */
  private takeDamage(damage: number, staggerMs: number): boolean {
    let left = damage * (1 - this.armorReduction);
    if (this.ward) {
      const absorbed = Math.min(this.ward.amount, left);
      this.ward.amount -= absorbed;
      left -= absorbed;
      if (this.ward.amount <= 0) this.ward = null;
      if (left <= 0) return false;
    }
    this.health.damage(left);
    this.bufferedAttack = null;
    this.bufferedRoll = null;
    this.state = { kind: 'stagger', remainingMs: staggerMs };
    return true;
  }

  private takeAttack(): boolean {
    if (this.bufferedAttack === null) return false;
    this.bufferedAttack = null;
    return true;
  }
}

function ageBuffer(age: number | null, dtMs: number, pressedNow: boolean): number | null {
  if (pressedNow) return 0;
  if (age === null) return null;
  const next = age + dtMs;
  return next > COMBAT.inputBufferMs ? null : next;
}

function phaseDuration(swing: Swing, phase: AttackPhase): number {
  if (swing.kind === 'heavy') {
    const h = COMBAT.heavy;
    return phase === 'windup' ? 0 : phase === 'active' ? h.activeMs : h.recoveryMs;
  }
  const l = COMBAT.light;
  if (phase === 'windup') return l.windupMs;
  if (phase === 'active') return l.activeMs;
  return l.recoveryMs[swing.comboStep - 1] ?? l.recoveryMs[0];
}
