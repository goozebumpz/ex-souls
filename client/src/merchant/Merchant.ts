import { dayIndex } from '@ex-souls/shared/home/HomeState.ts';
import { type ItemId, item } from '@ex-souls/shared/items/catalog.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import type { MerchantSave } from '@ex-souls/shared/save/format.ts';
import { countIn, takeFrom } from '../crafting/craft.ts';

/** Товар торговца: цена и сколько можно купить в день (PRD §10: ограниченные по дням товары). */
export interface Good {
  item: ItemId;
  price: number;
  dailyLimit: number;
}

/**
 * Товары Старого Брена. Энергия за монеты не продаётся (PRD §10, §11). Цены стартовые,
 * позже — админка (T-704); рецепты на продажу — с изучением рецептов (PRD §8).
 */
export const GOODS: readonly Good[] = [
  { item: 'plantain_draught', price: 20, dailyLimit: 5 },
  { item: 'antidote', price: 30, dailyLimit: 3 },
  { item: 'mana_draught', price: 35, dailyLimit: 3 },
  { item: 'turnip_seed', price: 8, dailyLimit: 5 },
  { item: 'herb_seed', price: 12, dailyLimit: 5 },
  { item: 'iron_ingot', price: 30, dailyLimit: 3 },
  { item: 'revival_talisman', price: 150, dailyLimit: 1 },
];

/**
 * Сколько Брен платит за штуку. Нет в таблице — не покупает (ключи, записки, памятные вещи,
 * эссенции боссов — их не продают).
 */
export const SELL_PRICES: Partial<Record<ItemId, number>> = {
  wood: 1,
  stone: 1,
  iron_ore: 3,
  iron_ingot: 8,
  herb: 2,
  cloth: 2,
  turnip: 2,
  turnip_seed: 2,
  herb_seed: 3,
  plantain_draught: 6,
  antidote: 9,
  mana_draught: 10,
  baked_turnip: 4,
  turnip_stew: 7,
  hearty_stew: 10,
  rusty_cleaver: 5,
  forester_axe: 15,
  iron_cleaver: 30,
  ash_blade: 60,
  forester_jacket: 8,
  padded_coat: 15,
  iron_mail: 35,
  rune_purify: 30,
  rune_mend: 30,
  rune_ward: 30,
  rune_purify_2: 60,
  rune_mend_2: 60,
  rune_ward_2: 60,
  rune_purify_3: 100,
  rune_mend_3: 100,
  rune_ward_3: 100,
  revival_talisman: 40,
};

/** Бродячий меняла (редкая встреча, T-508): редкий товар, по одной штуке. */
export const WANDERER_GOODS: readonly Good[] = [
  { item: 'rune_purify_2', price: 160, dailyLimit: 1 },
  { item: 'rune_mend_2', price: 160, dailyLimit: 1 },
  { item: 'rune_ward_2', price: 160, dailyLimit: 1 },
  { item: 'revival_talisman', price: 110, dailyLimit: 1 },
  { item: 'hearty_stew', price: 45, dailyLimit: 2 },
];

export interface MerchantInfo {
  name: string;
  greeting: string;
  goods: readonly Good[];
}

/** Торговцы: у каждого свои дневные лимиты; потолок выручки — общий. */
export const MERCHANTS = {
  bren: {
    name: 'Старый Брен',
    greeting: 'Тлен меня не берёт. Тебя — пока тоже. Что несёшь?',
    goods: GOODS,
  },
  wanderer: {
    name: 'Бродячий меняла',
    greeting: 'Ты меня не видел. Я тебя тоже. Смотри быстрее — я здесь ненадолго.',
    goods: WANDERER_GOODS,
  },
} satisfies Record<string, MerchantInfo>;

export type MerchantId = keyof typeof MERCHANTS;

/** Сколько монет за день можно выручить продажей — сток против инфляции (PRD §10). */
export const SELL_DAILY_CAP = 250;

export type { MerchantSave };

export type BuyCheck =
  | { ok: true }
  | { ok: false; reason: 'coins'; need: number }
  | { ok: false; reason: 'limit' }
  | { ok: false; reason: 'noSpace' };

export type SellCheck =
  | { ok: true; coins: number }
  | { ok: false; reason: 'unsellable' | 'none' | 'cap' };

