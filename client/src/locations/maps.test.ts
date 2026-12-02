import { isItemId } from '@ex-souls/shared/items/catalog.ts';
import { LOCATION_IDS, LOCATIONS } from '@ex-souls/shared/locations/config.ts';
import { isLootTableId } from '@ex-souls/shared/loot/tables.ts';
import { isMobType } from '@ex-souls/shared/mobs/types.ts';
import { describe, expect, it } from 'vitest';
import { BOSSES } from '../boss/keeper.ts';

interface TiledObject {
  name: string;
  x: number;
  y: number;
  properties?: { name: string; value: unknown }[];
}

const prop = (o: TiledObject, name: string) => o.properties?.find((p) => p.name === name)?.value;

/** Карты как текст: Vite отдаёт их и в тестах (vitest). */
const MAPS = import.meta.glob<string>('../../public/maps/*.tmj', {
  eager: true,
  query: '?raw',
  import: 'default',
});

function load(map: string) {
  const raw = MAPS[`../../public/maps/${map}.tmj`];
  if (raw === undefined) throw new Error(`map ${map} not found`);
  const json = JSON.parse(raw) as {
    width: number;
    layers: { name: string; data?: number[]; objects?: TiledObject[] }[];
  };
  const walls = json.layers.find((l) => l.name === 'walls')?.data ?? [];
  const objects = json.layers.find((l) => l.name === 'objects')?.objects ?? [];
  const blocked = (o: TiledObject) =>
    (walls[Math.floor(o.y / 16) * json.width + Math.floor(o.x / 16)] ?? 0) !== 0;
  return { objects, blocked };
}

describe('Карты играбельных локаций', () => {
  for (const id of LOCATION_IDS.filter((l) => LOCATIONS[l].playable)) {
    it(`${id}: объекты валидны; где ходит Безликий — не меньше двух выходов (PRD §5.4)`, () => {
      const { objects, blocked } = load(LOCATIONS[id].map);
      expect(objects.filter((o) => o.name === 'spawn')).toHaveLength(1);
      const exits = objects.filter((o) => o.name === 'exit').length;
      expect(exits).toBeGreaterThanOrEqual(LOCATIONS[id].faceless ? 2 : 1);
      for (const o of objects) {
        if (o.name === 'exit' || o.name === 'barrier') continue;
        if (o.name === 'boss') expect(BOSSES[String(prop(o, 'type'))], 'boss type').toBeDefined();
        expect(blocked(o), `${o.name} at ${o.x},${o.y} on a wall`).toBe(false);
        if (o.name === 'mob')
          expect(isMobType(String(prop(o, 'type'))), String(prop(o, 'type'))).toBe(true);
        if (o.name === 'chest')
          expect(isLootTableId(String(prop(o, 'table'))), String(prop(o, 'table'))).toBe(true);
        if (o.name === 'pickup')
          expect(isItemId(String(prop(o, 'item'))), String(prop(o, 'item'))).toBe(true);
        const pool = prop(o, 'pool');
        if (typeof pool === 'string') expect(LOCATIONS[id].pools, pool).toHaveProperty(pool);
      }
    });
  }
});
