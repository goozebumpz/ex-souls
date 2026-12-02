import type { VariantTags } from '@ex-souls/shared/locations/variant.ts';
import Phaser from 'phaser';
import { NavGrid } from './NavGrid.ts';

/** Имя тайлсета в Tiled-картах и ключ его текстуры (загружается в BootScene). */
export const TILESET_NAME = 'placeholder';
export const TILESET_TEXTURE = 'tiles-placeholder';

/** Карта дома; карты локаций берутся из их конфига (`LocationInfo.map`). */
export const HOME_MAP = 'home';

export interface Exit {
  area: Phaser.Geom.Rectangle;
  /** 'home' — домой, иначе id локации. */
  target: string;
}

export interface MobSpawn {
  pos: Phaser.Math.Vector2;
  /** Тип моба из свойства `type` (по умолчанию husk). */
  type: string;
  /** Теги варианта: `pool`, `chance`, `night` (см. locations/variant.ts). */
  tags: VariantTags;
}

export interface ChestSpawn {
  pos: Phaser.Math.Vector2;
  /** Таблица дропа из свойства `table`. */
  table: string;
  tags: VariantTags;
}

export interface BossSpawn {
  pos: Phaser.Math.Vector2;
  /** Тип босса из свойства `type` (boss/keeper.ts). */
  type: string;
}

/** Предмет, лежащий на карте в определённом месте (записки и т. п.). */
export interface PickupSpawn {
  pos: Phaser.Math.Vector2;
  /** Предмет из свойства `item`. */
  item: string;
}

export interface NodeSpawn {
  pos: Phaser.Math.Vector2;
  /** Вид ресурса из свойства `resource` (wood/stone/iron). */
  resource: string;
}

export interface StationSpawn {
  pos: Phaser.Math.Vector2;
  /** Вид станка из свойства `kind` (workbench, furnace). */
  kind: string;
}

export interface World {
  map: Phaser.Tilemaps.Tilemap;
  walls: Phaser.Tilemaps.TilemapLayer;
  spawn: Phaser.Math.Vector2;
  exits: Exit[];
  /** Точки тренировочных манекенов. */
  dummies: Phaser.Math.Vector2[];
  /** Точки манекенов-спаррингов (бьют в ответ). */
  sparrings: Phaser.Math.Vector2[];
  mobs: MobSpawn[];
  chests: ChestSpawn[];
  /** Узлы ресурсов (на участке дома). */
  nodes: NodeSpawn[];
  /** Сейф (на участке дома). */
  safes: Phaser.Math.Vector2[];
  /** Станки дома: верстак, печь и т. д. */
  stations: StationSpawn[];
  /** Площадка постройки «Грядки» (табличка: построить, улучшить). */
  gardens: Phaser.Math.Vector2[];
  /** Грядки в порядке открытия уровнями постройки. */
  plots: Phaser.Math.Vector2[];
  /** Торговец (дом). */
  /** Точки, где может стоять бродячий меняла (редкая встреча, T-508). */
  wanderers: Phaser.Math.Vector2[];
  merchants: Phaser.Math.Vector2[];
  /** Боссы (арена). */
  bosses: BossSpawn[];
  /** Барьер арены (PRD §6): прямоугольники, которые закрываются, когда босс заметил игрока. */
  barriers: Phaser.Geom.Rectangle[];
  /** Предметы на карте: записки лора (PRD §11). */
  pickups: PickupSpawn[];
  /** Костры с чистым огнём (в локациях). */
  bonfires: Phaser.Math.Vector2[];
  /** Сетка проходимости для поиска пути мобов. */
  nav: NavGrid;
}

/**
 * Строит мир из Tiled-карты. Ожидаемая структура карты:
 * - слой `ground` — пол;
 * - слой `walls` — препятствия, тайлы со свойством `collides`; `opaque` — ещё и закрывают обзор
 *   (стены, деревья; вода — нет);
 * - объектный слой `objects`: точка `spawn`, прямоугольники `exit` со строковым свойством `target`,
 *   точки `dummy` (тренировочный манекен), `sparring` (манекен, который бьёт в ответ),
 *   `mob` со строковым свойством `type`, `chest` со строковым свойством `table`,
 *   `node` со строковым свойством `resource`, точка `safe`, `station` со свойством `kind`,
 *   точка `garden` (табличка грядок) и точки `plot` (грядки; открываются по порядку в слое).
 */