/** Дневные лимиты торговли; день — тот же, что у сбора ресурсов дома. */
export class MerchantState {
  private day: number;
  private bought: Record<string, number>;
  private sold: number;

  constructor(save: Partial<MerchantSave> | undefined, nowMs: number) {
    const today = dayIndex(nowMs);
    const valid = save && save.day === today;
    this.day = today;
    this.bought = valid && typeof save.bought === 'object' && save.bought ? { ...save.bought } : {};
    this.sold = valid && typeof save.sold === 'number' ? save.sold : 0;
  }

  private roll(nowMs: number): void {
    const today = dayIndex(nowMs);
    if (today === this.day) return;
    this.day = today;
    this.bought = {};
    this.sold = 0;
  }

  leftToday(good: Good, nowMs: number, merchant: MerchantId = 'bren'): number {
    this.roll(nowMs);
    return Math.max(0, good.dailyLimit - (this.bought[boughtKey(merchant, good)] ?? 0));
  }

  sellCapLeft(nowMs: number): number {
    this.roll(nowMs);
    return Math.max(0, SELL_DAILY_CAP - this.sold);
  }

  checkBuy(
    good: Good,
    coins: number,
    outputs: Inventory[],
    nowMs: number,
    merchant: MerchantId = 'bren',
  ): BuyCheck {
    if (this.leftToday(good, nowMs, merchant) <= 0) return { ok: false, reason: 'limit' };
    if (coins < good.price) return { ok: false, reason: 'coins', need: good.price };
    if (!fits(outputs, good.item)) return { ok: false, reason: 'noSpace' };
    return { ok: true };
  }

  /** Покупка одной штуки: предмет — в первое хранилище с местом. Возвращает потраченные монеты. */
  buy(
    good: Good,
    coins: number,
    outputs: Inventory[],
    nowMs: number,
    merchant: MerchantId = 'bren',
  ): number {
    if (!this.checkBuy(good, coins, outputs, nowMs, merchant).ok) return 0;
    let left = 1;
    for (const out of outputs) {
      if (left === 0) break;
      left = out.add(good.item, left);
    }
    const key = boughtKey(merchant, good);
    this.bought[key] = (this.bought[key] ?? 0) + 1;
    return good.price;
  }

  checkSell(id: ItemId, sources: Inventory[], nowMs: number): SellCheck {
    const price = SELL_PRICES[id];
    if (price === undefined) return { ok: false, reason: 'unsellable' };
    if (countIn(sources, id) <= 0) return { ok: false, reason: 'none' };
    if (this.sellCapLeft(nowMs) < price) return { ok: false, reason: 'cap' };
    return { ok: true, coins: price };
  }

  /** Продажа одной штуки (сначала из первого хранилища). Возвращает полученные монеты. */
  sell(id: ItemId, sources: Inventory[], nowMs: number): number {
    const check = this.checkSell(id, sources, nowMs);
    if (!check.ok) return 0;
    takeFrom(sources, id, 1);
    this.sold += check.coins;
    return check.coins;
  }

  toSave(): MerchantSave {
    return { day: this.day, bought: { ...this.bought }, sold: this.sold };
  }
}

/** Ключ лимита: у Брена — просто предмет (совместимо со старыми сейвами), у других — с префиксом. */
function boughtKey(merchant: MerchantId, good: Good): string {
  return merchant === 'bren' ? good.item : `${merchant}:${good.item}`;
}

/** Влезет ли одна штука хоть куда-то (проверка на копиях). */
function fits(outputs: Inventory[], id: ItemId): boolean {
  return outputs.some((out) => {
    const copy = new Inventory(out.size);
    out.slots.forEach((s, i) => {
      copy.slots[i] = s ? { ...s } : null;
    });
    return copy.add(id, 1) === 0;
  });
}

/** Что из хранилищ можно продать: предмет и сколько всего есть. */
export function sellable(sources: Inventory[]): { id: ItemId; count: number }[] {
  const ids = new Set<ItemId>();
  for (const s of sources) for (const st of s.slots) if (st && SELL_PRICES[st.id]) ids.add(st.id);
  return [...ids]
    .map((id) => ({ id, count: countIn(sources, id) }))
    .sort((a, b) => item(a.id).name.localeCompare(item(b.id).name, 'ru'));
}
