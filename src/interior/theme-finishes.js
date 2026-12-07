// Room finishes a theme brings to 168C 확장형 (우리 집): real catalog products
// (src/interior/finish-catalog.js) per room, so they show in 인테리어 → 마감 and the estimate.
// A palette has a base table every concept uses; a 집들이 lays its own picks (read off its
// photos) over that base when applied in its own palette. 112A keeps the palette's whole-home
// wall tint and floor preset instead.

/** The 168C rooms a theme finishes. Bathrooms, balconies and built-in storage keep the model's. */
export const ROOMS_168C = ['living-kitchen-hall', 'bedroom-1', 'bedroom-2', 'bedroom-3', 'primary', 'dressing'];

const L = 'living-kitchen-hall';
// One wall and floor for every room, with the living room set apart. `accent` is the living room's
// feature wall: the wall behind the dining table, between the kitchen and the living room.
const rooms = ({ wall, floor, living = {}, bedrooms = {}, primary = {} }) => ({
  [L]: { wall, floor, ...living },
  'bedroom-1': { wall, floor, ...bedrooms }, 'bedroom-2': { wall, floor, ...bedrooms }, 'bedroom-3': { wall, floor, ...bedrooms },
  primary: { wall, floor, ...bedrooms, ...primary }, dressing: { wall, floor, ...bedrooms, ...primary },
});

/** Base table per palette (src/concepts/catalog.js PALETTES): its wall color, floor and mood. */
export const PALETTE_FINISHES_168C = {
  'oat-oak': rooms({ wall: 'wp-silk-ivory', floor: 'fl-oak-natural', living: { accent: 'wp-fabric-oat' }, primary: { wall: 'wp-silk-linen' } }),
  'sage-white': rooms({ wall: 'wp-silk-white', floor: 'fl-oak-white', living: { accent: 'wp-silk-sage' } }),
  'cream-pastel': rooms({ wall: 'wp-silk-ivory', floor: 'fl-oak-white', bedrooms: { wall: 'wp-silk-blush' }, primary: { wall: 'wp-silk-ivory' } }),
  'greige-terracotta': rooms({ wall: 'wp-silk-greige', floor: 'fl-oak-natural', living: { floor: 'tl-travertine', accent: 'pa-terracotta' } }),
  'charcoal-green': rooms({ wall: 'wp-silk-cool-gray', floor: 'fl-oak-gray', living: { wall: 'pa-micro', floor: 'tl-concrete', accent: 'pa-green' } }),
  'ivory-charcoal': rooms({ wall: 'wp-silk-white', floor: 'fl-oak-gray', living: { floor: 'tl-porcelain-warm', accent: 'tl-concrete' }, primary: { wall: 'wp-silk-linen' } }),
  'burgundy-brass': rooms({ wall: 'wp-silk-ivory', floor: 'fl-herringbone-oak', living: { wall: 'wp-silk-stripe', accent: 'wp-silk-geo' }, primary: { wall: 'wp-silk-stripe' } }),
  'stone-blue': rooms({ wall: 'wp-silk-cool-gray', floor: 'fl-oak-gray', living: { wall: 'wp-silk-white', floor: 'tl-porcelain-warm', accent: 'wp-silk-blue' }, primary: { wall: 'wp-silk-blue' } }),
  'walnut-navy': rooms({ wall: 'wp-silk-greige', floor: 'fl-walnut', living: { accent: 'pa-navy' } }),
  'white-oak': rooms({ wall: 'wp-silk-white', floor: 'fl-oak-natural' }),
  'stone-walnut': rooms({ wall: 'wp-silk-white', floor: 'fl-walnut', living: { wall: 'pa-greige', accent: 'tl-dark-stone' } }),
  'gray-olive': rooms({ wall: 'wp-silk-cool-gray', floor: 'fl-oak-natural' }),
};

