import { COIN_REVIVE, revivalLimit } from '@ex-souls/shared/death/revival.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import {
  isTemporary,
  type LocationAccess,
  locationAccess,
} from '@ex-souls/shared/locations/access.ts';
import { LOCATION_IDS, LOCATIONS, type LocationId } from '@ex-souls/shared/locations/config.ts';
import { MANUAL_SWITCHES } from '@ex-souls/shared/locations/switches.ts';
import { describeOmenEffects, OMENS, omenEffects, omenOf } from '@ex-souls/shared/omen/omens.ts';
import { stageEffectsText } from '@ex-souls/shared/plague/stage.ts';
import { dayPhase, describePhase, NIGHT } from '@ex-souls/shared/time/dayNight.ts';
import Phaser from 'phaser';
import { BOSSES } from '../boss/keeper.ts';
import { COLORS, DEBUG, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { countIn } from '../crafting/craft.ts';
import { facelessChance } from '../faceless/rules.ts';
import { input } from '../input/index.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { formatDuration } from '../ui/format.ts';
import { foodInInventory, notEnoughEnergyText } from '../ui/Hud.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

/**
 * «Включить для теста» (PRD §9.2): `?debug&open=crypt,arena` открывает локации без условий
 * (`open=all` — все). Энергия и правила входа — как обычно.
 */
const FORCED_OPEN: ReadonlySet<string> = (() => {
  if (!DEBUG) return new Set<string>();
  const raw = new URLSearchParams(window.location.search).get('open') ?? '';
  const ids = raw === 'all' ? LOCATION_IDS : raw.split(',').filter(Boolean);
  return new Set<string>(ids);
})();

const LIST_X = 16;
const LIST_Y = 44;
const ROW = 15;
const DETAIL_X = 200;

export interface LocationSelectData {
  /** Какая локация выбрана при открытии (куда вела дорога). */
  preselect?: string;
  /** Вход: окно уже закрыто; энергию списывает вызывающий (кроме забега за вещами). */
  onEnter: (locationId: LocationId, corpseRun: boolean, force: boolean) => void;
}

/**
 * Экран выбора локации (PRD §3, §9): стоимость, сложность, риск, награда, условия открытия.
 * Открывается на выходе из дома. Забег за вещами — бесплатно (PRD §4).
 */
export class LocationSelectScene extends Phaser.Scene {
  private data_!: LocationSelectData;
  private cursor = 0;
  private g!: Phaser.GameObjects.Graphics;
  private rows: Phaser.GameObjects.Text[] = [];
  private energyText!: Phaser.GameObjects.Text;
  private detailName!: Phaser.GameObjects.Text;
  private detail!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.LocationSelect);
  }

  init(data: LocationSelectData): void {
    this.data_ = data;
  }

  create(): void {
    session.modalOpen = true;
    session.expireCorpse(clock.now());
    this.cursor = Math.max(0, LOCATION_IDS.indexOf(this.data_.preselect as LocationId));
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.96).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };

    addText(this, LIST_X, 14, 'Куда идти', { ...left, size: 16 });
    this.energyText = addText(this, GAME_WIDTH - 16, 14, '', { originX: 1, color: COLORS.accent });
    addText(this, LIST_X, LIST_Y - 12, 'Локации', { ...left, color: COLORS.textDim });
    this.rows = LOCATION_IDS.map((_, i) =>
      addText(this, LIST_X + 4, LIST_Y + i * ROW, '', left)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          // Первый клик выбирает, повторный — входит.
          if (this.cursor === i) this.enter();
          else this.cursor = i;
        }),
    );
    this.detailName = addText(this, DETAIL_X, LIST_Y, '', { ...left, size: 16 });
    this.detail = addText(this, DETAIL_X, LIST_Y + 12, '', left)
      .setOrigin(0, 0)
      .setLineSpacing(3)
      .setWordWrapWidth(GAME_WIDTH - DETAIL_X - 16);
    this.status = addText(this, LIST_X, GAME_HEIGHT - 34, '', { ...left, color: COLORS.textDim })
      .setWordWrapWidth(GAME_WIDTH - 32)
      .setOrigin(0, 0.5);

    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(
      this,
      hint,
      () => `${input.label('confirm')}/клик — войти   ${input.label('back')} — остаться дома`,
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
    });
    this.render();
  }

  update(): void {
    if (input.justPressed('back') || input.justPressed('inventory')) {
      input.consume('back', 'inventory', 'pause', 'interact');
      this.scene.stop();
      return;
    }
    const n = LOCATION_IDS.length;
    if (input.justPressed('moveUp')) {
      this.cursor = (this.cursor - 1 + n) % n;
      this.status.setText('');
    }
    if (input.justPressed('moveDown')) {
      this.cursor = (this.cursor + 1) % n;
      this.status.setText('');
    }
    if (input.justPressed('confirm')) this.enter();
    this.render();
  }

  private access(id: LocationId): LocationAccess {
    const stores = [session.inventory, session.safe];
    return locationAccess(id, LOCATIONS[id], {
      nowMs: clock.now(),
      energy: session.energy.current(clock.now()),
      hasItem: (itemId) => countIn(stores, itemId) > 0,
      itemName: (itemId) => item(itemId).name,
      corpse: session.corpse,
      inventoryEmpty: session.inventory.usedSlots === 0,
      bossDefeated: (boss) => session.bossesDefeated.has(boss),
      bossName: (boss) => BOSSES[boss]?.name ?? boss,
      plagueStage: session.plagueStage(clock.now()),
      manual: (flag) => MANUAL_SWITCHES[flag] === true,
      forcedOpen: FORCED_OPEN,
    });
  }

  private enter(): void {
    const id = LOCATION_IDS[this.cursor];
    if (!id) return;
    const access = this.access(id);
    switch (access.kind) {
      case 'soon':
        this.status.setText('Сюда пока не пройти: локация появится позже');
        return;
      case 'locked':
        this.status.setText(`Закрыто: ${unlockLine(access.unlock)}`);
        return;
      case 'corpseRun':
        this.leave(id, true);
        return;
      case 'paid':
        if (!access.enough) {
          const have = session.energy.current(clock.now());
          this.status.setText(notEnoughEnergyText(access.cost, have, foodInInventory()));
          return;
        }
        this.leave(id, false);
        return;
    }
  }

  /** Закрываемся до перехода: Enter этого кадра не должен сработать в другой сцене. */
  private leave(id: LocationId, corpseRun: boolean): void {
    input.consume('confirm', 'interact', 'takeAll');
    this.scene.stop();
    this.data_.onEnter(id, corpseRun, FORCED_OPEN.has(id));
  }

  private render(): void {
    const now = clock.now();
    const { energy } = session;
    this.energyText.setText(`Энергия ${energy.current(now)}/${energy.max}`);
    this.g.clear();
    LOCATION_IDS.forEach((id, i) => {
      const row = this.rows[i];
      if (!row) return;
      const access = this.access(id);
      const selected = i === this.cursor;
      if (selected)
        this.g.fillStyle(COLORS.swingHeavy, 0.15).fillRect(LIST_X, LIST_Y + i * ROW - 7, 176, 14);
      const ready = access.kind === 'corpseRun' || (access.kind === 'paid' && access.enough);
      row
        .setText(`${LOCATIONS[id].name}  ${rowTag(access)}`)
        .setColor(ready ? (selected ? COLORS.accent : COLORS.text) : COLORS.textDim);
    });

    const id = LOCATION_IDS[this.cursor];
    if (!id) return;
    const info = LOCATIONS[id];
    const access = this.access(id);
    this.detailName.setText(info.name);
    const lines = [
      `Сложность: ${info.difficulty} из 4`,
      `Вход: ${info.energyCost} энергии (туда и обратно)`,
      `Риск смерти: ~${Math.round(info.risk * 100)}%`,
      `Заражение: 100% за ${info.infectionMinutesToFull} мин`,
      `Награда: ${info.reward}`,
      revivalLine(info.difficulty),
      `Стадия чумы ${session.plagueStage(now)}: ${stageEffectsText(session.plagueStage(now))}`,
      `Знамение дня: ${OMENS[omenOf(now)].name} — ${describeOmenEffects(omenOf(now))}`,
      facelessLine(info.faceless, info.difficulty, session.plagueStage(now), now),
      ...corpseRuleLine(isTemporary(info.unlock)),
      dayPhase(now).night
        ? `${describePhase(now, formatDuration)}: заражение ×${NIGHT.infection}, мобы замечают дальше, лут щедрее`
        : describePhase(now, formatDuration),
      '',
      accessLine(access),
    ];
    this.detail.setText(lines.join('\n'));
  }
}

