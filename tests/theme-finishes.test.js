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
