# 집들이 배치 다양화 · 지역 8세대 적용 · 도면 이미지 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every 집들이 gets its own living/dining layout from its photos, themes apply to 112A ×2 + 8 regional units (furniture + wall/floor color), the apply sheet draws the real plan image with furniture on top, and 호텔 같은 고급스러움 gets its 168C walls/floors right.

**Architecture:** A per-unit zone table (`src/concepts/unit-zones.js`) replaces the 168C/112A special cases in `coordinate-plan.js`: each zone is a model room + planning rectangle + a transform from the canonical 112A frame (window south, living long east–west, dining north). Tours get explicit per-room layouts (`layout` in the tour sets) instead of sharing eight concept skeletons. The sheet reads lazily loaded regional plans and draws `<image>` + furniture polygons in model metres.

**Tech Stack:** Vite + vanilla JS + Three.js, node:test, Playwright (Chrome channel), Python 3 + Pillow (dev tools only, via `uv run --with pillow`).

**Spec:** `docs/superpowers/specs/2026-12-07-house-tours-layouts-units-design.md`

## Global Constraints

- Only `3DProperty` on `main` is modified. No commits or pushes until the user asks; each task ends with a checkpoint (`git status` + `git diff --stat`) instead of a commit.
- 우리 집 stays 168C 확장형. "다른 세대" = `basic`, `expanded` (112A) + the 8 regional keys below, in this order:
  `seoul-mapo-raemian-prugio--84a_basic_d2d896`, `seoul-mapo-raemian-prugio--84a_expanded_d4115c`, `gyeonggi-bundang-parkview--84_basic_45c751`, `incheon-songdo-thesharp-firstworld--84_basic_45f303`, `incheon-songdo-thesharp-firstworld--84_basic_45f306`, `busan-haeundae-ipark--121c_basic_b69b6e`, `daegu-beomeo-doosan-weve-zenith--166a1_basic_f1a7a3`, `daejeon-doryong-smartcity-2--112_basic_774f5b`.
- Regional units appear only in the "다른 세대에 적용하기" sheet. The gallery/detail plan switch keeps its 3 buttons (`PLANS`), and "3D로 보기" keeps working on those 3 only.
- Unit names in the sheet use the app's existing title: `variantTitle(definition)` (e.g. "마포래미안푸르지오 84A 기본형", "송도 더샵 퍼스트월드 84 기본형 1").
- GLBs keep their native scale. New simple (kit) furniture uses the chosen IKEA product's W×D×H.
- Placement rules stay as today: `layout.js` overlap/boundary/door-swing checks, 60 cm decor door clearance, 1 m lamp–plant spacing.
- User-facing copy is Korean. No paid GPT, no GPU calls.
- Regional units: the theme sets furniture + whole-home wall color (palette `wall`) + one floor preset (palette `finish`), never the ceiling, balconies or bathrooms.

## Review Focus

1. Applying a theme to a regional unit, then opening 우리 집 — 우리 집's layout, room finishes and theme history must be untouched (theme state is per plan scope). Test in Task 4.
2. Picking a regional unit in the sheet before its model is loaded — the sheet shows "도면을 불러오는 중…" and then the drawing; a failed load says "도면을 불러오지 못했어요." and keeps the sheet usable. Test in Task 5.
3. 되돌리기 / palette change / another theme on a regional unit — walls, floors and the (never tinted) ceiling return exactly to the model's colors. Test in Task 4.
4. A saved layout on a regional unit with tour and new kit kinds — reload restores every piece with its geometry. Test in Task 4.
5. Two units with the same label (송도 84 기본형 1/2) — each chip applies to its own unit and the confirm button names it. Test in Task 5.

---

## File Structure

