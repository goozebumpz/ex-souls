import type { MobConfig } from '@ex-souls/shared/mobs/types.ts';
import type { Vector } from '../entities/movement.ts';

export type MobState =
  | {
      kind: 'patrol';
      waypoint: Vector | null;
      pauseMs: number;
      stuckMs: number;
      lastPos: Vector | null;
    }
  | { kind: 'alert'; elapsedMs: number }
  /** lastSeen — где цель видели в последний раз: без видимости моб идёт туда, а не «чует» цель сквозь стены. */
  | { kind: 'chase'; unseenMs: number; lastSeen: Vector | null }
  | { kind: 'windup'; elapsedMs: number; dir: Vector }
  /** Рывок (атака lunge): моб летит по прямой. */
  | { kind: 'lunge'; elapsedMs: number; dir: Vector }
  | { kind: 'recover'; elapsedMs: number }
  | { kind: 'return'; stuckMs: number; lastPos: Vector | null }
  | { kind: 'stunned'; remainingMs: number };

export interface MobPerception {
  self: Vector;
  /** Позиция цели или null, если цели нет (например, игрок мёртв). */
  target: Vector | null;
  /** Есть ли прямая видимость до цели. */
  canSee: boolean;
  /** Множитель радиуса обнаружения (ночь, PRD §5.3). */
  detectionMultiplier?: number;
}

export interface MobIntent {
  /** Единичный вектор или ноль. */
  move: Vector;
  speed: number;
  /** Удар в этом кадре. */
  strike: { dir: Vector } | null;
}

const ARRIVE_DISTANCE = 3;
const STUCK_MS = 600;
/** Сдвинулся меньше этой доли ожидаемого пути за кадр — считаем, что упёрся. */
const STUCK_PROGRESS = 0.25;
const RETURN_GIVE_UP_MS = 3000;
const RETURN_SPEED_FACTOR = 1.5;

const ZERO: Vector = { x: 0, y: 0 };

function sub(a: Vector, b: Vector): Vector {
  return { x: a.x - b.x, y: a.y - b.y };
}

function dist(a: Vector, b: Vector): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Навигация: направление движения от точки к цели (по умолчанию — по прямой). */
export type Navigate = (from: Vector, to: Vector) => Vector;

function dirTo(from: Vector, to: Vector): Vector {
  const d = sub(to, from);
  const length = Math.hypot(d.x, d.y);
  return length < 1e-6 ? ZERO : { x: d.x / length, y: d.y / length };
}

/**
 * ИИ моба: патруль → обнаружение («!») → погоня → анонс атаки → атака (удар, рывок или выстрел)
 * → восстановление; потеря цели → возврат на пост. Без Phaser: на входе восприятие, на выходе намерение.
 */
export class MobBrain {
  state: MobState;
  private readonly cfg: MobConfig;
  private readonly home: Vector;
  private readonly rng: () => number;
  private readonly navigate: Navigate;
  private cooldownMs = 0;
  /** Последнее направление взгляда (для отрисовки). */
  facing: Vector = { x: 0, y: 1 };

  constructor(
    cfg: MobConfig,
    home: Vector,
    rng: () => number = Math.random,
    navigate: Navigate = dirTo,
  ) {
    this.cfg = cfg;
    this.home = { ...home };
    this.rng = rng;
    this.navigate = navigate;
    this.state = this.patrolState();
  }

