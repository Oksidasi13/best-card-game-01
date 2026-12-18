// cards.js — the deck's raw material: four elemental suits, their look,
// the advantage cycle between them, and how a fresh shuffled deck is built.
// No DOM and no game flow live here; render.js draws what this file describes.

// Each suit is told apart three ways at once — colour, icon shape, and the
// silhouette of its card frame — so a card reads at thumbnail size and for
// colour-blind players. `icon` is an inline SVG path drawn on a 64x64 grid.
export const SUITS = {
  ember: {
    id: 'ember', name: 'Ember', beats: 'leaf',
    color: '#e64b1f', deep: '#8f2408', pale: '#ffe3cf', glow: '#ffb37a',
    icon: 'M32 4 C38 16 50 22 50 38 a18 18 0 1 1 -36 0 C14 26 22 20 26 12 c2 6 5 9 9 11 C33 15 31 9 32 4 Z',
    names: ['Spark Pup', 'Cinder Imp', 'Ash Runner', 'Coal Knight', 'Flame Dancer',
            'Pyre Hound', 'Magma Ox', 'Sun Herald', 'Emberfall Dragon'],
  },
  wave: {
    id: 'wave', name: 'Wave', beats: 'ember',
    color: '#1478c8', deep: '#0a4376', pale: '#d7efff', glow: '#8fd0ff',
    icon: 'M32 4 C32 4 12 28 12 42 a20 16 0 0 0 40 0 C52 28 32 4 32 4 Z M22 44 a10 7 0 0 0 10 6',
    names: ['Puddle Sprite', 'Rain Scout', 'Brook Singer', 'Tide Guard', 'Mist Archer',
            'River Serpent', 'Storm Caller', 'Deep Leviathan', 'Moonlit Tsunami'],
  },
  leaf: {
    id: 'leaf', name: 'Leaf', beats: 'stone',
    color: '#2e9e44', deep: '#145c26', pale: '#dcf6d8', glow: '#a5e8a0',
    icon: 'M54 10 C30 12 14 26 12 50 c-1 6 2 8 6 6 C42 52 54 34 54 10 Z M16 52 C26 38 38 26 50 16',
    names: ['Seed Mouse', 'Sprout Cub', 'Fern Archer', 'Thorn Squire', 'Bloom Witch',
            'Vine Panther', 'Elder Treant', 'Grove Titan', 'Worldtree Warden'],
  },
  stone: {
    id: 'stone', name: 'Stone', beats: 'wave',
    color: '#7a4fc9', deep: '#40206e', pale: '#eadfff', glow: '#c4a6ff',
    icon: 'M32 4 L56 26 L44 58 L20 58 L8 26 Z M8 26 L56 26 M32 4 L24 26 L32 58 M32 4 L42 26',
    names: ['Pebble Golem', 'Dust Mole', 'Shard Bat', 'Granite Guard', 'Crystal Seer',
            'Boulder Ram', 'Obsidian Knight', 'Mountain King', 'Starfall Colossus'],
  },
};

export const SUIT_IDS = Object.keys(SUITS);

/** True when suit `a` has elemental advantage over suit `b`. */
export function beats(a, b) {
  return SUITS[a].beats === b;
}

/** The suit that counters `suit` (the one whose `beats` points at it). */
export function counterSuit(suit) {
  return SUIT_IDS.find((id) => SUITS[id].beats === suit);
}

/**
 * Effective power of a card facing `foe` (or null for an empty lane):
 * advantage doubles it, disadvantage halves it (rounded down, minimum 1).
 * `bonus` is combo power already earned, added before the multiplier so a
 * chained advantaged card is the game's biggest swing.
 */
export function effectivePower(card, foe) {
  const base = card.power + (card.bonus || 0);
  if (!foe) return base;
  if (beats(card.suit, foe.suit)) return base * 2;
  if (beats(foe.suit, card.suit)) return Math.max(1, Math.floor(base / 2));
  return base;
}

/** Multiplier label for the table preview: 'x2', '1/2', or '' when neutral. */
export function multiplierLabel(card, foe) {
  if (!foe) return '';
  if (beats(card.suit, foe.suit)) return '×2';
  if (beats(foe.suit, card.suit)) return '½';
  return '';
}

// Energy cost grows slower than power, so big cards are efficient but a hand
// of only giants cannot be played in one turn — the core drafting tension.
function costFor(power) {
  return power <= 2 ? 1 : power <= 5 ? 2 : power <= 7 ? 3 : 4;
}

let nextId = 1;

/** One card object. `power` is the big printed number, 1–9. */
export function makeCard(suit, power) {
  const s = SUITS[suit];
  return {
    id: nextId++,
    suit,
    power,
    cost: costFor(power),
    name: s.names[power - 1],
    bonus: 0,
  };
}

/**
 * A 36-card deck: every suit at every power 1–9, shuffled with the supplied
 * rng (Math.random in play, a seeded stub in the screenshot states so the
 * cover shot is identical on every capture).
 */
export function buildDeck(rng = Math.random) {
  const deck = [];
  for (const suit of SUIT_IDS) {
    for (let power = 1; power <= 9; power++) deck.push(makeCard(suit, power));
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
