import type { CorpseState } from '@ex-souls/shared/death/corpse.ts';
import { Energy, type EnergySave } from '@ex-souls/shared/energy/Energy.ts';
import { FoodBuff } from '@ex-souls/shared/food/FoodBuff.ts';
import { HomeState } from '@ex-souls/shared/home/HomeState.ts';
import { type ItemId, item } from '@ex-souls/shared/items/catalog.ts';
import { Inventory, type Stack } from '@ex-souls/shared/items/Inventory.ts';
import { activeRollbacks, plagueStage } from '@ex-souls/shared/plague/stage.ts';
import { SAVE_VERSION } from '@ex-souls/shared/save/migrations.ts';
import { type BuildingKind, Buildings, SAFE_SLOTS_BY_LEVEL } from '../home/buildings.ts';
import { Garden } from '../home/Garden.ts';
import { Infection } from '../infection/Infection.ts';
import { Equipment } from '../items/Equipment.ts';
import { QuickSlots } from '../items/QuickSlots.ts';
import { MerchantState } from '../merchant/Merchant.ts';
import { pushSave } from '../net/cloud.ts';
import { clock } from '../time/clock.ts';
import { type LocalSave, loadLocalSave, type PlayerSave, writeLocalSave } from './localSave.ts';
import { Meter } from './Meter.ts';

/**
 * Состояние игрока, которое живёт дольше одной сцены: инвентарь вылазки, экипировка, быстрые слоты,
 * мана, заражение, энергия, сейф, участок, останки. Сохраняется локально; на сервер — T-603.
 */
export class GameSession {
  /** Сейв читается один раз при запуске. */
  private readonly loaded: LocalSave | null = loadLocalSave();
  readonly inventory = new Inventory(20);
  readonly equipment = new Equipment();
  readonly quick = new QuickSlots(4);
  /** Мана для рун (PRD §6: 50): тратится на каст, восполняется настоем и очагом дома. */
  readonly mana = new Meter(50);
  /** Заражение в вылазке 0…100 (PRD §5.1). Сбрасывается дома. */
  readonly infection = new Infection();
  /** Энергия на вход в локации (PRD §3). Регенерация по реальному времени, в том числе офлайн. */
  readonly energy = new Energy(this.loaded?.energy ?? null, clock.now());
  /** Баф от еды с кухни (T-306): действует по реальному времени. */
  readonly foodBuff = new FoodBuff(this.loaded?.foodBuff);
  /** Постройки дома и их уровни (PRD §7.1–7.2). */
  readonly buildings = new Buildings(this.loaded?.buildings);
  /** Сейф дома: не теряется при смерти (PRD §7.1); размер — по уровню. */
  readonly safe = fillSlots(
    new Inventory(SAFE_SLOTS_BY_LEVEL[this.buildings.level('safe')] ?? 40),
    this.loaded?.safe,
  );
  /** Участок дома: таймеры узлов ресурсов и суточный лимит добычи (PRD §7.2). */
  readonly home = new HomeState(this.loaded?.home ?? null, clock.now());
  /** Посадки на грядках: рост по реальному времени, в том числе офлайн (PRD §7.1). */
  readonly garden = new Garden(this.loaded?.garden);
  /** Открыто окно (инвентарь и т. п.) — игрок не управляет персонажем. */
  modalOpen = false;
  /** Останки с вещами после смерти (PRD §4). Один на игрока; сохранение на сервер — T-603. */
  corpse: CorpseState | null = null;
  /** Кошелёк (PRD §10): монеты не занимают слотов и не теряются при смерти. */
  coins = this.loaded?.coins ?? 0;
  /** Дневные лимиты торговца. */
  readonly merchant = new MerchantState(this.loaded?.merchant, clock.now());

  /** Монеты из инвентаря — в кошелёк. Возвращает, сколько добавилось. */
  collectCoins(): number {
    let added = 0;
    this.inventory.slots.forEach((stack, i) => {
      if (!stack || item(stack.id).kind !== 'currency') return;
      added += stack.count;
      this.inventory.slots[i] = null;
    });
    if (added > 0) {
      this.coins += added;
      this.persist();
    }
    return added;
  }

  /** Журнал: найденные записки (PRD §11). */
  readonly journal = new Set<string>(this.loaded?.journal ?? []);

  /**
   * Записки из инвентаря (и сейфа) уходят в журнал: слот не занимают, при смерти не теряются.
   * Возвращает новые (уже прочитанные просто исчезают).
   */
  collectNotes(): ItemId[] {
    const found: ItemId[] = [];
    // Сейф — для старых сохранений, где записки лежали как предметы.
    for (const store of [this.inventory, this.safe]) {
      store.slots.forEach((stack, i) => {
        if (!stack || item(stack.id).kind !== 'note') return;
        if (!this.journal.has(stack.id)) {
          this.journal.add(stack.id);
          found.push(stack.id);
        }
        store.slots[i] = null;
      });
    }
    if (found.length > 0) this.persist();
    return found;
  }

