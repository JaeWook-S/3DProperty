import { test, expect } from '@playwright/test';
import { TOUR_FURNITURE_SPECS, TOUR_PIECES } from '../src/concepts/tour-furniture-spec.js';

// Staging holds the table and chairs of a set as separate pieces, never the set itself.
const kindsOf = (set) => Object.keys(TOUR_FURNITURE_SPECS).filter(kind => TOUR_FURNITURE_SPECS[kind].set === set && !TOUR_FURNITURE_SPECS[kind].only168c && !(TOUR_PIECES[kind] && TOUR_PIECES[kind][0][0] !== kind)).sort();
// Set pieces a featured 집들이's own layout does not place on 112A — NOT_PLACED in
// tests/tour-furniture.test.js (2026-12-07: layouts follow the photos). The GLBs stay in the catalog.
const NOT_PLACED = { 'mountain-white': ['mwDiningTable', 'mwTvConsole'], 'stone-walnut': ['swFloorLamp', 'swPlant', 'swSideTable'] };
const on112a = (set) => kindsOf(set).filter(kind => !NOT_PLACED[set]?.includes(kind));
// A 집들이's own set pieces; the shared GLBs (set 'common') it places are checked on their own.
const setKinds = (page) => page.evaluate((specs) => [...new Set(window.__studio.inspect().items.filter(p => !p.deleted && specs[p.kind] && specs[p.kind].set !== 'common').map(p => p.kind))].sort(), TOUR_FURNITURE_SPECS);
const PREFIX = { 'mountain-white': 'mw', 'stone-walnut': 'sw', 'olive-piano': 'op' };
const surfaces = (page) => page.evaluate(() => ({ finish: document.getElementById('finish').value, lighting: document.getElementById('lighting').value }));

test('each 집들이 furniture set renders with its textures, walls and floor, stays scoped to its tour, and survives saved-layout restore', async ({ page }, testInfo) => {
  test.setTimeout(300000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const consoleErrors = [];
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  if (process.env.SERVICE_ENTRY_URL) {
    await page.goto(`${process.env.SERVICE_ENTRY_URL}/?tours=mountain-white`);
    await page.waitForURL(url => url.origin === new URL(testInfo.project.use.baseURL).origin && url.searchParams.get('studio') === '1');
    expect(new URL(page.url()).searchParams.get('tours')).toBe('mountain-white');
  }
  await page.goto('/?studio=1&variant=112a-expanded-archisketch&test=1&quality=light&tours=mountain-white');
  await page.waitForFunction(() => (window.__tours && window.__studio) || document.documentElement.dataset.entryState === 'error', null, { timeout: 90000 });
  expect(await page.evaluate(() => document.documentElement.dataset.entryState), consoleErrors.join('\n')).not.toBe('error');

  for (const [tour, palette, finish] of [['mountain-white', 'white-oak', 'oak'], ['stone-walnut', 'stone-walnut', 'walnut'], ['olive-piano', 'gray-olive', 'oak']]) {
    // These sets were laid out for 112A: preview them there (우리 집 168C has its own tests).
    await page.evaluate((id) => window.__tours.startTour(id, undefined, 'expanded'), tour);
    const walk = await page.evaluate(() => window.__walkthrough.getState());
    expect(walk.standing).toBe(true);
    // The preview starts inside the living room.
    expect(walk.position[0]).toBeGreaterThan(5.79);
    expect(walk.position[0]).toBeLessThan(9.88);
    expect(walk.position[2]).toBeGreaterThan(5.01);
    expect(walk.position[2]).toBeLessThan(9.1);
    expect(await setKinds(page)).toEqual(on112a(tour));
    expect(await page.evaluate(() => window.__concepts.state().applied)).toMatchObject({ palette, tour });
    await expect.poll(() => surfaces(page).then(s => s.finish)).toBe(finish);
    const bounds = await page.evaluate((set) => window.__walkthrough.inspectStagedFurniture().filter(p => p.kind.startsWith(set)), PREFIX[tour]);
    expect(bounds.length).toBeGreaterThan(0);
    expect(bounds.every(p => p.max[0] - p.min[0] < 4 && p.max[2] - p.min[2] < 4)).toBe(true);
    const textured = await page.evaluate((specs) => window.__surfaceMaterials.getActive().staging.items.filter(p => !p.deleted && specs[p.kind]).filter(item => {
      // Any decoded texture: a painted piece (mwConsole, the black shelf) has normal and roughness maps but no colour map.
      let decoded = false;
      item.group.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if ([m.map, m.normalMap, m.roughnessMap].some(t => (t?.image?.width ?? 0) > 0)) decoded = true; });
      return decoded;
    }).map(p => p.kind), TOUR_FURNITURE_SPECS);
    expect([...new Set(textured)].sort()).toEqual(on112a(tour));
    await page.evaluate(() => window.__tours.overview());
    await page.screenshot({ path: testInfo.outputPath(`${tour}-overview.png`) });
    await page.evaluate(() => window.__tours.endTour());
  }
  expect((await page.evaluate(() => window.__walkthrough.inspectInterior())).materials.some(name => name.startsWith('TVR_'))).toBe(false);

  // Applied and saved (배치 저장; applying alone does not save), the set survives a reload and comes
  // back with the saved layout; another 집들이 brings only its own set.
  await page.evaluate(() => window.__tours.applyToHome('stone-walnut', 'expanded'));
  expect((await page.evaluate(() => window.__concepts.state())).applied.tour).toBe('stone-walnut');
  await page.evaluate(() => document.getElementById('save-layout').click());
  await page.reload();
  await page.waitForFunction(() => window.__tours && window.__studio, null, { timeout: 90000 });
  await page.evaluate(() => document.getElementById('restore-layout').click());
  await expect.poll(() => setKinds(page), { timeout: 30000 }).toEqual(on112a('stone-walnut'));
  await page.evaluate(() => window.__tours.applyToHome('olive-piano', 'expanded'));
  expect(await setKinds(page)).toEqual(on112a('olive-piano'));
  await page.evaluate(() => document.getElementById('restore-layout').click());
  await expect.poll(() => setKinds(page), { timeout: 30000 }).toEqual(on112a('stone-walnut'));
  await page.evaluate(() => window.__tours.applyToHome('mountain-white', 'expanded'));
  expect(await setKinds(page)).toEqual(on112a('mountain-white'));
  expect((await page.evaluate(() => window.__walkthrough.inspectInterior())).materials.some(name => name.startsWith('TVR_'))).toBe(true);
  // A restored 집들이 reuses set GLBs (as its own kinds) next to the kit furniture it keeps.
  await page.evaluate(() => window.__tours.applyToHome('pink-small', 'expanded'));
  expect(await setKinds(page)).toEqual(on112a('pink-small'));
  expect(await page.evaluate(() => window.__studio.inspect().items.some(p => !p.deleted && p.kind === 'cmVanityDresser'))).toBe(true); // the dresser set's table, a shared GLB since 2026-12-07
  expect(await page.evaluate(() => window.__surfaceMaterials.getActive().staging.items.find(p => p.kind === 'psSofa').group.userData.productKind)).toBe('mwSofa');
  expect(errors).toEqual([]);
});
