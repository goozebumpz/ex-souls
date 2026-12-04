import type { BuffKind } from '../food/FoodBuff.ts';
import type { SpellId } from '../magic/spells.ts';

/** Максимум в одной стопке инвентаря вылазки (PRD §10). */
export const MAX_STACK = 20;

export type ConsumableEffect =
  | { kind: 'heal'; amount: number }
  /** Снижает заражение (T-203/T-204). */
  | { kind: 'cureInfection'; amount: number }
  /** Восстанавливает ману (настой синецвета). */
  | { kind: 'restoreMana'; amount: number }
  /** Еда с кухни (T-306): энергия и, возможно, баф на время. */
  | { kind: 'food'; energy: number; buff?: { kind: BuffKind; durationMs: number } };

interface ItemBase {
  name: string;
  description: string;
  /** Сколько штук в стопке (не больше MAX_STACK). */
  stack: number;
  /** Цвет иконки-плейсхолдера. */
  color: number;
  /** Короткая подпись на иконке. */
  glyph: string;
}

export type ItemDef =
  | (ItemBase & { kind: 'weapon'; damage: number })
  | (ItemBase & { kind: 'armor' /** Доля снижаемого урона 0…1. */; reduction: number })
  | (ItemBase & { kind: 'consumable'; effect: ConsumableEffect; useMs: number })
  | (ItemBase & { kind: 'resource' })
  /** Лорный предмет: ничего не делает, рассказывает историю (PRD §11). */
  | (ItemBase & { kind: 'lore' })
  /** Предмет-ключ: открывает локацию (PRD §9.2). */
  | (ItemBase & { kind: 'key' })
  /** Монеты: при подборе уходят в кошелёк (PRD §10), слот не занимают. */
  | (ItemBase & { kind: 'currency' })
  /** Записка: при подборе уходит в журнал (lore/notes.ts), слот не занимает. */
  | (ItemBase & { kind: 'note' })
  /** Талисман воскрешения (PRD §4): тратится при смерти в вылазке, см. death/revival.ts. */
  | (ItemBase & { kind: 'talisman' })
  /** Руна: надевается в слот рун и даёт заклинание (PRD §8). */
  | (ItemBase & { kind: 'rune'; spell: SpellId /** 1…MAX_RUNE_RANK (T-403). */; rank: number });

type RuneDef = Extract<ItemDef, { kind: 'rune' }>;

const RANK_SUFFIX = ['', ' II', ' III'];

/** Руна ранга 2–3 (T-403): то же заклинание, сильнее; получается улучшением на верстаке. */
function rankedRune(base: RuneDef, rank: number): RuneDef {
  return {
    ...base,
    rank,
    name: `${base.name}${RANK_SUFFIX[rank - 1] ?? ''}`,
    glyph: `${base.glyph}${rank}`,
  };
}

const RUNE_PURIFY: RuneDef = {
  kind: 'rune',
  name: 'Руна очищения',
  description: 'Гладкий белый камень с выжженным знаком. Тлен отступает от того, кто держит его.',
  stack: 1,
  color: 0xd9e0f0,
  glyph: 'РО',
  spell: 'purify',
  rank: 1,
};

const RUNE_MEND: RuneDef = {
  kind: 'rune',
  name: 'Руна исцеления',
  description: 'Тёплая, как ладонь на лбу больного. Затягивает раны быстрее отвара.',
  stack: 1,
  color: 0x9fd98a,
  glyph: 'РИ',
  spell: 'mend',
  rank: 1,
};

const RUNE_WARD: RuneDef = {
  kind: 'rune',
  name: 'Руна оберега',
  description: 'Знак круга, вырезанный на кости. Удар вязнет в воздухе, не дойдя до кожи.',
  stack: 1,
  color: 0x8fb3d9,
  glyph: 'РБ',
  spell: 'ward',
  rank: 1,
};

/**
 * Предметы MVP. Позже — схема в shared/ (T-004) и конфиг с сервера (T-604).
 */