- Create `src/concepts/unit-zones.js` — zone table for 11 plans, `transformSpec`, `zonesFor`, `extrasFor`.
- Modify `src/concepts/coordinate-plan.js` — one generic path over the zone table; keeps `conceptRoomId`.
- Modify `src/concepts/plan-168c.js` — keeps 168C-only data used by the table (`CONCEPT_168C`, `room3Name`, extras); `zones168c`/`turn168c` become thin wrappers or are removed once callers move.
- Modify `src/house-tours/plan-input.js`, `src/concepts/concept-panel.js`, `src/walkthrough/main.js`, `src/walkthrough/finishes.js`, `src/walkthrough/variants.js` — regional units become themeable.
- Create `src/house-tours/plan-images.js` + `src/house-tours/plan-image-boxes.json` + `assets/house-tours/plans/{112A_basic,112A_expanded,168C_expanded}.webp`; modify `src/house-tours/house-tours.js`, `src/house-tours/tours.js`, `src/house-tours/house-tours.css`.
- Modify `src/concepts/tour-furniture-spec.js` (per-tour `layout`), `src/concepts/furniture-spec.js` + `src/concepts/kit.js` (new kit kinds), `public/furniture-products.yaml`.
- Modify `src/interior/theme-finishes.js` (+ `src/interior/finish-catalog.js` only if a darker walnut is needed).
- Create `tools/house-tours/plan_image_boxes.py`, `tools/house-tours/zone_sheet.py` (dev tools), `docs/house-tours/glb-needed.md`.
- Tests: create `tests/unit-zones.test.js`, `tests/plan-images.test.js`, `tests/tour-layouts.test.js`, `tests/regional-themes.browser.js`; update `tests/coordinate-concepts.test.js`, `tests/tour-furniture.test.js`, `tests/house-tours.test.js`, `tests/theme-finishes.test.js`, `tests/house-tours.browser.js`, `tests/tour-furniture.browser.js` where their expectations encode the old shared layouts.

---

## Phase 1 — Units

### Task 1: Zone table with 112A and 168C (no behavior change)

**Files:**
- Create: `src/concepts/unit-zones.js`, `tests/unit-zones.test.js`, `tests/fixtures/concept-inputs-before.json`
- Modify: `src/concepts/coordinate-plan.js`, `src/concepts/plan-168c.js`, `src/house-tours/plan-input.js`, `src/concepts/concept-panel.js:110-122`