  update(dtMs: number, p: MobPerception): MobIntent {
    this.cooldownMs = Math.max(0, this.cooldownMs - dtMs);
    const cfg = this.cfg;
    const s = this.state;
    const targetDist = p.target ? dist(p.self, p.target) : Number.POSITIVE_INFINITY;
    const detects =
      p.target !== null && p.canSee && targetDist <= cfg.aggroRadius * (p.detectionMultiplier ?? 1);

    switch (s.kind) {
      case 'patrol':
        if (detects) {
          this.state = { kind: 'alert', elapsedMs: 0 };
          return this.face(p.self, p.target);
        }
        return this.patrol(s, dtMs, p.self);

      case 'alert':
        s.elapsedMs += dtMs;
        if (s.elapsedMs >= cfg.alertMs)
          this.state = { kind: 'chase', unseenMs: 0, lastSeen: p.target };
        return this.face(p.self, p.target);

      case 'chase': {
        if (!p.target) return this.startReturn();
        const visible = p.canSee;
        // Ударили со спины — моб знает, откуда.
        if (visible || !s.lastSeen) s.lastSeen = { ...p.target };
        s.unseenMs = visible ? 0 : s.unseenMs + dtMs;
        if (s.unseenMs >= cfg.loseTargetMs || dist(p.self, this.home) > cfg.leashRadius) {
          return this.startReturn();
        }
        const attack = cfg.attack;
        if (visible && targetDist <= attack.range && this.cooldownMs === 0) {
          const dir = dirTo(p.self, p.target);
          this.facing = dir;
          this.state = { kind: 'windup', elapsedMs: 0, dir };
          return { move: ZERO, speed: 0, strike: null };
        }
        if (visible) {
          if (attack.kind === 'ranged') return this.keepRange(p.self, p.target, targetDist);
          // Подходит на дистанцию атаки, но не толкается в игрока.
          const holdAt = attack.kind === 'melee' ? attack.range * 0.8 : attack.range;
          if (targetDist <= holdAt) return this.face(p.self, p.target);
          return this.moveTo(p.self, p.target, cfg.chaseSpeed);
        }
        // Не видит — идёт туда, где видел последний раз, и ждёт там.
        if (dist(p.self, s.lastSeen) <= ARRIVE_DISTANCE)
          return { move: ZERO, speed: 0, strike: null };
        return this.moveTo(p.self, s.lastSeen, cfg.chaseSpeed);
      }

      case 'windup':
        s.elapsedMs += dtMs;
        if (s.elapsedMs < cfg.windupMs) return { move: ZERO, speed: 0, strike: null };
        this.cooldownMs = cfg.cooldownMs;
        this.state =
          cfg.attack.kind === 'lunge'
            ? { kind: 'lunge', elapsedMs: 0, dir: s.dir }
            : { kind: 'recover', elapsedMs: 0 };
        return { move: ZERO, speed: 0, strike: { dir: s.dir } };

      case 'lunge': {
        const attack = cfg.attack;
        if (attack.kind !== 'lunge') {
          this.state = { kind: 'recover', elapsedMs: 0 };
          return { move: ZERO, speed: 0, strike: null };
        }
        s.elapsedMs += dtMs;
        if (s.elapsedMs >= (attack.distance / attack.speed) * 1000) {
          this.state = { kind: 'recover', elapsedMs: 0 };
          return { move: ZERO, speed: 0, strike: null };
        }
        return { move: s.dir, speed: attack.speed, strike: null };
      }

      case 'recover':
        s.elapsedMs += dtMs;
        if (s.elapsedMs >= cfg.recoverMs)
          this.state = { kind: 'chase', unseenMs: 0, lastSeen: null };
        return { move: ZERO, speed: 0, strike: null };

      case 'return':
        return this.returnHome(s, dtMs, p.self);

      case 'stunned':
        s.remainingMs -= dtMs;
        if (s.remainingMs <= 0) this.state = { kind: 'chase', unseenMs: 0, lastSeen: null };
        return { move: ZERO, speed: 0, strike: null };
    }
  }

  /** Оглушение: парирование или тяжёлый удар. Сбивает замах. */
  stun(ms: number): void {
    this.state = { kind: 'stunned', remainingMs: ms };
  }

  /** По мобу ударили — он сразу включается в бой, даже если не видел игрока. */
  provoke(): void {
    const k = this.state.kind;
    if (k === 'patrol' || k === 'return' || k === 'alert') {
      this.state = { kind: 'chase', unseenMs: 0, lastSeen: null };
    }
  }

  /** Союзник поднял тревогу: моб идёт туда, где видели цель. */
  notify(targetPos: Vector): void {
    const k = this.state.kind;
    if (k === 'patrol' || k === 'return') {
      this.state = { kind: 'chase', unseenMs: 0, lastSeen: { ...targetPos } };
    }
  }

  /** Анонс удара: направление и прогресс 0…1, если идёт замах. */
  get telegraph(): { dir: Vector; progress: number } | null {
    const s = this.state;
    return s.kind === 'windup' ? { dir: s.dir, progress: s.elapsedMs / this.cfg.windupMs } : null;
  }