export const ITEMS = {
  rusty_cleaver: {
    kind: 'weapon',
    name: 'Ржавый тесак',
    description: 'Им рубили мясо для общей кухни. Теперь рубят то, что от людей осталось.',
    stack: 1,
    color: 0x9a9a9a,
    glyph: 'Т',
    damage: 11,
  },
  forester_axe: {
    kind: 'weapon',
    name: 'Топор лесника',
    description: 'Тяжелее тесака. Рукоять стёрта под чужую ладонь.',
    stack: 1,
    color: 0xb0a080,
    glyph: 'Ст',
    damage: 14,
  },
  iron_cleaver: {
    kind: 'weapon',
    name: 'Перекованный тесак',
    description:
      'Старый тесак, перекованный на новую злость. Держит заточку дольше, чем хозяин — надежду.',
    stack: 1,
    color: 0xb0b0c0,
    glyph: 'ПТ',
    damage: 16,
  },
  forester_jacket: {
    kind: 'armor',
    name: 'Куртка лесника',
    description: 'Пропахла дымом очага. Тлен не любит этот запах.',
    stack: 1,
    color: 0x6a5a3a,
    glyph: 'К',
    reduction: 0.1,
  },
  padded_coat: {
    kind: 'armor',
    name: 'Стёганка',
    description: 'Слои ткани, прошитые суровой ниткой. Зубы вязнут, когти скользят.',
    stack: 1,
    color: 0x8a7a5a,
    glyph: 'Сг',
    reduction: 0.18,
  },
  iron_mail: {
    kind: 'armor',
    name: 'Кольчуга',
    description: 'Тяжёлая и холодная. Тлен не прокусит железо — только то, что под ним.',
    stack: 1,
    color: 0x7a7a8a,
    glyph: 'Кч',
    reduction: 0.28,
  },
  plantain_draught: {
    kind: 'consumable',
    name: 'Отвар подорожника',
    description: 'Горький и тёплый. Затягивает раны, но не возвращает того, что забрал Тлен.',
    stack: 10,
    color: 0x5f9e4a,
    glyph: 'О',
    effect: { kind: 'heal', amount: 30 },
    useMs: 700,
  },
  antidote: {
    kind: 'consumable',
    name: 'Противоядие',
    description: 'Чистая соль и зола. Отгоняет Тлен на время.',
    stack: 10,
    color: 0xd9d0b0,
    glyph: 'П',
    effect: { kind: 'cureInfection', amount: 40 },
    useMs: 700,
  },
  baked_turnip: {
    kind: 'consumable',
    name: 'Печёная репа',
    description: 'Из золы очага, с угольной коркой. Сил прибавляет, больше ничего.',
    stack: 10,
    color: 0xb07a50,
    glyph: 'ПР',
    effect: { kind: 'food', energy: 15 },
    useMs: 1200,
  },
  turnip_stew: {
    kind: 'consumable',
    name: 'Похлёбка из репы',
    description: 'Горячая, с горькой травой. После неё Тлен цепляется к телу не так охотно.',
    stack: 10,
    color: 0x9a8a50,
    glyph: 'Пх',
    effect: { kind: 'food', energy: 25, buff: { kind: 'sated', durationMs: 20 * 60_000 } },
    useMs: 1200,
  },
  hearty_stew: {
    kind: 'consumable',
    name: 'Густое рагу',
    description: 'Томилось в железном котле полдня. Ноги после него не устают.',
    stack: 10,
    color: 0x8a5a3a,
    glyph: 'Рг',
    effect: { kind: 'food', energy: 40, buff: { kind: 'vigor', durationMs: 20 * 60_000 } },
    useMs: 1200,
  },
  wood: {
    kind: 'resource',
    name: 'Дерево',
    description: 'Сухие ветки и обломки заборов.',
    stack: MAX_STACK,
    color: 0x7a5a3a,
    glyph: 'Д',
  },
  iron_ore: {
    kind: 'resource',
    name: 'Железная руда',
    description: 'Тяжёлая и холодная. Печь сделает из неё металл.',
    stack: MAX_STACK,
    color: 0x6a6a7a,
    glyph: 'Ж',
  },
  stone: {
    kind: 'resource',
    name: 'Камень',
    description: 'Серый, тяжёлый, честный. Из него печь и стены.',
    stack: MAX_STACK,
    color: 0x8a8a8a,
    glyph: 'Км',
  },
  cloth: {
    kind: 'resource',
    name: 'Ткань',
    description: 'Обрывки рубах и занавесок. Чистые — редкость.',
    stack: MAX_STACK,
    color: 0xa08a7a,
    glyph: 'Тк',
  },
  shepherd_bell: {
    kind: 'lore',
    name: 'Колокольчик пастуха',
    description:
      'Язычок обмотан тряпкой, чтобы не звенел. Кто-то очень не хотел, чтобы его услышали.',
    stack: 1,
    color: 0xc0a050,
    glyph: 'Кл',
  },
  note_curfew: {
    kind: 'note',
    name: 'Объявление старосты',
    description:
      'После заката не выходить. Огонь в домах не гасить. Если постучат — не открывать, даже если голос знакомый. Особенно если знакомый.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_elder: {
    kind: 'note',
    name: 'Жалоба старосты',
    description:
      'Орден забрал из колодца последний огонь «для общего блага». Обещали вернуть к зиме. Зима пришла, а они — нет. Дети спят в шапках.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_rhyme: {
    kind: 'note',
    name: 'Детская считалочка',
    description:
      'Тихий гость идёт к теплу, нет лица, а шаг всё ближе. Кто погасит свет в углу — тот его уже не увидит. Почерк неровный, детский.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_crypt_entrance: {
    kind: 'note',
    name: 'Запись у входа в склеп',
    description:
      'Нацарапано на камне у самого порога: «Печать держит, пока горит зола. Зола гаснет. Кто прочтёт — не задерживайся». Ниже — ещё одна строка, стёртая ладонью.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  ash_blade: {
    kind: 'weapon',
    name: 'Зольный клинок',
    description:
      'Лезвие из чёрного металла, тёплое на ощупь. Склеп отдаёт его неохотно: такие клинки клали в гроб, а не в руку.',
    stack: 1,
    color: 0x6a6a7a,
    glyph: 'ЗК',
    damage: 18,
  },
  keeper_essence: {
    kind: 'resource',
    name: 'Эссенция Хранителя',
    description:
      'Сгусток холодного света из груди Хранителя. Пахнет колодезной водой. Нужна для рун Очищения высшего ранга.',
    stack: 10,
    color: 0x9fd0e0,
    glyph: 'ЭХ',
  },
  cure_shard_1: {
    kind: 'note',
    name: 'Рецепт Лекарства (осколок 1)',
    description:
      'Обрывок страницы: «…чистая соль, зола из живого огня и вода, которую не черпали…». Остальное сгорело. Хранитель берёг это до конца.',
    stack: 1,
    color: 0xe0d8b0,
    glyph: 'Рц',
  },
  note_forester: {
    kind: 'note',
    name: 'Дневник лесника',
    description: 'Мой почерк, только моложе. Страницы пахнут дымом сторожки.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_order_letter: {
    kind: 'note',
    name: 'Письмо Ордену',
    description: 'Сургуч сломан, письмо вернули. На полях — чужая рука.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_keeper: {
    kind: 'note',
    name: 'Записка Хранителя',
    description: 'Сложена вчетверо и придавлена камнем у колодца. Бумага влажная.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_antidote: {
    kind: 'note',
    name: 'Рецепт противоядия (часть 1)',
    description: 'Половина листа из лекарской книги. Вторая половина где-то ещё.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_priest: {
    kind: 'note',
    name: 'Страницы журнала жреца',
    description: 'Вырваны аккуратно, будто кто-то хотел, чтобы их нашли.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_faceless: {
    kind: 'note',
    name: 'Наблюдения о Безликом',
    description: 'Записи углём на обрывке мешковины. Последняя строка не дописана.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  note_bren: {
    kind: 'note',
    name: 'Письмо Брена',
    description: 'Короткое письмо без конверта. Подписано одной буквой.',
    stack: 1,
    color: 0xd8cfb0,
    glyph: 'Зп',
  },
  coins: {
    kind: 'currency',
    name: 'Монеты',
    description: 'Старые монеты Ордена, стёртые до блеска. Брен берёт их без вопросов.',
    stack: MAX_STACK,
    color: 0xd8b040,
    glyph: 'Мн',
  },
  rune_purify: RUNE_PURIFY,
  rune_purify_2: rankedRune(RUNE_PURIFY, 2),
  rune_purify_3: rankedRune(RUNE_PURIFY, 3),
  rune_mend: RUNE_MEND,
  rune_mend_2: rankedRune(RUNE_MEND, 2),
  rune_mend_3: rankedRune(RUNE_MEND, 3),
  rune_ward: RUNE_WARD,
  rune_ward_2: rankedRune(RUNE_WARD, 2),
  rune_ward_3: rankedRune(RUNE_WARD, 3),
  mana_draught: {
    kind: 'consumable',
    name: 'Настой синецвета',
    description: 'Холодный и горький. Возвращает силы, которыми зажигают руны.',
    stack: 10,
    color: 0x4a6ab0,
    glyph: 'Н',
    effect: { kind: 'restoreMana', amount: 25 },
    useMs: 700,
  },
  revival_talisman: {
    kind: 'talisman',
    name: 'Талисман воскрешения',
    description:
      'Железный сосуд, внутри тлеет уголёк души. Зажигает её заново, когда Тлен уже задул. Угольков мало.',
    stack: 5,
    color: 0xd0b060,
    glyph: 'Тл',
  },
  crypt_seal: {
    kind: 'key',
    name: 'Печать склепа',
    description: 'Холодный восковой круг с оттиском колокола. Открывает путь к Чумному хранителю.',
    stack: 1,
    color: 0xa04a4a,
    glyph: 'Пч',
  },
  iron_ingot: {
    kind: 'resource',
    name: 'Слиток железа',
    description: 'Руда, прошедшая через печь. Из неё — оружие и броня получше.',
    stack: MAX_STACK,
    color: 0x9a9aa8,
    glyph: 'Сл',
  },
  herb: {
    kind: 'resource',
    name: 'Трава',
    description: 'Растёт там, где Тлен ещё не дошёл до корней.',
    stack: MAX_STACK,
    color: 0x4a8a4a,
    glyph: 'Тр',
  },
  turnip: {
    kind: 'resource',
    name: 'Репа',
    description: 'С грядки у очага. Сырой не наешься — на кухне из неё готовят еду.',
    stack: MAX_STACK,
    color: 0xc07ab0,
    glyph: 'Рп',
  },
  turnip_seed: {
    kind: 'resource',
    name: 'Семена репы',
    description: 'Горсть мелких тёмных зёрен из чьего-то погреба. Посадить на грядку.',
    stack: MAX_STACK,
    color: 0x8a6a5a,
    glyph: 'сР',
  },
  herb_seed: {
    kind: 'resource',
    name: 'Семена травы',
    description: 'Сухие метёлки с последнего чистого луга. Посадить на грядку.',
    stack: MAX_STACK,
    color: 0x6a7a4a,
    glyph: 'сТ',
  },
} satisfies Record<string, ItemDef>;

export type ItemId = keyof typeof ITEMS;

export function isItemId(value: string): value is ItemId {
  return value in ITEMS;
}

export function item(id: ItemId): ItemDef {
  return ITEMS[id];
}

/** Размер стопки в инвентаре вылазки. */
export function stackLimit(id: ItemId): number {
  return Math.min(ITEMS[id].stack, MAX_STACK);
}