**Interfaces:**
- Produces:
  - `UNIT_ZONES: Record<planKey, { zones: Record<zoneId, Zone>, primaryBed: boolean, bedroom3: boolean }>` with `planKey` = resolved variant key (`112a-basic-archisketch`, `112a-expanded-archisketch`, `168c-expanded-archisketch`, regional keys).
  - `Zone = { room: string /* model room id */, bounds: [x1,z1,x2,z2] | null, turn: Turn, name_ko?: string, table?: [x, z] }`, zone ids are the catalog's `'Living front' | 'Kitchen' | 'Bedroom west' | 'Bedroom center' | 'Master bedroom' | 'Bedroom 3'`.
  - `Turn = { swap: boolean, flipX: boolean, flipZ: boolean }` (`TURN_NONE`, `TURN_SWAP` exported).
  - `transformSpec(spec, turn) -> spec`: flipX mirrors `x` anchors (`min`↔`max`, `mid` offset negated) and `face` east↔west; flipZ the same on `z` and north↔south; then swap exchanges `x`/`z` and maps faces west→north, east→south, south→east, north→west (today's `turn168c`). `at` values are left alone. Applies to `candidates` too; drops `variants` when `turn` is not `TURN_NONE`.
  - `zonesFor(planKey, info) -> rooms[]` (same shape `zones168c` returns today: `{...modelRoom, id: zoneId, name_ko, sourceRoomId, bounds_m, validationRoom}`) or `null` when the plan has no table.
  - `coordinateConceptInput(concept, info, planKey) -> { concept, rooms, variant, search }` (new third argument).
- Consumes: `extras168c`, `room3Name` from `plan-168c.js`.

- [ ] **Step 1: Freeze today's outputs.** Write a one-off Node script (not committed) that runs the current `coordinateConceptInput(conceptForTour(concept, tour), info)` for all 15 tours + all 8 bare concepts on `112a-basic`, `112a-expanded` and `168c-expanded` model infos (built as `tests/coordinate-concepts.test.js` builds them) and writes `tests/fixtures/concept-inputs-before.json` (`{ [plan]: { [conceptOrTour]: { rooms: [{id, bounds_m}], items, variant, search } } }`).
- [ ] **Step 2: Write the failing test** `tests/unit-zones.test.js`:
  - `'the zone table reproduces the 112A and 168C concept inputs exactly'` — for every entry in the fixture, `coordinateConceptInput(..., planKey)` deep-equals it.
  - `'transformSpec: none is identity, swap matches the old 168C turn, flips mirror anchors and faces'` — `transformSpec({face:'west',x:['max',.04],z:['mid',.3]}, {swap:false,flipX:true,flipZ:false})` → `{face:'east',x:['min',.04],z:['mid',.3]}`; flipZ on `{face:'south', z:['max',.1], x:['mid',-.2]}` → `{face:'north', z:['min',.1], x:['mid',-.2]}`; swap on the first → `{face:'north', z:['max',.04], x:['mid',.3]}`; `variants` dropped unless none.
- [ ] **Step 3: Run** `node --test tests/unit-zones.test.js` — Expected: FAIL (module missing).
- [ ] **Step 4: Implement** `unit-zones.js` with the three existing plans: 168C from `plan-168c.js` (`ZONE_ROOMS_168C`, `ZONE_BOUNDS`, swap turn on L and K, `primaryBed: true`, `bedroom3: true`, table = centre of its Kitchen zone); 112A basic/expanded with literal bounds equal to today's formula (`study.bounds_m[2]+.32`, `primary.bounds_m[1]+.6`, …) and `table` = centre of the `dining-table` fixture, `primaryBed: false`, `bedroom3: false`. Rewrite `coordinateConceptInput` as one path: map L/K items through `transformSpec(item, zone.turn)`, put Kitchen items `at` the zone table (with `diningCandidates` as today), drop `king` from `keep` when `primaryBed`, append `extrasFor` (generalized `extras168c`: 안방 bed when `primaryBed`, 침실 3 items when `bedroom3`). Unknown plan → today's fallback (`{concept, rooms: info.rooms, variant, search:false}`). Callers pass the plan key: `concept-panel.js` `plan()` passes `hooks.current().key`; `tourPlanInput(concept, definition, planKey)` passes it on (`house-tours.js` call sites pass `resolveVariant(key)`).
- [ ] **Step 5: Run** `node --test tests/unit-zones.test.js tests/coordinate-concepts.test.js tests/house-tours-metric.test.js tests/tour-furniture.test.js tests/concepts.test.js tests/decor-clearance.test.js tests/house-tours.test.js` — Expected: all PASS.
- [ ] **Step 6: Checkpoint.** `git diff --stat` lists only the files above.

### Task 2: Zones for the 8 regional units

**Files:**
- Create: `tools/house-tours/zone_sheet.py`
- Modify: `src/concepts/unit-zones.js`, `tests/unit-zones.test.js`

**Interfaces:**
- Consumes: `UNIT_ZONES`, `zonesFor`, `transformSpec`, `coordinateConceptInput` (Task 1); `archisketchWebData` (`src/walkthrough/archisketch-model.js`) to build infos from `assets/models/<slug>/<unit>/catalog-structure-v1/model-info.json`.
- Produces: 8 more `UNIT_ZONES` entries, all `primaryBed: true` (no model bed), `bedroom3: true` only for 166A1 (it has `bedroom-03`).

- [ ] **Step 1: Write the failing tests** in `tests/unit-zones.test.js` (loop over the 8 keys):
  - `'every regional zone sits inside its model room and living and dining do not overlap'` — each zone's `room` exists; `bounds` within the room's `bounds_m` (±0.01 m); L ∩ K area = 0.
  - `'the canonical window side of every living zone faces a window or balcony door'` — after `transformSpec`, a spec `{face:'south', z:['max',0]}` lands on the zone edge that has a `window`/`sliding` opening of the living room within 0.3 m.
  - `'roles: 안방 = primary, other bedrooms by area, largest first'` — `Bedroom west` is the largest non-primary bedroom, `Bedroom center` the next, `Bedroom 3` the third (166A1 only).
  - `'every 집들이 lays out on every regional unit without errors, losing only optional pieces'` — for the 15 tours, `planConcept(coordinateConceptInput(...))` with the unit's doors: every placement passes `placementError`; `skipped` contains only `optional` items or items whose room the unit lacks.
- [ ] **Step 2: Run** — Expected: FAIL (keys missing).
- [ ] **Step 3: Write `tools/house-tours/zone_sheet.py`**: for a regional key (or all), draw the plan image (`assets/location/regional-complexes/<slug>/previews/<unit_id>.webp`, upscaled 3×) with every room's `bounds_m`, openings (doors red, windows/sliding blue) and the current `UNIT_ZONES` rectangles from a JSON dump (`node -e` printing `UNIT_ZONES`) mapped by the image content box (alpha > 20) → model extents of all room polygons; write PNGs to `runtime/house-tours/zone-sheets/`. Run with `uv run --no-project --with pillow python tools/house-tours/zone_sheet.py`.
- [ ] **Step 4: Author the 8 entries.** Living zone = the part of `living-kitchen-hall` (or the real living fragment for units split into `living-fragment-*`) next to its largest window/sliding run, clear of bedroom doors by 0.6 m; Kitchen zone = the area beside the kitchen counter shown on the plan image, ≥ 1.8 × 1.8 m, `table` = its centre; `turn` chosen so canonical south (window) and canonical north (dining) point the right way; bedrooms use their own room bounds and a `turn` that puts their window canonical south. Check each with the zone sheet PNG (view it) until correct.
- [ ] **Step 5: Run** `node --test tests/unit-zones.test.js` — Expected: PASS.
- [ ] **Step 6: Checkpoint.**

### Task 3: Regional units become themeable (gates, wall tint, floor preset)

**Files:**
- Modify: `src/walkthrough/variants.js:69-75` (definition flag), `src/concepts/concept-panel.js:27,88-93,151-162`, `src/walkthrough/main.js:87,416,426`, `src/walkthrough/finishes.js:96`
- Create: `src/walkthrough/theme-surfaces.js`
- Test: `tests/theme-surfaces.test.js`

**Interfaces:**
- Consumes: `UNIT_ZONES` (Task 2).
- Produces:
  - `definition.themeable === true` for every regional definition whose key is in `UNIT_ZONES`.
  - `separateWallMaterial(model) -> number` in `theme-surfaces.js`: meshes whose name starts with `Wall/` and whose material is named `Structure / ivory` get one shared clone named `Regional wall`; returns the number of meshes switched; idempotent.
  - `MODEL_TINTS` gains `[/^Regional wall$/, 'wall']`.
  - Floor preset regex in `finishes.js` also matches `Review / living floor` and `Review / bedroom floor` (not balcony/utility/wet/storage).

- [ ] **Step 1: Write the failing test** `tests/theme-surfaces.test.js`:
  - `'walls get their own material; ceiling and base keep the shared one'` — build a THREE.Group with meshes `Wall/layer-00/00`, `Ceiling/00`, `Base/00` sharing `MeshStandardMaterial({name:'Structure / ivory'})`; after `separateWallMaterial`, the wall's material name is `Regional wall`, the other two still share the original; second call returns 0.
  - `'floor finishes reach regional living and bedroom floors only'` — apply `walnut` through the finish applier on materials named `Review / living floor`, `Review / bedroom floor`, `Review / balcony floor`, `Review / wet floor`: the first two get a map, the last two stay untouched.
  - `'regional units are themeable; other structure models are not'` — `VARIANTS[key].themeable` is true for the 8 keys, false/undefined for `145f-basic-archisketch` and a catalog key.
- [ ] **Step 2: Run** `node --test tests/theme-surfaces.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement.** `supported()` = `definition.themeable || (!structureOnly && (unitType !== '168C' || is168c()))`; `themePlan()` returns the definition key for themeable regional plans; `tintModel` calls `separateWallMaterial(model)` first and tints `Regional wall` with the palette wall (non-168C path, as 112A). `main.js`: `$('finish').disabled ||= structureOnly && !themeable`; `applyFinish(..., structureOnly && !themeable ? 'original' : selected.finish)`; same for line 426.
- [ ] **Step 4: Run** `node --test tests/theme-surfaces.test.js tests/finish-restoration.test.js tests/concepts.test.js` — Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 4: Apply on a regional unit, end to end

**Files:**
- Create: `tests/regional-themes.browser.js`
- Modify (only if the test exposes a gap): `src/walkthrough/studio.js:592-620` (`openOverview` with a regional key), `src/concepts/concept-panel.js` (apply/restore scope)

- [ ] **Step 1: Write the browser test** `tests/regional-themes.browser.js` (Chrome channel, 5199 server with `VITE_FURNITURE_MEASUREMENT_ENABLED=0`):
  - `'a 집들이 applies to 마포 84A 기본형 with its furniture, walls and floor, and 되돌리기 restores the model'` — call the house-tours API `applyToHome('stone-walnut', 'seoul-mapo-raemian-prugio--84a_basic_d2d896')` via the UI (sheet → chip → confirm); expect `__studio.inspect().items` to contain ≥ 8 `sw*` kinds, the `Regional wall` material color `#3c3d3f`, living floor material has a map, a `Ceiling/` mesh color unchanged; click the toast's 되돌리기 → wall color back to the original, no `sw*` items.
  - `'우리 집 is untouched after applying to a regional unit'` — apply olive-piano to 해운대 121C, then open 우리 집: its staging snapshot and room finishes equal the ones captured before.
  - `'a saved regional layout with 집들이 pieces restores after reload'` — apply mountain-white to 도룡 112, save (studio save), reload the page with that plan, expect the same kinds and positions (±1 cm).
- [ ] **Step 2: Run** `npx playwright test -c <tmp 5199 config> tests/regional-themes.browser.js` — Expected: FAIL until gaps are fixed; fix only what the failures show.
- [ ] **Step 3: Run again** — Expected: PASS. Also run `tests/house-tours-168c.browser.js tests/concepts.browser.js tests/finish-restoration.browser.js` — Expected: same results as before the change (compare with a baseline run on an APFS clone of `HEAD`).
- [ ] **Step 4: Checkpoint.**

### Task 5: Apply sheet — 10 units, plan images, furniture overlay

**Files:**
- Create: `tools/house-tours/plan_image_boxes.py`, `src/house-tours/plan-image-boxes.json`, `src/house-tours/plan-images.js`, `assets/house-tours/plans/112A_basic.webp`, `assets/house-tours/plans/112A_expanded.webp`, `assets/house-tours/plans/168C_expanded.webp`, `tests/plan-images.test.js`
- Modify: `src/house-tours/tours.js:48` (add `OTHER_UNITS`), `src/house-tours/house-tours.js:49,63-95,165-171,359-401`, `src/house-tours/house-tours.css` (chips wrap)
- Test: `tests/house-tours.browser.js` (sheet), `tests/house-tours.test.js`

**Interfaces:**
- Consumes: `zonesFor`/`coordinateConceptInput` (Task 1–2), `variantTitle`, `VARIANTS[key].load()`.
- Produces:
  - `OTHER_UNITS: string[]` (tours.js) = `['basic','expanded', ...8 regional keys]` in the Global Constraints order; `unitTitle(key)` = `PLANS[key] ?? variantTitle(VARIANTS[key])`.
  - `planImage(planKey) -> { url, viewBox: [x0,z0,w,h], image: { x, y, width, height } } | null` (plan-images.js): `viewBox` = model extents (min/max over every room polygon); `image` places the whole bitmap so its content box (alpha > 20) lands exactly on those extents (independent x/z scale). Per-key `adjust: { box: [px0,py0,px1,py1] }` overrides the measured box (분당 파크뷰 84 only).
  - `loadPlanInput(key) -> Promise<PlanInput>` and `planInputOf(key) -> PlanInput | null` (house-tours.js) replacing the eager `PLAN_INPUTS`; the 3 `PLANS` keys are ready synchronously as today.

- [ ] **Step 1: Write the failing tests.**
  - `tests/plan-images.test.js` `'each plan image maps its content box onto the model extents'` — for all 11 keys: `planImage(key)` exists; `image.x + box.px0 * image.width / size.w ≈ viewBox[0]` and the same for the far corner (±0.02 m); 분당 uses its `adjust` box.
  - `tests/house-tours.test.js` `'다른 세대: the two 112A plans, then the 8 regional units, titled as in the app'` — `OTHER_UNITS` equals the list; `unitTitle('incheon-songdo-thesharp-firstworld--84_basic_45f306')` is `'송도 더샵 퍼스트월드 84 기본형 2'`.
  - `tests/house-tours.browser.js` `'the 다른 세대 sheet offers 10 units and draws the real plan with the theme on it'` — open stone-walnut → 다른 세대에 적용하기: 10 chips with those titles; pick 해운대 121C → first "도면을 불러오는 중…", then both figures contain an `<image>` whose href ends with the plan file and ≥ 5 `.pl-item` polygons; confirm button text `해운대 아이파크 121C 기본형에 적용하기`; pick 송도 84 기본형 1 and 2 → different image hrefs.
  - `'a plan that fails to load says so and keeps the sheet usable'` — route the unit's model-info to 404: text `도면을 불러오지 못했어요.`, other chips still work.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Copy the 3 Acro images from `apps/web/public/previews/acro-types/`. `plan_image_boxes.py` writes `{ key: { file, size:[w,h], box:[px0,py0,px1,py1] } }` for the 11 images into `plan-image-boxes.json`. `planDrawing` draws `<image href preserveAspectRatio="none">` under the furniture polygons when `planImage(plan)` exists (keeps the white-room fallback otherwise); viewBox from `planImage`. The sheet's 세대 control lists `OTHER_UNITS` as wrapping chips (same `tp-seg` radio semantics, `flex-wrap`), shows the loading/error text, and re-renders when the input arrives. `fitFor` and `applyToHome` take any `OTHER_UNITS` key; copy uses `unitTitle`.
- [ ] **Step 4: Verify the overlay by eye.** Screenshot the sheet's target figure for stone-walnut on all 11 plans into `runtime/house-tours/overlay-check/` and look at each: furniture inside rooms, sofa against a real wall. Fix any flipped/rotated image with a per-key `adjust` (flip flags) and a test case.
- [ ] **Step 5: Run** `node --test tests/plan-images.test.js tests/house-tours.test.js` and the two browser tests — Expected: PASS.
- [ ] **Step 6: Checkpoint.**

## Phase 2 — The three featured 집들이

### Task 6: Per-tour room layouts

**Files:**
- Modify: `src/concepts/tour-furniture-spec.js:88-271`
- Create: `tests/tour-layouts.test.js`

**Interfaces:**
- Produces: a set (featured `SETS` entry or `REUSED` entry) may carry `layout: { [zoneId]: spec[] }`. `adapt` drops the concept's items in those zones and inserts the layout's items where the zone's first item stood (all in catalog/canonical coordinates). `replace`/`tweak` still apply to the remaining concept items; `add` still runs after.

- [ ] **Step 1: Write the failing test** `tests/tour-layouts.test.js` `'a tour layout replaces the concept items of its rooms only'` — with a temporary set built through an exported test helper `adaptForTest(concept, set)`: living items equal the layout list in order; bedroom items unchanged; the bare concept and other tours are unchanged (`conceptForTour(concept, 'river-view')` identical before/after).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** in `adapt`; export `adaptForTest`.
- [ ] **Step 4: Run** `node --test tests/tour-layouts.test.js tests/tour-furniture.test.js` — Expected: PASS.
- [ ] **Step 5: Checkpoint.**

### Task 7: New pieces for the featured tours (IKEA, kit stand-ins)

**Files:**
- Modify: `src/concepts/furniture-spec.js` (new kinds), `src/concepts/kit.js` (builders), `src/concepts/tour-furniture-spec.js` (`TOUR_PIECES` for the round dining set), `public/furniture-products.yaml`
- Create: `docs/house-tours/glb-needed.md`

**Interfaces:**
- Produces kit kinds (title in Korean, `baseKind` for decor/dressing/plan colors, `w/d/h` = the IKEA product):
  - `mwRoundTable` — round oak dining table, 4 seats (`baseKind: 'dining4'` for the set, `table: true` for the piece); set kind `mwRoundDiningSet` = table + 4 × `mwChair` via `TOUR_PIECES`.
  - `mwConsole` — low black metal console/shelf (`baseKind: 'sideboard'`).
  - `mwWindowChair` — cognac lounge chair (`baseKind: 'armchair'`).
  - `swTvWall` — long low walnut/dark TV cabinet if `swSideboard` cannot stand in for the built-in TV wall (decide from the photo; otherwise no new kind).
- Each row in `glb-needed.md`: kind, 집들이·방, W×D×H (m), IKEA 한국 product name + URL, GLB path to drop (`assets/house-tours/<set>/<file>.glb`), and the two lines to change when the GLB arrives (`TOUR_MODELS` entry + spec `w/d/h`).

- [ ] **Step 1: Find the products.** On ikea.com/kr (browser), pick for each piece the product closest to the photo; record name, URL and W×D×H from the product page.
- [ ] **Step 2: Write the failing test** in `tests/tour-furniture.test.js` `'new stand-ins carry their IKEA size and a product card'` — each new kind has the recorded `w/d/h`, a `furniture-products.yaml` entry with that URL, and `buildFurniture(kind)` bounds equal `w/d/h` (±1 mm).
- [ ] **Step 3: Run** — Expected: FAIL.
- [ ] **Step 4: Implement** specs, kit builders (simple boxes/cylinders in the palette materials), set pieces, product cards, `glb-needed.md` rows.
- [ ] **Step 5: Run** `node --test tests/tour-furniture.test.js tests/concepts.test.js` — Expected: PASS.
- [ ] **Step 6: Checkpoint.**

### Task 8: Featured layouts from the photos

**Files:**
- Modify: `src/concepts/tour-furniture-spec.js` (`layout` for `mountain-white`, `olive-piano`, `stone-walnut`; move `opPianoSet` and bookcases), `tests/tour-furniture.test.js` (replace tests that encode the old shared skeleton: loft-bed test stays, the olive-piano bookcase-wall test is rewritten)
- Test: `tests/tour-layouts.test.js`

Layouts in the canonical frame (window = south / z max, 거실 long east–west, dining = Kitchen zone):
- **mountain-white** — `mwRug` centred; `mwSofa` facing **south** (toward the window) with its back near the zone's north edge; `mwCoffeeTable` between sofa and window; `mwArmchair` beside the table facing the sofa side; `mwConsole` on the west wall facing east; `mwWindowChair` in a window corner facing south; `mwPlant` by the console. No TV, no floor lamp. Kitchen: `mwRoundDiningSet`.
- **olive-piano** — `opSofa` on the east wall facing west, toward the window end; `opPianoSet` on the same wall in the window corner, right beside the sofa's south end; `opCoffeeTable` in front of the sofa; `opLoungeChair` + `opPlant` in the other window corner; no bookcases, no TV. Kitchen: `opDiningSet` on `opRug`. 침실 2 (`Bedroom center`): `opBookcase` ×2 on one wall, `opLoungeChair`, `opFloorLamp`.
- **stone-walnut** — `swSofa` on the east wall facing west, toward the window end; `swRug` + `swCoffeeTable` close in front; `swSideboard` (or `swTvWall`) on the west wall facing east. Nothing else in the living room. Kitchen: `swDiningSet`.

- [ ] **Step 1: Write the failing tests** in `tests/tour-layouts.test.js`, each on 112A 확장형 **and** 168C 확장형 placements (`planConcept` + `coordinateConceptInput`):
  - `'mountain-white: the sofa faces the window, no TV, a round table for four'` — sofa `face` resolves toward the living zone's window edge; no `tvConsole`/`mwTvConsole`; Kitchen has `mwRoundTable` + 4 `mwChair` after `expandPlacement`.
  - `'olive-piano: the piano stands beside the sofa by the window, the books moved to 침실 2'` — piano centre within 1.2 m of the sofa's window-side end and within 1.0 m of the window edge; no `opBookcase` in the living zone; ≥ 2 in `Bedroom center`.
  - `'stone-walnut: sofa, rug, low table and the TV wall only'` — the living zone holds exactly those kinds.
  - `'the three featured living rooms differ'` — the triples (sofa face, sofa position rounded to 0.5 m, set of living kinds) are pairwise different.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the three `layout`s (and drop the old living `tweak`/`add` entries they replace).
- [ ] **Step 4: Run** `node --test tests/tour-layouts.test.js tests/tour-furniture.test.js tests/unit-zones.test.js tests/decor-clearance.test.js tests/house-tours.test.js` — Expected: PASS. Then `npx playwright test tests/tour-furniture.browser.js tests/house-tours-168c.browser.js` — failures only where a test encoded the old layout; update those expectations to the new layout and note each in the checkpoint.
- [ ] **Step 5: Look at it.** Render 168C + 112A 확장형 living for the three tours (`node tools/house-tours/render-tours.mjs <id>` and `… 168c <id>` against a dev server) and compare with the photos; adjust anchors until the photo's arrangement reads clearly.
- [ ] **Step 6: Checkpoint.**

### Task 9: 호텔 같은 고급스러움 — 168C walls and floor

**Files:**
- Modify: `src/interior/theme-finishes.js:42` (and `src/interior/finish-catalog.js` only if a darker walnut is needed), `tests/theme-finishes.test.js`

- [ ] **Step 1: Write the failing test** `tests/theme-finishes.test.js` `'stone-walnut on 168C: stone walls throughout the living room and kitchen, walnut floors, light gray bedrooms'` — the table for (`stone-walnut`, tour `stone-walnut`) has `living-kitchen-hall` `wall: 'tl-dark-stone'`, `accent: 'tl-dark-stone'`, `floor` = the chosen walnut id; `primary`/`bedroom-*` `wall` = a light gray wallpaper (`wp-silk-cool-gray`), floor the same walnut.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; render 168C living for stone-walnut next to `assets/house-tours/stone-walnut/expanded-living.webp` (112A). If the floor still reads lighter/oranger than the 112A walnut tint (`#8e7a6a` over the oak map), add `fl-walnut-dark` (`원목마루 다크 월넛`, recipe color close to the 112A look, priceCode `FL-ENGINEERED`) to `finish-catalog.js`, use it, and extend the test.
- [ ] **Step 4: Run** `node --test tests/theme-finishes.test.js tests/finish-restoration.test.js` and `npx playwright test tests/interior-finishes.browser.js tests/finish-restoration.browser.js` — Expected: PASS (same pre-existing failures as the baseline only).
- [ ] **Step 5: Checkpoint.**

## Phase 3 — The other 12 집들이

### Task 10: Distinct layouts and GLB reuse for 12 tours (three groups of four)

**Files:**
- Modify: `src/concepts/tour-furniture-spec.js` (`REUSED[*].layout`, `replace` maps), `src/concepts/furniture-spec.js` + `kit.js` (new kit kinds only where no GLB or existing kit kind fits), `public/furniture-products.yaml`, `docs/house-tours/glb-needed.md`
- Test: `tests/tour-layouts.test.js`

Groups (do one group, test, then the next): A `pink-nursery`, `river-view`, `golden-dog`, `cat-gray`; B `hotel-condo`, `gray-orange`, `oak-officetel`, `green-marble`; C `mauve-gallery`, `pink-small`, `plant-jungle`, `terrazzo-red`.

- [ ] **Step 1: Write the failing tests** (once, before group A):
  - `'every 집들이 has its own living layout'` — on 112A 확장형, the living signature (sofa/main-seat face, its position rounded to 0.5 m, sorted set of living `baseKind`s) is unique across all 15 tours.
  - `'restored 집들이 use a GLB wherever one fits the photo'` — for each of the 12 tours, every living/dining/bed piece is a GLB kind or a kit kind listed in `glb-needed.md` (parse the doc's kind column).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: For each tour in the group:** download its living/dining photos to the scratchpad (`photoURL(photo, 640)`) and look at them; write `layout` for `Living front` (and `Kitchen` when the photo shows a different table) in the canonical frame; map every kit piece that has a matching GLB (sofa, rug, coffee/side table, lamp, plant, bookcase, beds, wardrobe, desk set, dining set, armchair, lounge chair) in `replace`; for pieces with no GLB, keep/add a kit kind sized to an IKEA product (record it in `glb-needed.md` + yaml as in Task 7).
- [ ] **Step 4: Run** `node --test tests/tour-layouts.test.js tests/tour-furniture.test.js tests/unit-zones.test.js tests/house-tours.test.js tests/concepts.test.js` after each group — Expected: the group's tours pass; after group C everything passes.
- [ ] **Step 5: Checkpoint** after each group.

### Task 11: GLB-needed list complete

**Files:**
- Modify: `docs/house-tours/glb-needed.md`, `public/furniture-products.yaml`

- [ ] **Step 1: Write the failing test** in `tests/tour-furniture.test.js` `'every kit piece a 집들이 places is listed for a GLB with an IKEA link'` — collect every non-GLB kind placed by the 15 tours on 112A 확장형 and 168C (excluding dressing props and model fixtures): each appears in `glb-needed.md` with an `https://www.ikea.com/kr/` URL and a `furniture-products.yaml` card.
- [ ] **Step 2: Run** — Expected: FAIL for kit kinds that predate this work (e.g. `teepee`, `toyShelf`, `catTower`).
- [ ] **Step 3: Research and fill** those rows on ikea.com/kr (closest product; size from the page).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Checkpoint.**

## Phase 4 — Renders and final check

### Task 12: Re-render previews and full regression

**Files:**
- Modify: `assets/house-tours/<tour>/{168c-expanded,basic,expanded}-{living,overview}.webp` (90 files), `tools/house-tours/render-tours.mjs` (only if the camera needs a new spot for a layout), `CLAUDE.md` (컨셉·집들이 section: zone table, per-tour `layout`, regional themes), `docs/house-tours.md` (GLB swap steps point to `glb-needed.md`)

- [ ] **Step 1:** Start a dev server and run `node tools/house-tours/render-tours.mjs` for all tours (112A) and `node tools/house-tours/render-tours.mjs 168c` (168C). Make a contact sheet of the 15 × 3 living renders and look at it; fix and re-render any tour whose main pieces are hidden or clipped.
- [ ] **Step 2:** Full regression: `npm test`, `npm --prefix apps/web test`, both builds (`VITE_FURNITURE_MEASUREMENT_ENABLED=0/1 npx vite build --outDir <scratch>`), and the browser suites touched (`concepts`, `house-tours`, `house-tours-168c`, `tour-furniture`, `regional-themes`, `interior-finishes`, `finish-restoration`) on the 5199 server; compare failures with a baseline run of the same suites on an APFS clone of the starting commit. Expected: no new failures except tests deliberately rewritten (listed with reasons).
- [ ] **Step 3:** Make the review montage for the user: 15 tours × 11 plans sheet drawings (overlay PNGs from Task 5's screenshot step, all tours) and the three featured 168C living renders next to their photos; send with SendUserFile.
- [ ] **Step 4:** Update `CLAUDE.md` and `docs/house-tours.md`. Checkpoint; report and ask about committing.
