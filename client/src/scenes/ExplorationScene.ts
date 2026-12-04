import { dropInventoryOnDeath, type LocationSnapshot } from '@ex-souls/shared/death/corpse.ts';
import {
  canRevive,
  coinRevivePrice,
  REVIVE_GRACE_MS,
  REVIVE_HP_RATIO,
  revivalLimit,
} from '@ex-souls/shared/death/revival.ts';
import { isResourceKind } from '@ex-souls/shared/home/config.ts';
import type { CropKind } from '@ex-souls/shared/home/crops.ts';
import { isItemId, item } from '@ex-souls/shared/items/catalog.ts';
import type { Stack } from '@ex-souls/shared/items/Inventory.ts';
import { nextWindowStart } from '@ex-souls/shared/locations/access.ts';
import { LOCATIONS, type LocationId, locationInfo } from '@ex-souls/shared/locations/config.ts';
import {
  newSeed,
  rollVariant,
  seededRng,
  type VariantTags,
} from '@ex-souls/shared/locations/variant.ts';
import { isLootTableId, LOOT_TABLES } from '@ex-souls/shared/loot/tables.ts';
import type { MobConfig } from '@ex-souls/shared/mobs/types.ts';
import { isMobType, MOB_TYPES } from '@ex-souls/shared/mobs/types.ts';
import { type OmenEffects, omenEffects, omenOf } from '@ex-souls/shared/omen/omens.ts';
import { PLAGUE, scaleMob, stageEffects } from '@ex-souls/shared/plague/stage.ts';
import type { SortieSummary } from '@ex-souls/shared/telemetry/events.ts';
import { NIGHT, nightFactor, nightScale } from '@ex-souls/shared/time/dayNight.ts';
import Phaser from 'phaser';
import { Boss } from '../boss/Boss.ts';
import { BOSSES } from '../boss/keeper.ts';
import type { Hittable } from '../combat/Hittable.ts';
import { COLORS, DEBUG, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { countIn } from '../crafting/craft.ts';
import { isStationKind, STATIONS, type StationKind } from '../crafting/stations.ts';
import { chosenMob, type EncounterPlan, planEncounters } from '../encounters/encounters.ts';
import type { Actionable } from '../entities/Actionable.ts';
import { BONFIRE, BonfireView } from '../entities/BonfireView.ts';
import { Chest } from '../entities/Chest.ts';
import { Corpse } from '../entities/Corpse.ts';
import { GardenView } from '../entities/GardenView.ts';
import type { Interactable } from '../entities/Interactable.ts';
import { LootPile } from '../entities/LootPile.ts';
import { MerchantView } from '../entities/MerchantView.ts';
import { Mob, type MobContext } from '../entities/Mob.ts';
import { INFECTION_THRESHOLD_EVENT, Player } from '../entities/Player.ts';
import { PlotView } from '../entities/PlotView.ts';
import { Projectile, type ProjectileSpec } from '../entities/Projectile.ts';
import { ResourceNodeView } from '../entities/ResourceNodeView.ts';
import { SafeView } from '../entities/SafeView.ts';
import { SparringDummy } from '../entities/SparringDummy.ts';
import { StationView } from '../entities/StationView.ts';
import { TrainingDummy } from '../entities/TrainingDummy.ts';
import { FacelessDirector } from '../faceless/FacelessDirector.ts';
import { planFaceless } from '../faceless/rules.ts';
import { ratePerSecForMinutes } from '../infection/Infection.ts';
import { input } from '../input/index.ts';
import { MERCHANTS, type MerchantId } from '../merchant/Merchant.ts';
import { endSortie, type Sortie, startSortie } from '../net/sortie.ts';
import { track } from '../net/telemetry.ts';
import { sortieLoot } from '../omen/loot.ts';
import { session } from '../state/session.ts';
import { clock, OFFLINE } from '../time/clock.ts';
import { floatText } from '../ui/floatText.ts';
import { formatLongDuration } from '../ui/format.ts';
import { foodInInventory, Hud, type HudMode, notEnoughEnergyText } from '../ui/Hud.ts';
import { addText } from '../ui/text.ts';
import { createWorld, type Exit, hasLineOfSight, type World } from '../world/World.ts';
import { SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

/** Плащ бродячего менялы — отличать от Брена. */
const WANDERER_COAT = 0x5a7a6a;

/** Цвет барьера арены. */
const BARRIER_COLOR = 0x7a4a8a;

/** Вспышка талисмана воскрешения. */
const REVIVE_COLOR = 0xd0b060;

/** На каком расстоянии можно взаимодействовать с сундуком или лутом, px. */
const INTERACT_RADIUS = 20;

/** Сцена, по которой игрок ходит: карта из Tiled, коллизии, камера, выходы, бой. Общая база для Дома и Локаций. */
export abstract class ExplorationScene extends Phaser.Scene {
  protected world!: World;
  protected player!: Player;
  protected hittables: Hittable[] = [];
  private sparrings: SparringDummy[] = [];
  private mobs: Mob[] = [];
  private projectiles: Projectile[] = [];
  private hud!: Hud;
  private vignette!: Phaser.GameObjects.Image;
  /** Ночная тьма вокруг круга света (PRD §5.3: ночью видимость ниже). */
  private nightShade!: Phaser.GameObjects.Image;
  /** Скорость роста заражения в этой локации, %/с (0 — дома). */
  private infectionRate = 0;
  /** Стадия чумы мира на момент входа (PRD §5.2): усиливает заражение и мобов всю вылазку. */
  protected plague = 0;
  /** Знамение дня на момент входа (PRD §11): действует всю вылазку. */
  private omen: OmenEffects = omenEffects('quiet');
  /** Безликий этой вылазки (PRD §5.4); дома — нет. */
  private faceless: FacelessDirector | null = null;
  private bonfires: BonfireView[] = [];
  /** Босс арены (PRD §6) и барьер, который закрывается на время боя. */
  private boss: Boss | null = null;
  private barrierWalls: Phaser.GameObjects.Rectangle[] = [];
  private interactables: Interactable[] = [];
  /** Выход, в зоне которого игрок стоит: переход срабатывает при входе в зону, а не каждый кадр. */
  private insideExit: Exit | null = null;
  private chests: Chest[] = [];
  /** Индекс сундука в шаблоне карты (часть точек вариант не включил). */
  private chestIndex: number[] = [];
  /** Вариант вылазки (PRD §9.1): сид и ночь на входе; какие мобы и сундуки есть. */
  private variantSeed = 0;
  private variantNight = false;
  private mobsIncluded: boolean[] = [];
  private chestsIncluded: boolean[] = [];
  /** Редкие встречи вылазки (PRD §9.1): избранный моб и бродячий меняла. */
  private encounters: EncounterPlan = { chosen: null, wanderer: null };
  private nodes: ResourceNodeView[] = [];
  private plots: PlotView[] = [];
  /** Цели-действия для «Взаимодействия»: узлы ресурсов, сейф. */
  private actionables: Actionable[] = [];
  /** Таблички у выходов из дома (обновляются: условия входа зависят от трупа и инвентаря). */
  private exitSigns: { exit: Exit; text: Phaser.GameObjects.Text }[] = [];
  /** Игрок погиб, идёт экран смерти. */
  private dying = false;
  /** Сколько раз талисман поднял игрока в этой вылазке (лимит по сложности, PRD §4). */
  private revivalsUsed = 0;
  /** Платных воскрешений в этой вылазке: цена удваивается (PRD §4). */
  private paidRevives = 0;
  /** Запрос старта вылазки в пути — второй не шлём. */
  private entering = false;
  /** Монеты на входе — сколько заработано за вылазку (телеметрия, T-606). */
  private coinsAtStart = 0;
  /** Эта смерть заменила непобранные останки. */
  private lostOldCorpse = false;
  private prompt!: Phaser.GameObjects.Text;

  /** Ключ Tiled-карты для этой сцены. */
  protected abstract mapKey(): string;

  /** Какие шкалы показывать: дома — энергию, в вылазке — заражение. */
  protected abstract hudMode(): HudMode;

  /** Забег за вещами: зачищенное до смерти не возрождается. */
  protected isCorpseRun(): boolean {
    return false;
  }

  /** Вылазка на сервере (T-605): параметры выдал сервер. Дом и `?offline` — null. */
  protected currentSortie(): Sortie | null {
    return null;
  }

  /** Ключ Tiled-карты; локации берут его из конфига. */
  protected tilemapKey(): string {
    return this.mapKey();
  }

  /**
   * Вариант содержимого (PRD §9.1): обычный вход — новый бросок, забег за вещами — тот же
   * сид и та же ночь, что при смерти, поэтому мобы и сундуки на тех же местах.
   */
  private rollVariant(): void {
    const snap = this.runSnapshot();
    // Сид и ночь: снимок при смерти (забег за вещами), иначе — от сервера, иначе (offline) — свои.
    const params = this.currentSortie()?.params;
    this.variantSeed = snap?.seed ?? params?.seed ?? newSeed();
    this.variantNight = snap ? snap.night : (params?.night ?? nightFactor(clock.now()) >= 0.5);
    const rng = seededRng(this.variantSeed);
    const pools = locationInfo(this.mapKey())?.pools ?? {};
    const tags = (list: { tags: VariantTags }[]) => list.map((s) => s.tags);
    this.mobsIncluded = rollVariant(tags(this.world.mobs), pools, rng, this.variantNight);
    this.chestsIncluded = rollVariant(tags(this.world.chests), pools, rng, this.variantNight);
    // Встречи — только в вылазке и тем же сидом: забег за вещами повторяет расклад.
    this.encounters =
      this.hudMode() === 'sortie'
        ? planEncounters(
            this.world.mobs.map((m, i) => ({
              included: this.mobsIncluded[i] ?? false,
              elite: isMobType(m.type) && (MOB_TYPES[m.type] as MobConfig).elite === true,
            })),
            this.world.wanderers.length,
            rng,
            this.variantNight,
          )
        : { chosen: null, wanderer: null };
  }

  /** Снимок локации с трупом, если это забег за вещами в неё. */
  private runSnapshot(): LocationSnapshot | null {
    const corpse = session.corpse;
    return this.isCorpseRun() && corpse?.locationId === this.mapKey() ? corpse.snapshot : null;
  }

  create(): void {
    fadeIn(this);
    // Стадия и знамение — от сервера на входе (T-605); дома и в `?offline` — свои.
    const params = this.currentSortie()?.params;
    this.plague = params?.stage ?? session.plagueStage(clock.now());
    this.omen = omenEffects(params?.omen ?? omenOf(clock.now()));
    this.world = createWorld(this, this.tilemapKey());
    this.rollVariant();
    this.player = new Player(this, this.world.spawn.x, this.world.spawn.y);
    this.physics.add.collider(this.player, this.world.walls);

    const dummies = this.world.dummies.map((p) => new TrainingDummy(this, p.x, p.y));
    this.sparrings = this.world.sparrings.map(
      (p) => new SparringDummy(this, p.x, p.y, this.player),
    );
    this.mobs = this.spawnMobs();
    this.faceless = this.planFaceless();
    const chests = this.spawnChests();
    this.chests = chests;
    this.interactables = [...chests];
    this.nodes = this.spawnNodes();
    const safes = this.world.safes.map(
      (p) => new SafeView(this, p.x, p.y, () => this.openStorage()),
    );
    const benches = this.world.stations.map(({ pos, kind }) => {
      if (!isStationKind(kind))
        throw new Error(`Unknown station "${kind}" on map "${this.mapKey()}"`);
      const cfg = STATIONS[kind];
      return new StationView(this, pos.x, pos.y, kind, cfg.label, cfg, {
        onOpen: () => this.openStation(kind),
        onBuilt: (name) => this.hud.toast(`Построено: ${name}`, 2000),
      });
    });
    const gardens = this.world.gardens.map(
      (p) => new GardenView(this, p.x, p.y, (text) => this.hud.toast(text, 2000)),
    );
    this.plots = this.spawnPlots();
    this.bonfires = this.spawnBonfires();
    const merchants = [
      ...this.world.merchants.map(
        (p) =>
          new MerchantView(this, p.x, p.y, MERCHANTS.bren.name, () => this.openMerchant('bren')),
      ),
      ...this.spawnWanderer(),
    ];
    this.restoreGround();
    this.spawnPickups();
    this.actionables = [
      ...this.nodes,
      ...safes,
      ...benches,
      ...gardens,
      ...this.plots,
      ...this.bonfires,
      ...merchants,
    ];
    this.spawnCorpse();
    this.dying = false;
    this.revivalsUsed = 0;
    this.coinsAtStart = session.coins;
    this.paidRevives = 0;
    const obstacles = [
      ...dummies,
      ...this.sparrings,
      ...chests,
      ...this.nodes,
      ...safes,
      ...benches,
      ...gardens,
      ...this.bonfires,
    ];
    this.physics.add.collider(this.player, [...obstacles, ...this.mobs]);
    this.physics.add.collider(this.mobs, [this.world.walls, ...obstacles]);
    this.physics.add.collider(this.mobs, this.mobs);
    this.boss = this.spawnBoss();
    if (this.boss) {
      this.physics.add.collider(this.player, this.boss);
      this.physics.add.collider(this.boss, [this.world.walls, ...obstacles]);
    }
    this.hittables = [
      ...dummies,
      ...this.sparrings,
      ...this.mobs,
      ...(this.boss ? [this.boss] : []),
    ];
    this.hud = new Hud(this, this.hudMode());
    this.setupInfection();
    this.prompt = addText(this, 0, 0, '', { color: COLORS.accent }).setDepth(60);
    this.insideExit = null;
    this.exitSigns = [];
    this.labelExits();
    if (this.runSnapshot()) {
      this.hud.toast('Забег за вещами: вход бесплатный. Зачищенное до смерти не вернулось.', 3500);
    }
    // Редкие встречи — намёк при входе (после названия локации).
    const hints = [
      this.encounters.chosen !== null ? 'Здесь бродит избранный — сильнее и богаче прочих.' : '',
      this.encounters.wanderer !== null ? 'Где-то рядом звенит тележка бродячего менялы.' : '',
    ].filter(Boolean);
    if (hints.length > 0) this.time.delayedCall(2500, () => this.hud.toast(hints.join('\n'), 4000));
    // Сцена уходит (смерть, выход) — окна закрываются вместе с ней.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.stop(SceneKey.Inventory);
      this.scene.stop(SceneKey.Loot);
      this.scene.stop(SceneKey.Storage);
      this.scene.stop(SceneKey.Workbench);
      this.scene.stop(SceneKey.Seeds);
      this.scene.stop(SceneKey.Journal);
      this.scene.stop(SceneKey.Merchant);
      this.scene.stop(SceneKey.ReviveOffer);
      this.scene.stop(SceneKey.LocationSelect);
      session.modalOpen = false;
      // Смена сцены (выход, смерть) — сохраняемся.
      session.persist();
    });

    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
  }

  update(_time: number, delta: number): void {
    this.tickInfection(delta);
    this.tickNight();
    this.player.tick(delta);
    for (const sparring of this.sparrings) sparring.tick(delta);
    for (const mob of this.mobs) mob.tick(delta);
    this.boss?.tick(delta);
    this.faceless?.update(delta);
    for (const projectile of this.projectiles) projectile.tick(delta);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.resolvePlayerHits();
    this.hud.update(this.player, delta);
    const boss = this.boss;
    this.hud.setBoss(
      boss?.isAlive() && boss.brain.engaged
        ? { name: boss.cfg.name, ratio: boss.health.ratio }
        : null,
    );
    const coins = session.collectCoins();
    if (coins > 0)
      floatText(this, this.player.x, this.player.y - 20, `+${coins} монет`, {
        color: COLORS.accent,
      });
    for (const id of session.collectNotes()) {
      this.hud.toast(`В журнале: ${item(id).name}. ${input.label('journal')} — читать`, 3000);
    }
    if (!session.modalOpen && input.justPressed('journal')) {
      input.consume('journal');
      session.modalOpen = true;
      this.scene.launch(SceneKey.Journal);
    }
    if (!session.modalOpen && input.justPressed('inventory')) {
      input.consume('inventory');
      session.modalOpen = true;
      this.scene.launch(SceneKey.Inventory, {
        player: this.player,
        onDrop: (stack: Stack) => this.dropFromInventory(stack),
      });
    }
    this.updateInteraction();
    this.updateExitSigns();

    if (this.player.health.dead) {
      if (!this.dying) this.die();
      return;
    }
    const exit =
      this.world.exits.find((e) => e.area.contains(this.player.x, this.player.y)) ?? null;
    if (exit && exit !== this.insideExit) this.leaveThrough(exit);
    this.insideExit = exit;
  }

  /** Активный удар игрока бьёт каждую цель в хитбоксе один раз за взмах. */
  private resolvePlayerHits(): void {
    const swing = this.player.combat.activeSwing;
    if (!swing) return;
    const circle = this.player.hitCircle(swing);
    for (const target of this.hittables) {
      if (!target.isAlive() || swing.hitTargets.has(target)) continue;
      if (!Phaser.Geom.Intersects.CircleToRectangle(circle, target.hitArea())) continue;
      swing.hitTargets.add(target);
      target.takeHit({ damage: swing.damage, dir: swing.dir, kind: swing.kind });
      if (DEBUG)
        console.debug(`[combat] ${swing.kind} step=${swing.comboStep} dmg=${swing.damage}`);
    }
  }

  /**
   * Смерть (PRD §4): инвентарь вылазки остаётся трупом на месте, экипировка — на игроке.
   * Возрождение дома: полное HP, заражение сброшено (это делает сцена дома).
   * Талисман воскрешения (T-207) поднимает на месте; позже — воскрешение за монеты (T-209).
   */
  private die(): void {
    if (this.tryRevive()) return;
    if (this.offerCoinRevive()) return;
    this.finishDeath();
  }

  /**
   * Воскрешение за монеты (PRD §4): в очень сложной локации, когда талисман уже использован,
   * и только если монет хватает. Игра на паузе, пока игрок решает.
   */
  private offerCoinRevive(): boolean {
    if (this.hudMode() !== 'sortie') return false;
    const difficulty = locationInfo(this.mapKey())?.difficulty ?? 0;
    const price = coinRevivePrice(difficulty, this.revivalsUsed, this.paidRevives);
    if (price === null || session.coins < price) return false;
    this.dying = true;
    session.modalOpen = true;
    this.scene.stop(SceneKey.Inventory);
    this.scene.stop(SceneKey.Loot);
    this.scene.launch(SceneKey.ReviveOffer, {
      price,
      coins: session.coins,
      onAccept: () => {
        this.scene.resume();
        session.coins -= price;
        this.paidRevives++;
        // Монеты ушли на воскрешение — в итоге вылазки не «потеряны».
        this.coinsAtStart -= price;
        track('revive_coins', { locationId: this.mapKey(), price, paid: this.paidRevives });
        session.modalOpen = false;
        this.dying = false;
        this.player.combat.revive(REVIVE_HP_RATIO, REVIVE_GRACE_MS);
        this.cameras.main.flash(250, 240, 220, 150);
        this.hud.toast(`Монеты легли в грязь — ты снова на ногах (−${price})`, 3000);
        session.persist();
      },
      onDecline: () => {
        this.scene.resume();
        this.finishDeath();
      },
    });
    this.scene.pause();
    return true;
  }

  /** Итог вылазки для телеметрии: предметы, заработанные монеты, заражение. */
  private sortieSummary(items: Stack[]): SortieSummary {
    return {
      items: items.map((s) => ({ id: s.id, count: s.count })),
      coins: Math.max(0, session.coins - this.coinsAtStart),
      infection: Math.round(session.infection.current),
    };
  }

  /** Обычная смерть: труп, экран смерти, возрождение дома. */
  private finishDeath(): void {
    this.dying = true;
    session.modalOpen = true;
    this.scene.stop(SceneKey.Inventory);
    this.scene.stop(SceneKey.Loot);
    // Дом — безопасное место: там вещи не теряются.
    const inSortie = this.hudMode() === 'sortie';
    if (inSortie) {
      const previous = session.corpse;
      session.corpse = dropInventoryOnDeath(
        session.inventory,
        this.mapKey(),
        this.player.x,
        this.player.y,
        this.snapshotLocation(),
      );
      // Временная локация: останки — до следующего открытия окна (PRD §4).
      const unlock = locationInfo(this.mapKey())?.unlock;
      if (session.corpse && unlock) {
        session.corpse.expiresAtMs = nextWindowStart(unlock, clock.now());
      }
      // Правило второй смерти: прежние останки (если были) теряются.
      this.lostOldCorpse = previous !== null;
    }
    const sortie = this.currentSortie();
    if (sortie) {
      endSortie(sortie.id, 'death', {
        ...this.sortieSummary(session.corpse?.stacks ?? []),
        deathAt: { x: Math.round(this.player.x), y: Math.round(this.player.y) },
      });
    }
    this.showDeathScreen(inSortie);
  }

  /** Талисман из инвентаря вылазки: игрок встаёт на месте, вещи при нём, заражение остаётся. */
  private tryRevive(): boolean {
    if (this.hudMode() !== 'sortie') return false;
    const difficulty = locationInfo(this.mapKey())?.difficulty ?? 0;
    const talismans = session.inventory.count('revival_talisman');
    if (!canRevive(difficulty, this.revivalsUsed, talismans)) return false;
    session.inventory.remove('revival_talisman', 1);
    this.revivalsUsed++;
    this.player.combat.revive(REVIVE_HP_RATIO, REVIVE_GRACE_MS);
    track('revive_talisman', { locationId: this.mapKey(), used: this.revivalsUsed });
    const { x, y } = this.player;
    const ring = this.add.circle(x, y, 8).setStrokeStyle(2, REVIVE_COLOR).setDepth(20);
    this.tweens.add({
      targets: ring,
      scale: 4,
      alpha: 0,
      duration: 700,
      onComplete: () => ring.destroy(),
    });
    this.cameras.main.flash(250, 240, 220, 150);
    const left = revivalLimit(difficulty) - this.revivalsUsed;
    this.hud.toast(`Талисман рассыпался — ты снова на ногах (воскрешений осталось: ${left})`, 3000);
    session.persist();
    return true;
  }

  /** Состояние к моменту смерти (PRD §4): вариант, сундуки, убитые мобы, лут на земле, костры. */
  private snapshotLocation(): LocationSnapshot {
    const alive = new Set(this.mobs.filter((m) => m.isAlive()).map((m) => m.spawnIndex));
    const chests: (Stack[] | null)[] = this.world.chests.map(() => null);
    this.chests.forEach((c, k) => {
      const i = this.chestIndex[k];
      if (i !== undefined) chests[i] = c.snapshot();
    });
    return {
      chests,
      deadMobs: this.world.mobs
        .map((_, i) => i)
        .filter((i) => this.mobsIncluded[i] && !alive.has(i)),
      seed: this.variantSeed,
      night: this.variantNight,
      piles: this.interactables
        .filter((p): p is LootPile => p instanceof LootPile && !p.destroyed)
        .map((p) => p.state())
        .filter((p) => p.stacks.length > 0),
      bonfiresUsed: this.bonfires.flatMap((b, i) => (b.used ? [i] : [])),
    };
  }

  private showDeathScreen(itemsLeft: boolean): void {
    const shade = this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 1)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(200)
      .setAlpha(0);
    const title = addText(this, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 10, 'ТЛЕН ЗАБРАЛ ТЕБЯ', {
      size: 32,
      color: COLORS.death,
    })
      .setScrollFactor(0)
      .setDepth(201)
      .setAlpha(0);
    const lines = [];
    if (itemsLeft && session.corpse) lines.push('Вещи остались здесь. Вернись за ними.');
    if (itemsLeft && this.lostOldCorpse) lines.push('Прежние останки рассыпались в прах.');
    const subtitle = addText(this, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 18, lines.join('\n'), {
      color: COLORS.textDim,
    })
      .setAlign('center')
      .setScrollFactor(0)
      .setDepth(201)
      .setAlpha(0);
    this.tweens.add({ targets: shade, alpha: 0.75, duration: 600 });
    this.tweens.add({ targets: [title, subtitle], alpha: 1, duration: 600, delay: 300 });
    this.time.delayedCall(2800, () => fadeToScene(this, SceneKey.Home, { afterDeath: true }));
  }

  /** Останки игрока, если он погиб в этой локации. */
  private spawnCorpse(): void {
    const state = session.corpse;
    if (!state || state.locationId !== this.mapKey()) return;
    // Вылазка была брошена (перезагрузка) — место смерти неизвестно: останки у входа.
    const { spawn } = this.world;
    const placed = state.atEntrance ? { ...state, x: spawn.x + 16, y: spawn.y } : state;
    this.interactables.push(
      new Corpse(this, placed, () => {
        session.corpse = null;
        track('corpse_recovered', { locationId: this.mapKey() });
        this.hud.toast('Вещи возвращены', 2000);
      }),
    );
  }

  /** Дома заражение сбрасывается (чистый огонь очага); в вылазке растёт со скоростью локации. */
  private setupInfection(): void {
    // Очаг дома: заражение сброшено, мана восполнена (PRD §8: мана — зельем и костром).
    if (this.hudMode() === 'home') {
      session.infection.reset();
      session.mana.set(session.mana.max);
    }
    const info = locationInfo(this.mapKey());
    this.infectionRate =
      this.hudMode() === 'sortie' && info ? ratePerSecForMinutes(info.infectionMinutesToFull) : 0;
    this.events.on(INFECTION_THRESHOLD_EVENT, (text: string) => this.hud.toast(text, 2500));
    this.nightShade = this.add
      .image(0, 0, 'nightShade')
      .setScrollFactor(0)
      .setDepth(89)
      .setAlpha(0);
    this.vignette = this.add
      .image(0, 0, 'vignette')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(90)
      .setAlpha(0);
  }

  /** Тьма нарастает в сумерках; дома у очага — вполовину. */
  private tickNight(): void {
    const factor = nightFactor(clock.now());
    const strength = this.hudMode() === 'home' ? 0.5 : 1;
    const cam = this.cameras.main;
    this.nightShade
      .setPosition(this.player.x - cam.scrollX, this.player.y - cam.scrollY)
      .setAlpha(NIGHT.darkness * strength * factor);
  }

  private tickInfection(delta: number): void {
    const { infection } = session;
    if (this.infectionRate > 0) {
      // Баф еды, стадия чумы мира и ночь (PRD §5.3: ×1.5, умножается на стадию).
      const now = clock.now();
      const multiplier =
        session.foodBuff.infectionMultiplier(now) *
        stageEffects(this.plague).infection *
        this.omen.infection *
        nightScale(NIGHT.infection, nightFactor(now));
      const crossed = infection.tick(Math.min(delta, 50), this.infectionRate, multiplier);
      if (crossed) this.hud.toast(crossed, 2500);
    }
    // С 75% мир «плывёт»: пульсирующая виньетка.
    const d = infection.distortion;
    const pulse = 0.85 + 0.15 * Math.sin(this.time.now / 400);
    this.vignette.setAlpha(d > 0 ? (0.25 + 0.5 * d) * pulse : 0);
  }

  /** Сообщение в HUD для наследников (дом, локация). */
  protected toast(text: string, ms?: number): void {
    this.hud.toast(text, ms);
  }

  /** Подсказка у ближайшего сундука/кучки и открытие окна лута. */
  private updateInteraction(): void {
    this.interactables = this.interactables.filter(
      (i) => !((i instanceof LootPile || i instanceof Corpse) && i.destroyed),
    );
    for (const node of this.nodes) node.refresh();
    for (const plot of this.plots) plot.refresh();
    const target = session.modalOpen ? null : this.nearestTarget();
    if (!target) {
      this.prompt.setVisible(false);
      return;
    }
    const key = input.label('interact');
    this.prompt
      .setVisible(true)
      .setPosition(target.x, target.y - 14)
      .setText(target.actionable ? `${key} — ${target.text}` : target.text)
      .setColor(target.actionable ? COLORS.accent : COLORS.textDim);
    if (!target.actionable || !input.justPressed('interact')) return;
    // E — и «взаимодействие», и «взять всё»: окно не должно в том же кадре забрать всё.
    input.consume('interact', 'takeAll');
    if (target.loot) {
      session.modalOpen = true;
      this.scene.launch(SceneKey.Loot, { source: target.loot });
    } else {
      target.action?.act();
    }
  }

  /** Ближайшая цель для «Взаимодействия»: лут (сундук, кучка, останки) или действие (добыча). */
  private nearestTarget(): {
    x: number;
    y: number;
    text: string;
    actionable: boolean;
    loot?: Interactable;
    action?: Actionable;
  } | null {
    let best: ReturnType<ExplorationScene['nearestTarget']> = null;
    let bestDist = INTERACT_RADIUS;
    const consider = (x: number, y: number, make: () => NonNullable<typeof best> | null) => {
      const d = Math.hypot(x - this.player.x, y - this.player.y);
      if (d > bestDist) return;
      const candidate = make();
      if (!candidate) return;
      best = candidate;
      bestDist = d;
    };
    for (const loot of this.interactables) {
      consider(loot.x, loot.y, () => {
        const text = loot.prompt();
        return text ? { x: loot.x, y: loot.y, text, actionable: true, loot } : null;
      });
    }
    for (const action of this.actionables) {
      consider(action.x, action.y, () => {
        const p = action.actionPrompt();
        return p ? { x: action.x, y: action.y, ...p, action } : null;
      });
    }
    return best;
  }

  /** Окно станка; уровень станка — уровень постройки (улучшение — U в окне). */
  private openStation(kind: StationKind): void {
    const cfg = STATIONS[kind];
    session.modalOpen = true;
    this.scene.launch(SceneKey.Workbench, {
      title: cfg.title,
      recipes: cfg.recipes,
      building: kind,
    });
  }

  /** Торговец (PRD §10): купить и продать, дневные лимиты. */
  private openMerchant(merchant: MerchantId): void {
    session.modalOpen = true;
    this.scene.launch(SceneKey.Merchant, { merchant });
  }

  /** Бродячий меняла — редкая встреча (T-508). */
  private spawnWanderer(): MerchantView[] {
    const i = this.encounters.wanderer;
    const p = i === null ? undefined : this.world.wanderers[i];
    if (!p) return [];
    return [
      new MerchantView(
        this,
        p.x,
        p.y,
        MERCHANTS.wanderer.name,
        () => this.openMerchant('wanderer'),
        WANDERER_COAT,
      ),
    ];
  }

  private openStorage(): void {
    session.modalOpen = true;
    this.scene.launch(SceneKey.Storage);
  }

  /** Узлы ресурсов (участок дома). Добыча — действие игрока с кольцом прогресса. */
  private spawnNodes(): ResourceNodeView[] {
    return this.world.nodes.map(({ pos, resource }, i) => {
      if (!isResourceKind(resource)) {
        throw new Error(`Unknown resource "${resource}" on map "${this.mapKey()}"`);
      }
      return new ResourceNodeView(this, pos.x, pos.y, `${this.mapKey()}:${i}`, resource, {
        startGather: (ms, onDone) => this.player.startAction(ms, onDone),
        toast: (text) => this.hud.toast(text, 2000),
        dropNear: (x, y, itemId, count) => {
          if (isItemId(itemId)) this.spawnPile(x, y, [{ id: itemId, count }], 'Не влезло');
        },
      });
    });
  }

  /** Грядки (участок дома): посадка, рост по реальному времени, сбор. */
  private spawnPlots(): PlotView[] {
    return this.world.plots.map(
      (pos, i) =>
        new PlotView(this, pos.x, pos.y, i, {
          startAction: (ms, onDone) => this.player.startAction(ms, onDone),
          pickSeed: (onPick: (crop: CropKind) => void) => {
            session.modalOpen = true;
            this.scene.launch(SceneKey.Seeds, { onPick });
          },
          toast: (text) => this.hud.toast(text, 2000),
          dropNear: (x, y, itemId, count) => {
            if (isItemId(itemId)) this.spawnPile(x, y, [{ id: itemId, count }], 'Не влезло');
          },
        }),
    );
  }

  private spawnChests(): Chest[] {
    const snapshot = this.runSnapshot();
    this.chestIndex = [];
    return this.world.chests.flatMap(({ pos, table }, i) => {
      if (!isLootTableId(table))
        throw new Error(`Unknown loot table "${table}" on map "${this.mapKey()}"`);
      if (!this.chestsIncluded[i]) return [];
      const chest = new Chest(this, pos.x, pos.y, table);
      // Забег за вещами: сундук в том же состоянии, что при смерти.
      if (snapshot) chest.restore(snapshot.chests[i] ?? null);
      this.chestIndex.push(i);
      return [chest];
    });
  }

  /**
   * Предметы карты (записки лора). Записку, которая уже есть у игрока (инвентарь или сейф), не
   * кладём снова; журнал прочитанного — T-506. В забеге за вещами — только то, что лежало при смерти.
   */
  private spawnPickups(): void {
    if (this.runSnapshot()) return;
    const stores = [session.inventory, session.safe];
    for (const { pos, item: id } of this.world.pickups) {
      if (!isItemId(id)) throw new Error(`Unknown pickup item "${id}" on map "${this.mapKey()}"`);
      // Записку из журнала, памятную вещь и ключ, которые уже есть, не кладём снова.
      const { kind } = item(id);
      if (kind === 'note' && session.journal.has(id)) continue;
      if ((kind === 'lore' || kind === 'key') && countIn(stores, id) > 0) continue;
      this.spawnPile(
        pos.x,
        pos.y,
        [{ id, count: 1 }],
        item(id).kind === 'lore' ? 'Записка' : 'Находка',
      );
    }
  }

  /** Забег за вещами: лут на земле и догоревшие костры — как при смерти. */
  private restoreGround(): void {
    const snapshot = this.runSnapshot();
    if (!snapshot) return;
    for (const pile of snapshot.piles) this.spawnPile(pile.x, pile.y, pile.stacks, pile.name);
    for (const i of snapshot.bonfiresUsed) this.bonfires[i]?.burnDown();
  }

  private spawnPile(x: number, y: number, stacks: Stack[], name?: string): void {
    if (stacks.length === 0) return;
    this.interactables.push(new LootPile(this, x, y, stacks, name));
  }

  /** Выброшенное из инвентаря ложится на землю перед игроком. */
  private dropFromInventory(stack: Stack): void {
    const { facing } = this.player;
    this.spawnPile(
      this.player.x + facing.x * 10,
      this.player.y + facing.y * 10,
      [stack],
      'Выброшено',
    );
  }

  /** Костры (PRD §5.1): отдых снимает заражение и восполняет ману, огонь укрывает от Безликого. */
  private spawnBonfires(): BonfireView[] {
    return this.world.bonfires.map(
      (p) =>
        new BonfireView(this, p.x, p.y, {
          startRest: (ms, onDone) => this.player.startAction(ms, onDone),
          rested: () => {
            const before = session.infection.current;
            session.infection.reduce(BONFIRE.cleanse);
            session.mana.set(session.mana.max);
            const cured = Math.round(before - session.infection.current);
            this.hud.toast(
              cured > 0
                ? `Чистый огонь: −${cured} заражения, мана полна`
                : 'Чистый огонь: мана полна',
              2500,
            );
          },
        }),
    );
  }

  /** Снаряд гаснет о стены и деревья, над водой пролетает. */
  private fireProjectile(spec: ProjectileSpec): void {
    const { walls } = this.world;
    const blocks = (x: number, y: number) =>
      Boolean(walls.getTileAtWorldXY(x, y)?.properties?.opaque);
    this.projectiles.push(new Projectile(this, spec, this.player, blocks));
  }

  /** Босс арены (PRD §6): барьер на время боя, награды и откат чумы за победу. */
  private spawnBoss(): Boss | null {
    const spawn = this.world.bosses[0];
    if (!spawn) return null;
    const cfg = BOSSES[spawn.type];
    if (!cfg) throw new Error(`Unknown boss "${spawn.type}" on map "${this.mapKey()}"`);
    return new Boss(this, spawn.pos.x, spawn.pos.y, cfg, {
      target: this.player,
      nav: this.world.nav,
      fireProjectile: (spec) => this.fireProjectile(spec),
      onEngaged: () => this.closeBarrier(),
      onPhase: (line) => this.hud.toast(line, 3000),
      onDefeated: (b) => this.onBossDefeated(b),
    });
  }

  private closeBarrier(): void {
    for (const rect of this.world.barriers) {
      const wall = this.add
        .rectangle(rect.centerX, rect.centerY, rect.width, rect.height, BARRIER_COLOR, 0.45)
        .setStrokeStyle(1, BARRIER_COLOR, 0.9)
        .setDepth(6);
      this.physics.add.existing(wall, true);
      this.physics.add.collider(this.player, wall);
      this.tweens.add({ targets: wall, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });
      this.barrierWalls.push(wall);
    }
    if (this.world.barriers.length > 0) this.hud.toast('Позади сомкнулась стена Тлена.', 2500);
  }

  private onBossDefeated(boss: Boss): void {
    for (const wall of this.barrierWalls) wall.destroy();
    this.barrierWalls = [];
    const stacks = sortieLoot(LOOT_TABLES.boss_keeper, clock.now());
    // Осколок рецепта — один на игрока (лор, PRD §5.5).
    if (!session.journal.has('cure_shard_1')) stacks.push({ id: 'cure_shard_1', count: 1 });
    this.spawnPile(boss.x, boss.y, stacks, `Добыча: ${boss.cfg.name}`);
    session.recordBossVictory(boss.cfg.id, clock.now());
    track('boss_defeated', { bossId: boss.cfg.id, locationId: this.mapKey() });
    this.cameras.main.flash(400, 200, 220, 230);
    this.hud.toast(
      `${boss.cfg.name} пал. Тлен отступил: стадия чумы ниже на ${formatLongDuration(PLAGUE.stageEveryMs)}.`,
      4500,
    );
  }

  /** Конфиг моба вылазки: стадия чумы и, если выпало, «избранный» (T-508). */
  private mobConfig(base: MobConfig, index: number): MobConfig {
    const staged = scaleMob(base, this.plague);
    const scaled = {
      ...staged,
      hp: Math.round(staged.hp * this.omen.mobHp),
      damage: Math.round(staged.damage * this.omen.mobDamage),
    };
    return this.encounters.chosen === index ? chosenMob(scaled) : scaled;
  }

  /** Придёт ли Безликий в эту вылазку и когда. `?debug&faceless` — через 12 с и днём. */
  private planFaceless(): FacelessDirector | null {
    const info = locationInfo(this.mapKey());
    if (this.hudMode() !== 'sortie' || !info?.faceless) return null;
    const forced = DEBUG && new URLSearchParams(window.location.search).has('faceless');
    const spawnAt = forced
      ? 12_000
      : planFaceless(info.difficulty, this.plague, Math.random, this.omen.faceless);
    const { walls, nav } = this.world;
    return new FacelessDirector(
      {
        scene: this,
        player: this.player,
        nav,
        walls,
        canSee: (a, b) => hasLineOfSight(walls, a, b),
        toast: (text, ms) => this.hud.toast(text, ms),
        sheltered: (p) => this.bonfires.some((b) => b.shelters(p)),
        onSpawned: () => track('faceless_spawned', { locationId: this.mapKey() }),
        ignoreNight: forced,
      },
      spawnAt,
    );
  }

  private spawnMobs(): Mob[] {
    const { walls, nav } = this.world;
    const ctx: MobContext = {
      target: this.player,
      nav,
      canSee: (a, b) => hasLineOfSight(walls, a, b),
      fireProjectile: (spec) => this.fireProjectile(spec),
      dropLoot: (mob) => {
        this.spawnPile(
          mob.x,
          mob.y,
          sortieLoot(LOOT_TABLES[mob.cfg.loot], clock.now()),
          `Добыча: ${mob.cfg.name}`,
        );
      },
      detectionMultiplier: () => nightScale(NIGHT.detection, nightFactor(clock.now())),
      alertAllies: (source, radius, at) => {
        for (const mob of this.mobs) {
          if (mob === source || !mob.isAlive()) continue;
          if (Math.hypot(mob.x - source.x, mob.y - source.y) <= radius) mob.brain.notify(at);
        }
      },
    };
    // Забег за вещами: убитые до смерти мобы не возрождаются.
    const dead = new Set(this.runSnapshot()?.deadMobs ?? []);
    return this.world.mobs.flatMap(({ pos, type }, i) => {
      if (!isMobType(type)) throw new Error(`Unknown mob type "${type}" on map "${this.mapKey()}"`);
      return dead.has(i) || !this.mobsIncluded[i]
        ? []
        : [new Mob(this, pos.x, pos.y, this.mobConfig(MOB_TYPES[type], i), ctx, i)];
    });
  }

  private leaveThrough(exit: Exit): void {
    if (exit.target === 'home') {
      // Обратная дорога уже оплачена входом (PRD §3).
      const sortie = this.currentSortie();
      if (sortie) endSortie(sortie.id, 'exit', this.sortieSummary(stacksOf(session.inventory)));
      fadeToScene(this, SceneKey.Home);
      return;
    }
    const info = locationInfo(exit.target);
    if (!info || this.hudMode() !== 'home') {
      fadeToScene(this, SceneKey.Location, { locationId: exit.target });
      return;
    }
    // Из дома — экран выбора локации (T-202): условия, стоимость, забег за вещами.
    session.modalOpen = true;
    this.scene.launch(SceneKey.LocationSelect, {
      preselect: exit.target,
      onEnter: (locationId: LocationId, corpseRun: boolean, force: boolean) =>
        void this.enterLocation(locationId, corpseRun, force),
    });
  }

  /** Вход из экрана выбора: забег за вещами бесплатный, иначе — за энергию. */
  private async enterLocation(
    locationId: LocationId,
    corpseRun: boolean,
    force: boolean,
  ): Promise<void> {
    if (!OFFLINE) {
      // Вход решает сервер (T-605): условие, энергия, забег за вещами; он же выдаёт параметры.
      if (this.entering) return;
      this.entering = true;
      this.hud.toast('В дорогу…', 1500);
      const result = await startSortie(locationId, force);
      this.entering = false;
      if (!result.ok) {
        this.hud.toast(result.message, 3000);
        return;
      }
      const { sortie } = result;
      fadeToScene(this, SceneKey.Location, { locationId, corpseRun: sortie.corpseRun, sortie });
      return;
    }
    if (corpseRun) {
      fadeToScene(this, SceneKey.Location, { locationId, corpseRun: true });
      return;
    }
    const cost = LOCATIONS[locationId].energyCost;
    if (!session.spendEnergy(cost)) {
      this.hud.toast(
        notEnoughEnergyText(cost, session.energy.current(clock.now()), foodInInventory()),
      );
      return;
    }
    fadeToScene(this, SceneKey.Location, { locationId });
  }

  /** Табличка у выхода из дома: куда ведёт и сколько стоит. */
  private labelExits(): void {
    if (this.hudMode() !== 'home') return;
    for (const exit of this.world.exits) {
      const info = locationInfo(exit.target);
      if (!info) continue;
      const { centerX, centerY } = exit.area;
      const text = addText(this, centerX - 12, centerY, '', {
        originX: 1,
        color: COLORS.accent,
        hud: false,
      })
        .setAlign('right')
        .setDepth(5);
      this.exitSigns.push({ exit, text });
    }
    this.updateExitSigns();
  }

  /** Дорога ведёт к экрану выбора; если есть останки — напоминание, где они (PRD §4). */
  private updateExitSigns(): void {
    const corpse = session.corpse;
    const place = corpse ? (locationInfo(corpse.locationId)?.name ?? corpse.locationId) : null;
    for (const { text } of this.exitSigns) {
      text.setText(place ? `Дорога · выбор локации\nостанки: ${place}` : 'Дорога · выбор локации');
    }
  }
}

/** Непустые слоты хранилища. */
function stacksOf(store: { slots: (Stack | null)[] }): Stack[] {
  return store.slots.filter((s): s is Stack => s !== null);
}
