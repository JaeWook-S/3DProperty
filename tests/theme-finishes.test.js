import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES } from '../src/concepts/catalog.js';
import { finishById } from '../src/interior/finish-catalog.js';
import { TOURS } from '../src/house-tours/tours.js';
import { ROOMS_168C, PALETTE_FINISHES_168C, TOUR_FINISHES_168C, themeFinishes168c } from '../src/interior/theme-finishes.js';

const tourById = (id) => TOURS.find((t) => t.id === id);

test('every palette has a 168C finish for all six rooms, from the catalog, on the right surface', () => {
  assert.deepEqual(Object.keys(PALETTE_FINISHES_168C).sort(), Object.keys(PALETTES).sort());
  for (const palette of Object.keys(PALETTES)) {
    const table = themeFinishes168c(palette);
    assert.deepEqual(Object.keys(table).sort(), [...ROOMS_168C].sort(), palette);
    for (const [room, { wall, floor, accent }] of Object.entries(table)) {
      assert.ok(finishById(wall)?.surfaces.includes('wall'), `${palette} ${room} wall ${wall}`);
      assert.ok(finishById(floor)?.surfaces.includes('floor'), `${palette} ${room} floor ${floor}`);
      if (accent) assert.ok(finishById(accent)?.surfaces.includes('wall'), `${palette} ${room} accent ${accent}`);
    }
  }
});

test('집들이 overrides apply only with the 집들이 palette', () => {
  for (const [tourId, rooms] of Object.entries(TOUR_FINISHES_168C)) {
    const tour = tourById(tourId);
    assert.ok(tour, tourId);
    const own = themeFinishes168c(tour.palette, tourId, tour.palette);
    for (const [room, over] of Object.entries(rooms)) {
      assert.ok(ROOMS_168C.includes(room), `${tourId}: ${room}`);
      for (const [face, id] of Object.entries(over)) {
        assert.equal(own[room][face], id, `${tourId} ${room} ${face}`);
        assert.ok(finishById(id)?.surfaces.includes(face === 'floor' ? 'floor' : 'wall'), `${tourId} ${room} ${face} ${id}`);
      }
    }
    const other = Object.keys(PALETTES).find((p) => p !== tour.palette);
    assert.deepEqual(themeFinishes168c(other, tourId, tour.palette), themeFinishes168c(other), tourId);
  }
});

test('every 집들이 has 168C overrides fitted to its photos', () => {
  for (const tour of TOURS) assert.ok(Object.keys(TOUR_FINISHES_168C[tour.id] ?? {}).length, tour.id);
});

// 호텔 같은 고급스러움 (stone-walnut): its photos show dark stone on every living room and kitchen
// wall, walnut boards throughout and light gray wallpaper in the bedroom. On 112A the palette's
// whole-home wall colour already does that; 168C lays the same look room by room.
test('stone-walnut on 168C: stone walls throughout the living room and kitchen, walnut floors, light gray bedrooms', () => {
  const table = themeFinishes168c('stone-walnut', 'stone-walnut', 'stone-walnut');
  const living = table['living-kitchen-hall'];
  // 2026-12-07 (2): the near-black slab. In 168C's bigger, brighter room the dark stone read as mid grey.
  assert.equal(living.wall, 'tl-black-stone', 'every living room and kitchen wall is the black stone tile');
  assert.equal(living.accent ?? living.wall, 'tl-black-stone');
  assert.ok(finishById('tl-black-stone').surfaces.includes('wall'));
  const floors = new Set(ROOMS_168C.map((room) => table[room].floor));
  assert.equal(floors.size, 1, 'one walnut floor through the home');
  assert.equal([...floors][0], 'fl-walnut-dark', 'the darker walnut, close to the 112A walnut preset');
  assert.ok(finishById('fl-walnut-dark').surfaces.includes('floor'));
  for (const room of ['primary', 'bedroom-1', 'bedroom-2', 'bedroom-3', 'dressing']) assert.equal(table[room].wall, 'wp-silk-cool-gray', room);
  // Another palette on the same concept keeps its own base table.
  assert.notEqual(themeFinishes168c('ivory-charcoal', 'stone-walnut', 'stone-walnut')['living-kitchen-hall'].wall, 'tl-black-stone');
});

// 2026-12-07 (2): on 우리 집 no two 집들이 look alike before a single piece of furniture is placed:
// the living room's wall, floor and feature wall together with the doors and kitchen (`look`).
import { tourLook } from '../src/concepts/tour-furniture-spec.js';
import { FINISHES } from '../src/interior/finish-catalog.js';

test('every 집들이 has its own finishes and joinery on 우리 집, all from the catalog', () => {
  const ids = new Set(FINISHES.map((f) => f.id)), seen = new Map();
  for (const tour of TOURS) {
    const table = themeFinishes168c(tour.palette, tour.id, tour.palette);
    for (const [room, faces] of Object.entries(table)) for (const [face, id] of Object.entries(faces)) {
      assert.ok(ids.has(id), `${tour.id} ${room} ${face}: ${id}`);
      assert.ok(finishById(id).surfaces.includes(face === 'floor' ? 'floor' : 'wall'), `${tour.id} ${room} ${face}: ${id}`);
    }
    const living = table['living-kitchen-hall'], look = tourLook(tour.id);
    assert.ok(look, `${tour.id} has a look`);
    for (const value of Object.values(look)) assert.match(value.color ?? value, /^#[0-9a-f]{6}$/, tour.id);
    const key = JSON.stringify([living.wall, living.floor, living.accent ?? null, look.wood ?? null, look.kitchen ?? null]);
    assert.ok(!seen.has(key), `${tour.id} looks like ${seen.get(key)}: ${key}`);
    seen.set(key, tour.id);
  }
  // Even leaving the joinery aside, walls and floor alone tell most of them apart.
  const surfaces = new Set(TOURS.map((tour) => { const l = themeFinishes168c(tour.palette, tour.id, tour.palette)['living-kitchen-hall']; return `${l.wall}|${l.floor}|${l.accent ?? ''}`; }));
  assert.ok(surfaces.size >= 13, `${surfaces.size} distinct living room finishes`);
});
