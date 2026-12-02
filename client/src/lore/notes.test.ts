import { item } from '@ex-souls/shared/items/catalog.ts';
import { describe, expect, it } from 'vitest';
import { NOTES } from './notes.ts';

const MAPS = import.meta.glob<string>('../../public/maps/*.tmj', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** Записки, лежащие на картах (объекты `pickup`). */
function placedNotes(): Set<string> {
  const placed = new Set<string>();
  for (const raw of Object.values(MAPS)) {
    const map = JSON.parse(raw) as {
      layers: { objects?: { name: string; properties?: { name: string; value: unknown }[] }[] }[];
    };
    for (const layer of map.layers)
      for (const o of layer.objects ?? [])
        if (o.name === 'pickup')
          placed.add(String(o.properties?.find((p) => p.name === 'item')?.value));
  }
  return placed;
}

describe('Журнал: записки', () => {
  it('12 записок (lore.md), все — предметы-записки, без повторов', () => {
    expect(NOTES).toHaveLength(12);
    expect(new Set(NOTES.map((n) => n.item)).size).toBe(12);
    for (const n of NOTES) expect(item(n.item).kind, n.item).toBe('note');
  });

  it('каждую можно найти: лежит на карте или даёт босс', () => {
    const placed = placedNotes();
    const fromBoss = new Set(['cure_shard_1']);
    for (const n of NOTES) expect(placed.has(n.item) || fromBoss.has(n.item), n.item).toBe(true);
  });

  it('текст помещается в окно журнала', () => {
    for (const n of NOTES) expect(n.text.length, n.item).toBeLessThanOrEqual(330);
  });
});
