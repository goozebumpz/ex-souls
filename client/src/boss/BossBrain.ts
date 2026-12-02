import type { Vector } from '../entities/movement.ts';
import type { BossAttackId, BossConfig } from './keeper.ts';

export type BossState =
  /** Ещё не заметил игрока. */
  | { kind: 'dormant' }
  | { kind: 'approach' }
  | { kind: 'windup'; attack: BossAttackId; dir: Vector; elapsedMs: number }
  | { kind: 'charging'; dir: Vector; travelled: number }
  | { kind: 'recover'; remainingMs: number }
  /** Смена фазы: ревёт, не атакует. */
  | { kind: 'roar'; remainingMs: number }
  | { kind: 'stunned'; remainingMs: number };

export interface BossPerception {
  self: Vector;
  target: Vector | null;
  /** Доля HP 0…1 — для фаз. */
  hpRatio: number;
}

export interface BossIntent {
  move: Vector;
  speed: number;
  /** Атака срабатывает в этом кадре (для рывка — начинается). */
  strike?: { attack: BossAttackId; dir: Vector };
  /** Началась новая фаза (индекс). */
  phaseChanged?: number;
}

const STILL: BossIntent = { move: { x: 0, y: 0 }, speed: 0 };
/** Замах следит за целью первую половину, потом направление фиксируется — увернуться можно. */
const TRACK_SHARE = 0.5;

/**
 * Поведение босса без Phaser (тестируется): сближение, выбор атаки по дистанции и фазе, замах,
 * удар, восстановление; рывок; рёв на смене фазы; оглушение после парирования.
 */
export class BossBrain {
  readonly cfg: BossConfig;
  state: BossState = { kind: 'dormant' };
  phase = 0;
  private last: BossAttackId | null = null;
  private readonly rng: () => number;

  constructor(cfg: BossConfig, rng: () => number = Math.random) {
    this.cfg = cfg;
    this.rng = rng;
  }

  get engaged(): boolean {
    return this.state.kind !== 'dormant';
  }

  /** Что сейчас замахивается — для телеграфа. */
  get telegraph(): { attack: BossAttackId; dir: Vector; progress: number } | null {
    const s = this.state;
    if (s.kind !== 'windup') return null;
    const total = this.cfg.attacks[s.attack].windupMs;
    return { attack: s.attack, dir: s.dir, progress: Math.min(1, s.elapsedMs / total) };
  }

  stun(ms: number): void {
    if (this.state.kind === 'dormant') return;
    this.state = { kind: 'stunned', remainingMs: ms };
  }

  /** Рывок упёрся в стену — заканчивается раньше. */
  endCharge(): void {
    if (this.state.kind === 'charging') this.startRecover('charge');
  }

  update(dtMs: number, p: BossPerception): BossIntent {
    const s = this.state;
    if (!p.target) return STILL;
    const dx = p.target.x - p.self.x;
    const dy = p.target.y - p.self.y;
    const dist = Math.hypot(dx, dy);
    const toTarget = dist < 1e-6 ? { x: 0, y: 1 } : { x: dx / dist, y: dy / dist };

    if (s.kind === 'dormant') {
      if (dist <= this.cfg.aggroRadius) this.state = { kind: 'approach' };
      return STILL;
    }

    // Смена фазы прерывает всё, кроме рывка.
    const phase = this.phaseFor(p.hpRatio);
    if (phase > this.phase && s.kind !== 'charging') {
      this.phase = phase;
      this.state = { kind: 'roar', remainingMs: this.cfg.roarMs };
      return { ...STILL, phaseChanged: phase };
    }

    switch (s.kind) {
      case 'roar':
      case 'recover':
      case 'stunned':
        s.remainingMs -= dtMs;
        if (s.remainingMs <= 0) this.state = { kind: 'approach' };
        return STILL;
      case 'windup': {
        const cfg = this.cfg.attacks[s.attack];
        if (s.elapsedMs < cfg.windupMs * TRACK_SHARE) s.dir = toTarget;
        s.elapsedMs += dtMs;
        if (s.elapsedMs < cfg.windupMs) return STILL;
        const strike = { attack: s.attack, dir: s.dir };
        if (s.attack === 'charge') this.state = { kind: 'charging', dir: s.dir, travelled: 0 };
        else this.startRecover(s.attack);
        return { ...STILL, strike };
      }
      case 'charging': {
        const cfg = this.cfg.attacks.charge;
        s.travelled += (cfg.speed * dtMs) / 1000;
        if (s.travelled >= cfg.distance) {
          this.startRecover('charge');
          return STILL;
        }
        return { move: s.dir, speed: cfg.speed };
      }
      case 'approach': {
        const attack = this.chooseAttack(dist);
        if (attack) {
          this.state = { kind: 'windup', attack, dir: toTarget, elapsedMs: 0 };
          this.last = attack;
          return STILL;
        }
        return { move: toTarget, speed: this.currentPhase.speed };
      }
    }
    return STILL;
  }

  get currentPhase() {
    return this.cfg.phases[this.phase] ?? (this.cfg.phases[0] as BossConfig['phases'][number]);
  }

  private phaseFor(hpRatio: number): number {
    let phase = 0;
    this.cfg.phases.forEach((ph, i) => {
      if (hpRatio <= ph.fromHpRatio) phase = i;
    });
    return phase;
  }

  private startRecover(attack: BossAttackId): void {
    this.state = { kind: 'recover', remainingMs: this.cfg.attacks[attack].recoverMs };
  }

  /** Атаки фазы, для которых цель на нужной дистанции; ту же подряд — только если других нет. */
  private chooseAttack(dist: number): BossAttackId | null {
    const usable = this.currentPhase.attacks.filter((id) => {
      const a = this.cfg.attacks[id];
      return dist <= a.range && dist >= (a.minRange ?? 0);
    });
    if (usable.length === 0) return null;
    const fresh = usable.filter((id) => id !== this.last);
    const pool = fresh.length > 0 ? fresh : usable;
    return pool[Math.floor(this.rng() * pool.length)] ?? null;
  }
}
