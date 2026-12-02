import { SPELLS, type SpellConfig, type SpellId } from '@ex-souls/shared/magic/spells.ts';

/** 2 слота рун в экипировке (PRD §8). */
export const RUNE_SLOTS = 2;

export type CastCheck =
  | { ok: true; spell: SpellId }
  | { ok: false; reason: 'empty' }
  | { ok: false; reason: 'cooldown'; msLeft: number }
  | { ok: false; reason: 'mana'; need: number };

/**
 * Откаты слотов рун. Время — игровое (мс сцены): откат идёт, только пока идёт игра.
 * Какая руна в слоте — решает экипировка; здесь — только можно ли кастовать и когда снова.
 */
export class RuneCaster {
  private readonly readyAt: number[] = Array(RUNE_SLOTS).fill(0);

  check(slot: number, spell: SpellId | null, mana: number, nowMs: number): CastCheck {
    if (!spell) return { ok: false, reason: 'empty' };
    const msLeft = this.cooldownLeft(slot, nowMs);
    if (msLeft > 0) return { ok: false, reason: 'cooldown', msLeft };
    const need = SPELLS[spell].manaCost;
    if (mana < need) return { ok: false, reason: 'mana', need };
    return { ok: true, spell };
  }

  /** Каст состоялся: откат слота начинается сейчас. */
  startCooldown(slot: number, spell: SpellId, nowMs: number): void {
    const cfg: SpellConfig = SPELLS[spell];
    this.readyAt[slot] = nowMs + cfg.cooldownMs;
  }

  cooldownLeft(slot: number, nowMs: number): number {
    return Math.max(0, (this.readyAt[slot] ?? 0) - nowMs);
  }

  /** Доля оставшегося отката 0…1 — для HUD. */
  cooldownRatio(slot: number, spell: SpellId | null, nowMs: number): number {
    if (!spell) return 0;
    return this.cooldownLeft(slot, nowMs) / SPELLS[spell].cooldownMs;
  }
}
