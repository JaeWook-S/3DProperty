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
  // Dark stone around the TV, warm walnut floors; a white bedroom.
  'stone-walnut': { [L]: { wall: 'pa-greige', floor: 'fl-walnut', accent: 'tl-dark-stone' }, primary: { wall: 'wp-silk-white', floor: 'fl-walnut' } },
  // Blush kids' rooms, white walls and pale oak elsewhere.
  'pink-nursery': { [L]: { wall: 'wp-silk-white', floor: 'fl-oak-white' }, 'bedroom-1': { wall: 'wp-silk-blush' }, 'bedroom-2': { wall: 'wp-silk-blush' },
    primary: { wall: 'wp-silk-white', floor: 'fl-oak-white' } },
  // Marble behind the kitchen and TV, walnut floors.
  'river-view': { [L]: { wall: 'wp-silk-greige', floor: 'fl-walnut', accent: 'tl-calacatta' }, primary: { wall: 'wp-silk-greige', floor: 'fl-walnut' } },
  // All white with pale oak.
  'golden-dog': { [L]: { wall: 'pa-white', floor: 'fl-oak-white' } },
  // Greige living room, a taupe bedroom on smoky boards, a terracotta study.
  'hotel-condo': { [L]: { wall: 'wp-silk-greige', floor: 'fl-oak-natural' }, primary: { wall: 'pa-greige', floor: 'fl-oak-gray' }, 'bedroom-3': { wall: 'pa-terracotta', floor: 'fl-oak-natural' } },
  // Mauve taupe walls on herringbone.
  'mauve-gallery': { [L]: { wall: 'pa-mauve', floor: 'fl-herringbone-oak' }, primary: { wall: 'pa-mauve', floor: 'fl-herringbone-oak' } },
  // White with a mocha wall behind the sofa, natural oak.
  'pink-small': { [L]: { wall: 'wp-silk-white', floor: 'fl-oak-natural', accent: 'pa-mauve' }, primary: { wall: 'wp-silk-white', floor: 'fl-oak-natural' } },
  // White walls over smoky gray boards.
  'cat-gray': { [L]: { wall: 'wp-silk-white', floor: 'fl-oak-gray' }, primary: { wall: 'wp-silk-white', floor: 'fl-oak-gray' } },
  // White walls, pale oak throughout.
  'oak-officetel': { [L]: { wall: 'wp-silk-white', floor: 'fl-oak-white' }, primary: { wall: 'wp-silk-white', floor: 'fl-oak-white' } },
  // Warm white walls, oak boards under the plants.
  'plant-jungle': { [L]: { wall: 'wp-silk-ivory', floor: 'fl-oak-natural' }, primary: { wall: 'wp-silk-ivory', floor: 'fl-oak-natural' } },
  // White walls with concrete-gray columns, pale porcelain floors.
  'gray-orange': { [L]: { wall: 'pa-white', floor: 'tl-porcelain-warm', accent: 'tl-concrete' }, primary: { wall: 'pa-white', floor: 'fl-oak-gray' } },
  // Microcement and concrete, a deep green wall.
  'green-marble': { [L]: { wall: 'pa-micro', floor: 'tl-concrete', accent: 'pa-green' }, primary: { wall: 'pa-micro', floor: 'fl-oak-gray' } },
  // White walls on patterned terrazzo, a terracotta wall.
  'terrazzo-red': { [L]: { wall: 'pa-white', floor: 'tl-terrazzo', accent: 'pa-terracotta' } },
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
