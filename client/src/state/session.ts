import type { CorpseState } from '../death/corpse.ts';
import { Energy } from '../energy/Energy.ts';
import { SAFE_SLOTS } from '../home/config.ts';
import { HomeState } from '../home/HomeState.ts';
import { Infection } from '../infection/Infection.ts';
import { Equipment } from '../items/Equipment.ts';
import { Inventory, type Stack } from '../items/Inventory.ts';
import { QuickSlots } from '../items/QuickSlots.ts';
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
  /** Мана для рун (PRD §6: 50). Трата и восстановление — T-401. */
  readonly mana = new Meter(50);
  /** Заражение в вылазке 0…100 (PRD §5.1). Сбрасывается дома. */
  readonly infection = new Infection();
  /** Энергия на вход в локации (PRD §3). Регенерация по реальному времени, в том числе офлайн. */
  readonly energy = new Energy(this.loaded?.energy ?? null, clock.now());
  /** Сейф дома: не теряется при смерти (PRD §7.1). */
  readonly safe = fillSlots(new Inventory(SAFE_SLOTS), this.loaded?.safe);
  /** Участок дома: таймеры узлов ресурсов и суточный лимит добычи (PRD §7.2). */
  readonly home = new HomeState(this.loaded?.home ?? null, clock.now());
  /** Открыто окно (инвентарь и т. п.) — игрок не управляет персонажем. */
  modalOpen = false;
  /** Останки с вещами после смерти (PRD §4). Один на игрока; сохранение на сервер — T-603. */
  corpse: CorpseState | null = null;

  constructor() {
    const player = this.loaded?.player;
    // Стартовый набор — только в новой игре: иначе его можно получать заново перезагрузкой.
    if (player) this.restorePlayer(player);
    else this.giveStartingKit();
  }

  /** Списать энергию на вход в локацию. false — не хватает. */
  spendEnergy(cost: number): boolean {
    const ok = this.energy.trySpend(cost, clock.now());
    if (ok) this.persist();
    return ok;
  }

  /** Сохранить всё, что должно пережить перезагрузку страницы. */
  persist(): void {
    const now = clock.now();
    writeLocalSave({
      version: 1,
      energy: this.energy.toSave(now),
      home: this.home.toSave(now),
      safe: copySlots(this.safe),
      player: {
        inventory: copySlots(this.inventory),
        weapon: this.equipment.weapon,
        armor: this.equipment.armor,
        quick: [...this.quick.slots],
        quickSelected: this.quick.selected,
        corpse: this.corpse,
      },
    });
  }

  private restorePlayer(p: PlayerSave): void {
    fillSlots(this.inventory, p.inventory);
    this.equipment.weapon = p.weapon;
    this.equipment.armor = p.armor;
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