  private patrol(s: Extract<MobState, { kind: 'patrol' }>, dtMs: number, self: Vector): MobIntent {
    if (s.pauseMs > 0) {
      s.pauseMs -= dtMs;
      s.lastPos = null;
      return { move: ZERO, speed: 0, strike: null };
    }
    if (!s.waypoint) {
      s.waypoint = this.randomWaypoint();
      s.stuckMs = 0;
      s.lastPos = null;
    }
    if (dist(self, s.waypoint) <= ARRIVE_DISTANCE) {
      s.waypoint = null;
      s.pauseMs = this.cfg.patrolPauseMs;
      return { move: ZERO, speed: 0, strike: null };
    }
    // Упёрся (точка в стене или недостижима) — выбирает другую.
    if (this.updateStuck(s, dtMs, self, this.cfg.patrolSpeed) >= STUCK_MS) {
      s.waypoint = null;
      return { move: ZERO, speed: 0, strike: null };
    }
    return this.moveTo(self, s.waypoint, this.cfg.patrolSpeed);
  }

  private startReturn(): MobIntent {
    this.state = { kind: 'return', stuckMs: 0, lastPos: null };
    return { move: ZERO, speed: 0, strike: null };
  }

  /** Возвращается на пост, не отвлекаясь на игрока (как сброс агро в souls). */
  private returnHome(
    s: Extract<MobState, { kind: 'return' }>,
    dtMs: number,
    self: Vector,
  ): MobIntent {
    const speed = this.cfg.patrolSpeed * RETURN_SPEED_FACTOR;
    const arrived = dist(self, this.home) <= ARRIVE_DISTANCE;
    if (arrived || this.updateStuck(s, dtMs, self, speed) >= RETURN_GIVE_UP_MS) {
      this.state = this.patrolState();
      return { move: ZERO, speed: 0, strike: null };
    }
    return this.moveTo(self, this.home, speed);
  }

  /**
   * Копит время без продвижения: сравнивает фактический сдвиг с ожидаемым при данной скорости.
   * Считается по смещению, а не по расстоянию до цели — при обходе препятствия оно законно растёт.
   */
  private updateStuck(
    s: { stuckMs: number; lastPos: Vector | null },
    dtMs: number,
    self: Vector,
    speed: number,
  ): number {
    if (s.lastPos) {
      const expected = (speed * dtMs) / 1000;
      s.stuckMs = dist(self, s.lastPos) < expected * STUCK_PROGRESS ? s.stuckMs + dtMs : 0;
    }
    s.lastPos = { ...self };
    return s.stuckMs;
  }

  /** Дальнобойный: отходит, если цель ближе keepAway, подходит, если дальше дистанции выстрела. */
  private keepRange(self: Vector, target: Vector, targetDist: number): MobIntent {
    const attack = this.cfg.attack;
    if (attack.kind !== 'ranged') return this.face(self, target);
    if (targetDist < attack.keepAway) {
      const away = dirTo(target, self);
      const retreat = { x: self.x + away.x * 32, y: self.y + away.y * 32 };
      const intent = this.moveTo(self, retreat, this.cfg.chaseSpeed);
      this.facing = dirTo(self, target);
      return intent;
    }
    if (targetDist > attack.range) return this.moveTo(self, target, this.cfg.chaseSpeed);
    return this.face(self, target);
  }

  private moveTo(self: Vector, goal: Vector, speed: number): MobIntent {
    const dir = this.navigate(self, goal);
    if (dir.x !== 0 || dir.y !== 0) this.facing = dir;
    return { move: dir, speed, strike: null };
  }

  private face(self: Vector, target: Vector | null): MobIntent {
    if (target) {
      const dir = dirTo(self, target);
      if (dir.x !== 0 || dir.y !== 0) this.facing = dir;
    }
    return { move: ZERO, speed: 0, strike: null };
  }

  private patrolState(): MobState {
    return {
      kind: 'patrol',
      waypoint: null,
      pauseMs: this.cfg.patrolPauseMs * this.rng(),
      stuckMs: 0,
      lastPos: null,
    };
  }

  private randomWaypoint(): Vector {
    const angle = this.rng() * Math.PI * 2;
    const r = this.rng() * this.cfg.patrolRadius;
    return { x: this.home.x + Math.cos(angle) * r, y: this.home.y + Math.sin(angle) * r };
  }
}