/** Per 집들이: the rooms and faces its photos call for, over its palette's base table. */
export const TOUR_FINISHES_168C = {
  // White painted walls over warm natural oak boards.
  'mountain-white': { [L]: { wall: 'pa-white', floor: 'fl-oak-natural' } },
  // Cool gray walls (the photo's), light oak; the bedroom matches.
  'olive-piano': { [L]: { wall: 'wp-silk-cool-gray', floor: 'fl-oak-natural' }, primary: { wall: 'wp-silk-cool-gray', floor: 'fl-oak-natural' } },
  // Dark stone tile on every living room and kitchen wall (TV wall, behind the sofa, kitchen), as
  // the photos and the 112A wall colour show; dark walnut floors throughout (the plain walnut
  // reads orange beside them); light gray wallpaper in the bedrooms.
  'stone-walnut': { [L]: { wall: 'tl-black-stone', floor: 'fl-walnut-dark', accent: 'tl-black-stone' },
    ...Object.fromEntries(['primary', 'dressing', 'bedroom-1', 'bedroom-2', 'bedroom-3'].map((room) => [room, { wall: 'wp-silk-cool-gray', floor: 'fl-walnut-dark' }])) },
  // A rose baby room and a blue-grey room for the older child, white walls and pale oak elsewhere.
  'pink-nursery': { [L]: { wall: 'wp-silk-white', floor: 'fl-oak-white' }, 'bedroom-1': { wall: 'pa-rose' }, 'bedroom-2': { wall: 'pa-blue-gray' },
    primary: { wall: 'wp-silk-white', floor: 'fl-oak-white' } },
  // Marble behind the dining table, greige walls on walnut floors.
  'river-view': { [L]: { wall: 'pa-greige', floor: 'fl-walnut', accent: 'tl-calacatta' }, primary: { wall: 'pa-greige', floor: 'fl-walnut' } },
  // Warm cream walls with a sage wall, natural oak.
  'golden-dog': { [L]: { wall: 'pa-warm', floor: 'fl-oak-natural', accent: 'wp-silk-sage' }, primary: { wall: 'pa-warm', floor: 'fl-oak-natural' } },
  // A hotel lounge: greige walls over a travertine floor with a terracotta wall, a taupe bedroom on smoky boards, a terracotta study.
  'hotel-condo': { [L]: { wall: 'wp-silk-greige', floor: 'tl-travertine', accent: 'pa-terracotta' }, primary: { wall: 'pa-greige', floor: 'fl-oak-gray' }, 'bedroom-3': { wall: 'pa-terracotta', floor: 'fl-oak-natural' } },
  // Mauve taupe walls on herringbone.
  'mauve-gallery': { [L]: { wall: 'pa-mauve-deep', floor: 'fl-herringbone-oak' }, primary: { wall: 'pa-mauve-deep', floor: 'fl-herringbone-oak' } },
  // Blush walls with a mocha wall (the photos' pink accents on white), natural oak. 168C's sofa wall
  // is one face with the corridor, so the pink goes on the whole room and the mocha on the feature wall.
  'pink-small': { [L]: { wall: 'wp-silk-blush', floor: 'fl-oak-natural', accent: 'pa-mocha' }, primary: { wall: 'wp-silk-white', floor: 'fl-oak-natural' }, 'bedroom-1': { wall: 'pa-rose' } },
  // Pale cool grey walls over smoky grey boards.
  'cat-gray': { [L]: { wall: 'wp-silk-cool-gray', floor: 'fl-oak-gray' }, primary: { wall: 'wp-silk-cool-gray', floor: 'fl-oak-gray' } },
  // White walls and pale oak, the green tile of the photos' kitchen on the wall by the table.
  'oak-officetel': { [L]: { wall: 'wp-silk-white', floor: 'fl-oak-white', accent: 'tl-zellige-green' }, primary: { wall: 'wp-silk-white', floor: 'fl-oak-white' } },
  // Warm white walls with a sage wall, oak boards under the plants.
  'plant-jungle': { [L]: { wall: 'wp-silk-ivory', floor: 'fl-oak-natural', accent: 'wp-silk-sage' }, primary: { wall: 'wp-silk-ivory', floor: 'fl-oak-natural' } },
  // White walls with concrete-gray columns, pale porcelain floors.
  'gray-orange': { [L]: { wall: 'pa-white', floor: 'tl-porcelain-warm', accent: 'tl-concrete' }, primary: { wall: 'pa-white', floor: 'fl-oak-gray' } },
  // Dark plaster and concrete, a green marble wall.
  'green-marble': { [L]: { wall: 'pa-micro-dark', floor: 'tl-concrete', accent: 'tl-marble-green' }, primary: { wall: 'pa-micro-dark', floor: 'fl-oak-gray' },
    ...Object.fromEntries(['bedroom-1', 'bedroom-2', 'bedroom-3', 'dressing'].map((room) => [room, { wall: 'pa-micro', floor: 'fl-oak-gray' }])) },
  // White walls on patterned terrazzo, a terracotta wall.
  'terrazzo-red': { [L]: { wall: 'pa-white', floor: 'tl-terrazzo', accent: 'pa-terracotta' }, primary: { wall: 'pa-white', floor: 'fl-oak-natural' } },
};

/**
 * The finishes a theme brings to 168C: the palette's base table, with the 집들이's own picks
 * on top when it is applied in its own palette (`tourPalette`).
 */
export function themeFinishes168c(paletteId, tourId = null, tourPalette = null) {
  const base = PALETTE_FINISHES_168C[paletteId];
  if (!base) return null;
  const table = Object.fromEntries(ROOMS_168C.map((room) => [room, { ...base[room] }]));
  if (tourId && paletteId === tourPalette) for (const [room, over] of Object.entries(TOUR_FINISHES_168C[tourId] ?? {})) Object.assign(table[room], over);
  return table;
}
