import { dayIndex } from '../home/HomeState.ts';
import type { Stack } from '../items/Inventory.ts';

/** Что знамение меняет в вылазках. 1 — без изменений. */
export interface OmenEffects {
  /** Множитель роста заражения. */
  infection: number;
  /** Множитель веса пустых бросков лута: меньше 1 — лут щедрее. */
  emptyLoot: number;
  /** Множитель монет в луте. */
  coins: number;
  /** Множители HP и урона мобов. */
  mobHp: number;
  mobDamage: number;
  /** Множитель шанса Безликого. */
  faceless: number;
}

export interface Omen {
  name: string;
  /** Короткая строка о том, что происходит, в тоне лора. */
  flavor: string;
  effects: Partial<OmenEffects>;
}

const NEUTRAL: OmenEffects = {
  infection: 1,
  emptyLoot: 1,
  coins: 1,
  mobHp: 1,
  mobDamage: 1,
  faceless: 1,
};

/**
 * Знамения дня (PRD §11: «модификатор дня, напр. „+20% лута, +заражение“, задаётся в админке»).
 * Каждое — выгода с ценой. Позже — список и выбор дня в админке (T-704).
 */
export const OMENS = {
  quiet: { name: 'Тихий день', flavor: 'Ветер не несёт ни запаха, ни звука.', effects: {} },
  bounty: {
    name: 'Щедрая земля',
    flavor: 'Тлен отдаёт награбленное — и берёт своё.',
    effects: { emptyLoot: 0.7, infection: 1.2 },
  },
  bells: {
    name: 'Колокола звонят',
    flavor: 'Мёртвые встают злее. Монеты звенят в их карманах.',
    effects: { mobHp: 1.2, mobDamage: 1.2, coins: 1.5 },
  },
  clean_wind: {
    name: 'Чистый ветер',
    flavor: 'Дышится легче. Но и найти что-то труднее.',
    effects: { infection: 0.8, emptyLoot: 1.2 },
  },
  ash_rain: {
    name: 'Пепельный дождь',
    flavor: 'Пепел липнет к коже. Под ним блестит старое серебро.',
    effects: { infection: 1.3, coins: 2 },
  },
  thin_veil: {
    name: 'Тонкая завеса',
    flavor: 'Что-то ходит ближе обычного. Зато и спрятанное ближе.',
    effects: { faceless: 2, emptyLoot: 0.6 },
  },
} satisfies Record<string, Omen>;

export type OmenId = keyof typeof OMENS;

export const OMEN_IDS = Object.keys(OMENS) as OmenId[];

/** Ручной выбор знамения (админка — T-704); null — по дате. */
export const OMEN_OVERRIDE: { id: OmenId | null } = { id: null };

/** Знамение на день `nowMs`: одинаковое для всех, сменяется в суточный сброс (00:00 UTC). */
export function omenOf(nowMs: number): OmenId {
  if (OMEN_OVERRIDE.id) return OMEN_OVERRIDE.id;
  // Перемешиваем номер дня, чтобы знамения не шли подряд по списку.
  const day = dayIndex(nowMs);
  const h = Math.imul(day ^ 0x5bd1e995, 0x27d4eb2d) >>> 0;
  return OMEN_IDS[h % OMEN_IDS.length] ?? 'quiet';
}

export function omenEffects(id: OmenId): OmenEffects {
  const omen: Omen = OMENS[id];
  return { ...NEUTRAL, ...omen.effects };
}

/** «лут +30%, заражение ×1.2» — для интерфейса. */
export function describeOmenEffects(id: OmenId): string {
  const e = omenEffects(id);
  const parts: string[] = [];
  if (e.emptyLoot !== 1) parts.push(e.emptyLoot < 1 ? 'лут щедрее' : 'лут скуднее');
  if (e.coins !== 1) parts.push(`монеты ×${e.coins}`);
  if (e.infection !== 1) parts.push(`заражение ×${e.infection}`);
  if (e.mobHp !== 1 || e.mobDamage !== 1) parts.push(`мобы сильнее ×${e.mobHp}`);
  if (e.faceless !== 1) parts.push(`Безликий ×${e.faceless}`);
  return parts.length > 0 ? parts.join(', ') : 'без перемен';
}

/** Монеты в луте — с множителем знамения (округление вверх: хоть одна монета остаётся). */
export function scaleCoins(stacks: Stack[], multiplier: number): Stack[] {
  if (multiplier === 1) return stacks;
  return stacks.map((s) =>
    s.id === 'coins' ? { ...s, count: Math.ceil(s.count * multiplier) } : s,
  );
}