  /** Побеждённые боссы (открывают алтарь и т. п.). */
  readonly bossesDefeated = new Set<string>(this.loaded?.progress?.bosses ?? []);
  /** Моменты побед над боссами: каждая откатывает стадию чумы на период (PRD §5.2). */
  plagueVictories: number[] = [...(this.loaded?.progress?.victories ?? [])];

  /** Стадия чумы мира с учётом побед над боссами. */
  plagueStage(nowMs: number): number {
    return plagueStage(nowMs, this.plagueVictories);
  }

  /** Победа над боссом: отметка и откат стадии чумы. */
  recordBossVictory(bossId: string, nowMs: number): void {
    this.bossesDefeated.add(bossId);
    // Старые победы, которые уже не действуют, не храним.
    this.plagueVictories = [...activeRollbacks(this.plagueVictories, nowMs), nowMs];
    this.persist();
  }

  /** Останки во временной локации истекли (окно открылось снова) — исчезают. true — исчезли. */
  expireCorpse(nowMs: number): boolean {
    const exp = this.corpse?.expiresAtMs;
    if (exp === undefined || exp === null || nowMs < exp) return false;
    this.corpse = null;
    this.persist();
    return true;
  }

  constructor() {
    const player = this.loaded?.player;
    // Стартовый набор — только в новой игре: иначе его можно получать заново перезагрузкой.
    if (player) this.restorePlayer(player);
    else this.giveStartingKit();
  }

  /**
   * Построить или улучшить постройку за ресурсы из сейфа и инвентаря.
   * Эффекты применяются сразу (сейф растёт); прогресс сохраняется.
   */
  upgradeBuilding(kind: BuildingKind): boolean {
    if (!this.buildings.upgrade(kind, [this.safe, this.inventory])) return false;
    if (kind === 'safe') this.safe.grow(SAFE_SLOTS_BY_LEVEL[this.buildings.level('safe')] ?? 40);
    this.persist();
    return true;
  }

  /** Энергия после списания сервером за вход (T-605). */
  applyServerEnergy(save: EnergySave): void {
    this.energy.restore(save, clock.now());
  }

  /** Списать энергию на вход в локацию (только `?offline`). false — не хватает. */
  spendEnergy(cost: number): boolean {
    const ok = this.energy.trySpend(cost, clock.now());
    if (ok) this.persist();
    return ok;
  }

  /** Сохранить всё, что должно пережить перезагрузку страницы. */
  persist(): void {
    const now = clock.now();
    const save: LocalSave = {
      version: SAVE_VERSION,
      energy: this.energy.toSave(now),
      home: this.home.toSave(now),
      safe: copySlots(this.safe),
      buildings: this.buildings.toSave(),
      garden: this.garden.toSave(),
      foodBuff: this.foodBuff.toSave(now),
      progress: { bosses: [...this.bossesDefeated], victories: this.plagueVictories },
      journal: [...this.journal],
      coins: this.coins,
      merchant: this.merchant.toSave(),
      player: {
        inventory: copySlots(this.inventory),
        weapon: this.equipment.weapon,
        armor: this.equipment.armor,
        runes: [...this.equipment.runes],
        quick: [...this.quick.slots],
        quickSelected: this.quick.selected,
        corpse: this.corpse,
      },
    };
    writeLocalSave(save);
    // Сервер — основное хранилище (T-603); локальная копия — кеш для старта.
    pushSave(save);
  }

  private restorePlayer(p: PlayerSave): void {
    fillSlots(this.inventory, p.inventory);
    this.equipment.weapon = p.weapon;
    this.equipment.armor = p.armor;
    p.runes.slice(0, this.equipment.runes.length).forEach((id, i) => {
      this.equipment.runes[i] = id;
    });
    p.quick.slice(0, this.quick.slots.length).forEach((id, i) => {
      this.quick.slots[i] = id;
    });
    this.quick.selected = Math.min(Math.max(0, p.quickSelected), this.quick.slots.length - 1);
    this.corpse = p.corpse;
  }

  /** Стартовый набор. Пока нет лута (T-110) — заодно тестовые предметы. */
  private giveStartingKit(): void {
    this.equipment.weapon = 'rusty_cleaver';
    this.equipment.armor = 'forester_jacket';
    this.inventory.add('plantain_draught', 3);
    this.inventory.add('antidote', 1);
    this.inventory.add('forester_axe', 1);
    this.inventory.add('wood', 5);
    // Семена на первые грядки (одно уходит на постройку).
    this.inventory.add('turnip_seed', 3);
    this.inventory.add('herb_seed', 2);
    this.quick.assign(0, 'plantain_draught');
    this.quick.assign(1, 'antidote');
  }
}

function fillSlots(store: Inventory, slots: (Stack | null)[] | undefined): Inventory {
  slots?.slice(0, store.size).forEach((s, i) => {
    store.slots[i] = s;
  });
  return store;
}

function copySlots(store: Inventory): (Stack | null)[] {
  return store.slots.map((s) => (s ? { ...s } : null));
}

export const session = new GameSession();
