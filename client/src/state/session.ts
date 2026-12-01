import type { CorpseState } from '../death/corpse.ts';
import { Energy } from '../energy/Energy.ts';
import { HomeState } from '../home/HomeState.ts';
import { Infection } from '../infection/Infection.ts';
import { Equipment } from '../items/Equipment.ts';
import { Inventory } from '../items/Inventory.ts';
import { QuickSlots } from '../items/QuickSlots.ts';
import { clock } from '../time/clock.ts';
import { loadLocalSave, writeLocalSave } from './localSave.ts';
import { Meter } from './Meter.ts';

/**
 * Состояние игрока, которое живёт дольше одной сцены: инвентарь вылазки, экипировка, быстрые слоты,
 * мана, заражение, энергия.
 * Сохранение на сервер — T-603; потеря инвентаря при смерти — T-205.
 */
export class GameSession {
  readonly inventory = new Inventory(20);
  readonly equipment = new Equipment();
  readonly quick = new QuickSlots(4);
  /** Мана для рун (PRD §6: 50). Трата и восстановление — T-401. */
  readonly mana = new Meter(50);
  /** Заражение в вылазке 0…100 (PRD §5.1). Сбрасывается дома. */
  readonly infection = new Infection();
  /** Энергия на вход в локации (PRD §3). Регенерация по реальному времени, в том числе офлайн. */
  readonly energy = new Energy(loadLocalSave()?.energy ?? null, clock.now());
  /** Участок дома: таймеры узлов ресурсов и суточный лимит добычи (PRD §7.2). */
  readonly home = new HomeState(loadLocalSave()?.home ?? null, clock.now());
  /** Открыто окно (инвентарь и т. п.) — игрок не управляет персонажем. */
  modalOpen = false;
  /** Останки с вещами после смерти (PRD §4). Один на игрока; сохранение на сервер — T-603. */
  corpse: CorpseState | null = null;

  constructor() {
    this.giveStartingKit();
  }

  /** Списать энергию на вход в локацию. false — не хватает. */
  spendEnergy(cost: number): boolean {
    const ok = this.energy.trySpend(cost, clock.now());
    if (ok) this.persist();
    return ok;
  }

  /** Сохранить то, что должно пережить перезагрузку страницы: энергию и участок дома. */
  persist(): void {
    const now = clock.now();
    writeLocalSave({ version: 1, energy: this.energy.toSave(now), home: this.home.toSave(now) });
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

export const session = new GameSession();