export function createWorld(scene: Phaser.Scene, key: string): World {
  const map = scene.make.tilemap({ key });
  const tileset = map.addTilesetImage(TILESET_NAME, TILESET_TEXTURE);
  if (!tileset) throw new Error(`Map "${key}": tileset "${TILESET_NAME}" not found`);

  const ground = map.createLayer('ground', tileset);
  const walls = map.createLayer('walls', tileset);
  if (!ground || !walls) throw new Error(`Map "${key}": layers "ground" and "walls" are required`);
  // Phaser 4 может вернуть TilemapGPULayer (только отрисовка); для коллизий нужен обычный слой.
  if (!(walls instanceof Phaser.Tilemaps.TilemapLayer)) {
    throw new Error(`Map "${key}": layer "walls" must be a regular TilemapLayer`);
  }
  walls.setCollisionByProperty({ collides: true });

  const objects = map.getObjectLayer('objects')?.objects ?? [];
  const spawnObj = objects.find((o) => o.name === 'spawn');
  if (!spawnObj) throw new Error(`Map "${key}": object "spawn" is required`);

  const exits = objects
    .filter((o) => o.name === 'exit')
    .map((o) => ({
      area: new Phaser.Geom.Rectangle(o.x, o.y, o.width, o.height),
      target: String(readProperty(o, 'target') ?? 'home'),
    }));

  const { widthInPixels: w, heightInPixels: h } = map;
  scene.physics.world.setBounds(0, 0, w, h);
  scene.cameras.main.setBounds(0, 0, w, h);

  const points = (name: string) =>
    objects.filter((o) => o.name === name).map((o) => new Phaser.Math.Vector2(o.x, o.y));

  const nav = new NavGrid(map.width, map.height, map.tileWidth, (tx, ty) =>
    Boolean(walls.getTileAt(tx, ty)?.collides),
  );

  return {
    map,
    walls,
    nav,
    spawn: new Phaser.Math.Vector2(spawnObj.x, spawnObj.y),
    exits,
    dummies: points('dummy'),
    sparrings: points('sparring'),
    safes: points('safe'),
    gardens: points('garden'),
    plots: points('plot'),
    bonfires: points('bonfire'),
    merchants: points('merchant'),
    wanderers: points('wanderer'),
    bosses: objects
      .filter((o) => o.name === 'boss')
      .map((o) => ({
        pos: new Phaser.Math.Vector2(o.x, o.y),
        type: String(readProperty(o, 'type') ?? 'keeper'),
      })),
    barriers: objects
      .filter((o) => o.name === 'barrier')
      .map((o) => new Phaser.Geom.Rectangle(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0)),
    pickups: objects
      .filter((o) => o.name === 'pickup')
      .map((o) => ({
        pos: new Phaser.Math.Vector2(o.x, o.y),
        item: String(readProperty(o, 'item') ?? ''),
      })),
    stations: objects
      .filter((o) => o.name === 'station')
      .map((o) => ({
        pos: new Phaser.Math.Vector2(o.x, o.y),
        kind: String(readProperty(o, 'kind') ?? 'workbench'),
      })),
    mobs: objects
      .filter((o) => o.name === 'mob')
      .map((o) => ({
        pos: new Phaser.Math.Vector2(o.x, o.y),
        type: String(readProperty(o, 'type') ?? 'husk'),
        tags: readTags(o),
      })),
    chests: objects
      .filter((o) => o.name === 'chest')
      .map((o) => ({
        pos: new Phaser.Math.Vector2(o.x, o.y),
        table: String(readProperty(o, 'table') ?? 'chest_village'),
        tags: readTags(o),
      })),
    nodes: objects
      .filter((o) => o.name === 'node')
      .map((o) => ({
        pos: new Phaser.Math.Vector2(o.x, o.y),
        resource: String(readProperty(o, 'resource') ?? 'wood'),
      })),
  };
}

/** Шаг проверки прямой видимости, px. */
const SIGHT_STEP = 4;

/** Есть ли прямая видимость между точками: луч не проходит через непрозрачные тайлы (`opaque`). */
export function hasLineOfSight(
  walls: Phaser.Tilemaps.TilemapLayer,
  a: { x: number; y: number },
  b: { x: number; y: number },
): boolean {
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.ceil(distance / SIGHT_STEP);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tile = walls.getTileAtWorldXY(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    if (tile?.properties?.opaque) return false;
  }
  return true;
}

/** Теги варианта из свойств объекта: `pool` (строка), `chance` (0…1), `night` (bool). */
function readTags(obj: Phaser.Types.Tilemaps.TiledObject): VariantTags {
  const tags: VariantTags = {};
  const pool = readProperty(obj, 'pool');
  if (typeof pool === 'string' && pool) tags.pool = pool;
  const chance = readProperty(obj, 'chance');
  if (typeof chance === 'number') tags.chance = chance;
  if (readProperty(obj, 'night') === true) tags.night = true;
  return tags;
}

function readProperty(obj: Phaser.Types.Tilemaps.TiledObject, name: string): unknown {
  const props = obj.properties as { name: string; value: unknown }[] | undefined;
  return props?.find((p) => p.name === name)?.value;
}