/** PRD §4: правило трупа во временной локации — до входа. */
function corpseRuleLine(temporary: boolean): string[] {
  if (!temporary) return [];
  const exp = session.corpse?.expiresAtMs;
  const left = exp ? ` (твои — ещё ${formatDuration(exp - clock.now())})` : '';
  return [`Останки здесь лежат до следующего открытия окна${left}`];
}

/** PRD §5.4: риск встречи с Безликим — до входа. */
function facelessLine(allowed: boolean, difficulty: number, stage: number, now: number): string {
  if (!allowed) return 'Безликий сюда не приходит';
  return `Безликий (только ночью): шанс ~${Math.round(facelessChance(difficulty, stage, omenEffects(omenOf(now)).faceless) * 100)}%`;
}

/** PRD §4: лимит воскрешений показывается до входа. */
function revivalLine(difficulty: number): string {
  const limit = revivalLimit(difficulty);
  const have = session.inventory.count('revival_talisman');
  const coins =
    difficulty >= COIN_REVIVE.minDifficulty
      ? `, дальше — за монеты от ${COIN_REVIVE.basePrice}`
      : '';
  return `Воскрешений талисманом: до ${limit} (с собой ${have})${coins}`;
}

/** «нужен ключ: …» / «откроется через 3:12:00». */
function unlockLine(unlock: { text: string; msToChange?: number; open: boolean }): string {
  if (unlock.msToChange === undefined) return unlock.text;
  const when = formatDuration(unlock.msToChange);
  return unlock.open ? `${unlock.text}, закроется через ${when}` : `${unlock.text} через ${when}`;
}

function rowTag(access: LocationAccess): string {
  switch (access.kind) {
    case 'soon':
      return '[скоро]';
    case 'locked':
      return '[закрыто]';
    case 'corpseRun':
      return '[за вещами]';
    case 'paid':
      return `${access.cost} эн.`;
  }
}

function accessLine(access: LocationAccess): string {
  switch (access.kind) {
    case 'soon':
      return `Пока недоступно: локация появится позже.\nУсловие: ${unlockLine(access.unlock)}.`;
    case 'locked':
      return `Закрыто: ${unlockLine(access.unlock)}.`;
    case 'corpseRun':
      return 'Здесь твои останки. Вход бесплатный, пока не заберёшь вещи.';
    case 'paid': {
      const parts = [`Условие: ${unlockLine(access.unlock)}.`];
      if (access.withItems)
        parts.push('Здесь твои останки: бесплатно — только с пустым инвентарём.');
      if (!access.enough) parts.push('Не хватает энергии.');
      return parts.join('\n');
    }
  }
}
