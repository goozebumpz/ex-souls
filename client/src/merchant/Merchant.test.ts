import { ITEMS, item } from '@ex-souls/shared/items/catalog.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import {
  GOODS,
  MerchantState,
  SELL_DAILY_CAP,
  SELL_PRICES,
  sellable,
  WANDERER_GOODS,
} from './Merchant.ts';

const DAY = 24 * 60 * 60_000;
const NOW = Date.UTC(2026, 11, 2, 12);
const talisman = GOODS.find((g) => g.item === 'revival_talisman');
const antidote = GOODS.find((g) => g.item === 'antidote');
if (!talisman || !antidote) throw new Error('goods');

describe('Торговец', () => {
  it('покупка: монеты, дневной лимит, сброс на следующий день', () => {
    const m = new MerchantState(undefined, NOW);
    const inv = new Inventory(5);
    expect(m.checkBuy(talisman, 100, [inv], NOW)).toEqual({
      ok: false,
      reason: 'coins',
      need: 150,
    });
    expect(m.buy(talisman, 200, [inv], NOW)).toBe(150);
    expect(inv.count('revival_talisman')).toBe(1);
    expect(m.checkBuy(talisman, 999, [inv], NOW)).toEqual({ ok: false, reason: 'limit' });
    expect(m.checkBuy(talisman, 999, [inv], NOW + DAY).ok).toBe(true);
  });

  it('нет места — не продаёт; кладёт в следующее хранилище', () => {
    const m = new MerchantState(undefined, NOW);
    const full = new Inventory(1);
    full.add('wood', 1);
    expect(m.checkBuy(antidote, 100, [full], NOW)).toEqual({ ok: false, reason: 'noSpace' });
    const safe = new Inventory(2);
    expect(m.buy(antidote, 100, [full, safe], NOW)).toBe(antidote.price);
    expect(safe.count('antidote')).toBe(1);
  });

  it('продажа: цена, непродаваемое, дневной потолок выручки', () => {
    const m = new MerchantState(undefined, NOW);
    const inv = new Inventory(20);
    inv.add('iron_cleaver', 1);
    inv.add('crypt_seal', 1);
    expect(m.sell('iron_cleaver', [inv], NOW)).toBe(SELL_PRICES.iron_cleaver);
    expect(inv.count('iron_cleaver')).toBe(0);
    expect(m.checkSell('crypt_seal', [inv], NOW)).toEqual({ ok: false, reason: 'unsellable' });
    expect(m.checkSell('note_curfew', [inv], NOW)).toEqual({ ok: false, reason: 'unsellable' });
    // Выручка за день ограничена.
    for (let i = 0; i < 10; i++) inv.add('ash_blade', 1);
    let earned = SELL_PRICES.iron_cleaver ?? 0;
    while (m.checkSell('ash_blade', [inv], NOW).ok) earned += m.sell('ash_blade', [inv], NOW);
    expect(earned).toBeLessThanOrEqual(SELL_DAILY_CAP);
    expect(m.checkSell('ash_blade', [inv], NOW)).toEqual({ ok: false, reason: 'cap' });
    expect(m.checkSell('ash_blade', [inv], NOW + DAY).ok).toBe(true);
  });

  it('у менялы свои лимиты, у Брена — свои', () => {
    const m = new MerchantState(undefined, NOW);
    m.buy(talisman, 999, [new Inventory(3)], NOW, 'wanderer');
    expect(m.leftToday(talisman, NOW, 'wanderer')).toBe(0);
    expect(m.leftToday(talisman, NOW, 'bren')).toBe(1);
  });

  it('сохранение: лимиты живут до конца дня', () => {
    const m = new MerchantState(undefined, NOW);
    m.buy(talisman, 999, [new Inventory(2)], NOW);
    const restored = new MerchantState(m.toSave(), NOW + 1000);
    expect(restored.leftToday(talisman, NOW + 1000)).toBe(0);
    expect(new MerchantState(m.toSave(), NOW + DAY).leftToday(talisman, NOW + DAY)).toBe(1);
  });

  it('список на продажу: только продаваемое, суммарно по хранилищам', () => {
    const a = new Inventory(3);
    const b = new Inventory(3);
    a.add('wood', 5);
    b.add('wood', 2);
    b.add('crypt_seal', 1);
    expect(sellable([a, b])).toEqual([{ id: 'wood', count: 7 }]);
  });

  it('цены согласованы: купить дороже, чем продать; ключи и записки не продаются', () => {
    for (const g of [...GOODS, ...WANDERER_GOODS])
      expect(g.price, g.item).toBeGreaterThan(SELL_PRICES[g.item] ?? 0);
    for (const [id, def] of Object.entries(ITEMS)) {
      if (def.kind === 'key' || def.kind === 'note' || def.kind === 'lore')
        expect(SELL_PRICES[id as keyof typeof ITEMS], id).toBeUndefined();
    }
    expect(item('keeper_essence').kind).toBe('resource');
    expect(SELL_PRICES.keeper_essence).toBeUndefined();
  });
});
