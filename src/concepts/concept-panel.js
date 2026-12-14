import { HOUSEHOLDS, MOODS, PALETTES, CONCEPTS } from './catalog.js';
import { FURNITURE, piecesOf, expandPlacement } from './furniture-spec.js';
import { planConcept, summarize, rankConcepts, checkNeeds, pickPalette, CLEARANCE_WARNING } from './planner.js';
import { buildFurniture, applyPalette, KIT_KINDS, MATERIALS } from './kit.js';
import { createWalkThemes } from './walk-themes.js';
import { styleProps, createDressing } from './dressing.js';
import { createModelTints } from './model-tints.js';
import { corners } from '../walkthrough/layout.js';
import { rememberTheme } from '../walkthrough/my-home.js';
import { coordinateConceptInput, conceptRoomId } from './coordinate-plan.js';
import { zonesFor, planKeyOf } from './unit-zones.js';
import { tourLook, tourLighting, conceptForTour } from './tour-furniture-spec.js';
import { installTourTemplates, tourFurnitureLoadError, tourProp, loadTourFurniture, tourFurnitureNames, tourFurnitureLoaded, LISTED_PARTS } from './tour-furniture.js';
import { tourPropModel } from './tour-furniture-spec.js';
import { themeFinishes168c } from '../interior/theme-finishes.js';
import { TOURS } from '../house-tours/tours.js';
import './concepts.css';

// Recommended concepts for the 112A unit (W7-06): the "컨셉 보기" tab ranks concepts by
// household and mood and applies one to the live 2D plan and 3D model; while walking, a
// theme bar switches concepts and colors in place. Uses only the studio hooks; furniture
// state lives in the studio's staging items as usual.

const $ = (id) => document.getElementById(id);
const UNIT_BOUNDS = [-0.2, -0.2, 13.8, 10.3];
const STORAGE_KEY = (variant) => `cortex-concept-v1:${variant}`;
const LIGHTING_LABELS = { day: '낮', sunset: '해질녘', night: '밤' };
const params = new URLSearchParams(location.search);

const templates = new Map();
function template(kind) {
  if (!templates.has(kind)) templates.set(kind, buildFurniture(kind));
  return templates.get(kind);
}

function element(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) if (child !== null && child !== undefined) node.append(child);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';
function svgNode(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

/** People pictogram sized to the household: adults as full figures, children smaller. */
function peopleIcon(household) {
  const figures = { solo: [1], couple: [1, 1], baby: [1, 1, 0.6], family4: [1, 1, 0.74, 0.74] }[household.id];
  const icon = svgNode('svg', { class: 'concept-people', 'aria-hidden': 'true' });
  let x = 0;
  for (const scale of figures) {
    const width = 9 * scale;
    icon.append(svgNode('circle', { cx: x + width / 2, cy: 18 - 12.6 * scale, r: 3 * scale }),
      svgNode('path', { d: `M${x + 0.5} 18 q${width / 2 - 0.5} ${-9 * scale} ${width - 1} 0 z` }));
    x += width + 1.4;
  }
  icon.setAttribute('viewBox', `0 0 ${x - 1.4} 18`);
  icon.style.width = `${((x - 1.4) * 16) / 18}px`;
  return icon;
}

function swatches(paletteId, keys = ['fabric', 'fabric2', 'wood', 'accent', 'rug']) {
  const colors = PALETTES[paletteId].colors;
  return element('span', { class: 'concept-swatches', 'aria-hidden': 'true' }, keys.map((key) => element('i', { style: `background:${colors[key]}` })));
}

const PLAN_FILL = {
  rugRound: 'rug', rugRect: 'rug', rugSmall: 'rug', playMat: 'accent', sofa4: 'fabric', sofa3: 'fabric', loveseat: 'fabric',
  armchair: 'fabric', coffeeRound: 'wood', coffeeRect: 'wood', tvConsole: 'white', bookshelf: 'wood', bookshelfWide: 'wood',
  wardrobe2: 'white', toyShelf: 'white', teepee: 'fabric2', kidsTable: 'white', singleBed: 'bedding', loftBed: 'wood',
  crib: 'white', deskSet: 'wood', deskWide: 'wood', deskPro: 'wood', dining6: 'wood', dining4: 'wood', dining2: 'wood',
  plant: 'leaf', floorLamp: 'metal', king: 'fabric2',
};

export function createConceptStudio(hooks) {
  const state = { open: false, view: 'list', household: null, mood: null, applied: new Map(), matchFloor: true, themeRecord: new Map() };
  const variant = () => hooks.current().key;
  // Theme history retains the public basic/expanded identifiers used by house tours.
  const themePlan = () => hooks.current().definition.info.unitType === '112A'
    ? hooks.current().definition.info.variant : is168c() ? '168c-expanded' : variant();
  // 168C 확장형 (우리 집) takes themes too; its 기본형 does not.
  const is168c = () => hooks.current().definition.unitType === '168C' && hooks.current().definition.info.variant === 'expanded';
  // Finished plans take themes (168C only as 확장형), and so do the regional units with zones
  // of their own (src/concepts/unit-zones.js), which are structure models.
  const supported=()=>hooks.current().definition.themeable===true||(!hooks.current().definition.structureOnly&&(hooks.current().definition.unitType!=='168C'||is168c()));
  const modelRoomId=id=>conceptRoomId(id,hooks.current().definition.info);
  const scope = () => hooks.layoutScope || variant();
  const storedScope=()=>scope().startsWith('unit:')?scope():variant();
  const appliedHere = () => state.applied.get(scope()) ?? null;
  const walking = () => hooks.mode === 'tour';

  // Shared kit pieces become addable templates on every loaded plan.
  function ensureTemplates() {
    const staging = hooks.current().staging;
    for (const kind of KIT_KINDS) {
      const spec = FURNITURE[kind];
      staging.addTemplate(kind, { title: spec.title, label: spec.label, group: template(kind), width: spec.w, depth: spec.d, height: spec.h, chair: spec.chair, table: spec.table });
    }
    installTourTemplates(staging);
  }

  const planCache = new Map();
  function plan(concept) {
    const key = `${scope()}:${concept.id}:${concept.furnitureSet ?? 'kit'}`;
    if (!planCache.has(key)) {
      const active = hooks.current();
      // Kept model furniture returns to its initial transform when a concept is applied.
      const existing = active.staging.items.filter((item) => !item.id.startsWith('added-') && concept.keep.includes(item.kind))
        .map(({ id, kind, width, depth, height, initial }) => ({ id, kind, width, depth, height, ...initial }));
      const adapted=active.definition.coordinateBased?coordinateConceptInput(concept,active.definition.info):{concept,rooms:hooks.rooms(),variant:variant(),search:false};
      planCache.set(key, planConcept(adapted.concept, {variant:adapted.variant, rooms:adapted.rooms, doors:active.definition.doors, existing, obstacles:active.staging.obstacles, search:adapted.search}));
    }
    return planCache.get(key);
  }
  function summaries() {
    return new Map(CONCEPTS.map((concept) => [concept.id, summarize(plan(concept).placements, concept.keep)]));
  }
  const ranked = () => rankConcepts({ household: state.household, mood: state.mood }, summaries());
  // 컨셉 보기 lists the 집들이 themes (2026-12-07): a card applies that 집들이's own furniture,
  // layout, colours and lighting, the same theme its 집들이 page applies. The household and
  // mood filters rank the concept each 집들이 is built on; a 집들이 in the chosen mood comes
  // first among equals, and the list keeps the 집들이 order (featured first) otherwise.
  const tourName = (tour) => tour.title.split(',')[0].trim();
  const tourLine = (tour) => tour.title.split(',').slice(1).join(',').trim();
  function rankedTours() {
    const byConcept = new Map(ranked().map((rank) => [rank.concept.id, rank]));
    return TOURS.map((tour, index) => ({ tour, index, rank: byConcept.get(tour.concept) })).filter((entry) => entry.rank)
      .map((entry) => ({ ...entry, score: entry.rank.score + (state.mood && PALETTES[entry.tour.palette].mood === state.mood ? 0.5 : 0) }))
      .sort((a, b) => b.score - a.score || a.index - b.index);
  }
  function applyTour(tour) {
    const done = apply(tour.concept, tour.palette, { tour: tour.id });
    setLighting(tourLighting(tour, is168c()));
    return done;
  }

  // --- 168C room finishes (src/interior/theme-finishes.js) --------------------------------
  // On 168C a theme brings real finish products per room instead of the whole-home wall tint and
  // floor preset. The theme owns only the faces it laid: per scope it keeps what each face held
  // before (state.themeRecord). A palette change, another theme, 기본 배치로 되돌리기 and the
  // studio's 초기 배치 put those faces back; faces the user changed since stay the user's.
  const tourPalette = (tour) => TOURS.find((t) => t.id === tour)?.palette ?? null;
  const tableFor = (applied) => applied && themeFinishes168c(applied.palette, applied.tour ?? null, tourPalette(applied.tour));
  function applyRoomFinishes(applied) {
    if (!is168c() || !hooks.themeFinishes) return;
    const table = tableFor(applied);
    if (!table) return;
    const kept = state.themeRecord.has(scope()) ? hooks.themeFinishes.restore(state.themeRecord.get(scope())) : [];
    state.themeRecord.set(scope(), hooks.themeFinishes.apply(table, { skip: kept }));
  }
  function clearRoomFinishes(applied) {
    if (!is168c() || !hooks.themeFinishes) return;
    if (state.themeRecord.has(scope())) hooks.themeFinishes.restore(state.themeRecord.get(scope()));
    else if (applied) hooks.themeFinishes.clear(tableFor(applied));
    state.themeRecord.delete(scope());
  }

  // --- material tints: kept furniture, plaster walls, and a 집들이's doors, frames and kitchen ---
  const modelTints = createModelTints();
  const tintModel = (colors, look = null) => modelTints.paint(hooks.current().model, colors, look);
  // Styling props (art, curtains, lamps) follow the applied concept and its palette.
  const dressing = createDressing();
  const seedOf = (id) => [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7);
  // The styling props of a concept on this plan (art, curtains, lamps, pendants).
  function propsOf(concept) {
    const active = hooks.current();
    const kept = active.staging.items.filter((i) => !i.id.startsWith('added-') && concept.keep.includes(i.kind)).map((i) => ({ ...i, ...i.initial }));
    // Frames keep off the plan's windows and doors (definition.info.openings).
    return styleProps(plan(concept).placements, active.definition, { kept, seed: seedOf(concept.id), rooms: hooks.rooms() });
  }
  // 12/14: a 집들이's own frames, wall shelf and pendant are furniture the customer can select, move, raise,
  // turn or remove (LISTED_PARTS), so they go in with the furniture instead of the styling props.
  const editablePart = (tour, prop) => (tour && ['art', 'wallShelf', 'pendant'].includes(prop.kind) ? LISTED_PARTS[tourPropModel(tour, prop.kind, prop.options?.over)] && tourPropModel(tour, prop.kind, prop.options?.over) : null) || null;
  // Staging pieces for those props, where the prop would have hung: frames centred on the prop's height (up to
  // three side by side to fill a wide wall), a shelf with its board at the prop's height and its back on the wall,
  // a pendant as modeled.
  function partPieces(tour, props, staging, prefix) {
    const pieces = [];
    for (const [index, prop] of props.entries()) {
      const name = editablePart(tour, prop), t = name && staging.templates.get(name); if (!t) continue;
      const a = prop.angle ?? 0, along = [Math.cos(a), -Math.sin(a)], out = [Math.sin(a), Math.cos(a)];
      if (prop.kind === 'art') {
        const gap = 0.12, width = prop.options?.w ?? t.width, count = Math.max(1, Math.min(3, Math.floor((width + gap) / (t.width + gap))));
        for (let i = 0; i < count; i++) { const k = (i - (count - 1) / 2) * (t.width + gap); pieces.push({ kind: name, id: `${prefix}-${index}-${i}`, x: prop.x + along[0] * k, z: prop.z + along[1] * k, angle: a, y: Math.max(0, prop.y - t.height / 2) }); }
      } else if (prop.kind === 'wallShelf') {
        const k = t.depth / 2 - 0.03;
        pieces.push({ kind: name, id: `${prefix}-${index}`, x: prop.x + out[0] * k, z: prop.z + out[1] * k, angle: a, y: Math.max(0, prop.y - t.height + 0.0125) });
      } else pieces.push({ kind: name, id: `${prefix}-${index}`, x: prop.x, z: prop.z, angle: a, y: 0 });
    }
    return pieces.map((p) => ({ ...p, x: +p.x.toFixed(3), z: +p.z.toFixed(3), y: +p.y.toFixed(3) }));
  }
  function dress(applied) {
    const active = hooks.current();
    if (!applied) { dressing.clear(active.model); return; }
    const concept = conceptForTour(CONCEPTS.find((c) => c.id === applied.concept), applied.tour);
    const props = propsOf(concept).filter((prop) => !(editablePart(applied.tour, prop) && active.staging.templates.has(editablePart(applied.tour, prop))));
    dressing.build(active.model, props, PALETTES[applied.palette].colors, (prop) => tourProp(applied.tour, prop.kind, prop));
  }
  function paint() {
    const applied = appliedHere();
    if (applied) applyPalette(PALETTES[applied.palette].colors);
    dress(applied);
    tintModel(applied ? { ...PALETTES[applied.palette].colors, wall: is168c() ? undefined : PALETTES[applied.palette].wall } : null, applied?.tour ? tourLook(applied.tour) : null);
    hooks.invalidate();
  }
  // The viewer's finish presets reset material colors; repaint once a finish settles.
  new MutationObserver(() => {
    if (!['ready', 'error'].includes(document.body.dataset.finishState)) return;
    // The preset has just put its own colours and textures back on the doors, frames and counters.
    modelTints.forgetLook();
    // A finish change without an active concept must keep its own authored color.
    // Otherwise the first oak tint is captured as the model's original wall.
    if (supported() && appliedHere()) paint();
  }).observe(document.body, { attributes: true, attributeFilter: ['data-finish-state'] });

  function setFinish(finish) {
    const select = $('finish');
    if (!select || select.value === finish) return;
    select.value = finish;
    select.dispatchEvent(new Event('change'));
  }
  function setLighting(lighting) {
    const select = $('lighting');
    if (!select || select.value === lighting) return;
    select.value = lighting;
    select.dispatchEvent(new Event('change'));
    render();
  }

  // --- apply / clear -----------------------------------------------------------------
  // `url: false` leaves the address alone and `frame: false` the camera (house tours stage a
  // concept and then place the walker themselves); staged previews stay out of the theme
  // history. `tour` is the 집들이 the theme was taken from.
  // 집들이 가구는 처음부터 받지 않는다(12/6). 그 집들이에 쓰이는 가구와 소품 파일만 적용 직전에 받는다.
  // What the theme places on THIS plan: a plan may lay rooms out itself (우리 집) or fall back to
  // another piece, so the names come from the planned result, not from the concept's first choices.
  const placedKinds = (concept) => plan(concept).placements.flatMap((p) => piecesOf(p.kind).map(([kind]) => kind));
  function tourNamesOf(conceptId, tour) {
    const concept = conceptForTour(CONCEPTS.find((c) => c.id === conceptId), tour);
    return concept?.furnitureSet ? tourFurnitureNames(placedKinds(concept), tour) : [];
  }
  /** Loads what a 집들이 needs before apply(); resolves false (with a status) when a file fails. */
  async function prepare(conceptId, tour = null) {
    const names = tourNamesOf(conceptId, tour);
    if (tourFurnitureLoaded(names)) return true;
    hooks.status('집들이 가구를 준비하는 중…');
    try { await loadTourFurniture(undefined, names); return true; }
    catch (error) { console.error('house tour furniture:', error); hooks.status(`집들이 가구 로딩 실패 — ${error.message}`); return false; }
  }
  let applyTicket = 0;
  function apply(conceptId, paletteId, { url = true, frame = true, tour = null } = {}) {
    if(!supported())return false;
    const concept = conceptForTour(CONCEPTS.find((c) => c.id === conceptId), tour);
    if (!concept) return false;
    const ticket = ++applyTicket;
    // Not loaded yet (a walk theme or a shared link): load, then apply unless something else was applied meanwhile.
    if (concept.furnitureSet && !tourFurnitureLoaded(tourNamesOf(conceptId, tour))) {
      const at = variant();
      void prepare(conceptId, tour).then((ok) => { if (ok && ticket === applyTicket && variant() === at) apply(conceptId, paletteId, { url, frame, tour }); });
      return false;
    }
    const staging = hooks.current().staging;
    ensureTemplates();
    if (concept.furnitureSet && placedKinds(concept).some((kind) => !staging.templates.has(kind))) {
      const error = tourFurnitureLoadError();
      hooks.status(error ? `집들이 가구 로딩 실패 — ${error.message}` : '집들이 가구를 준비하는 중이에요. 잠시 후 다시 시도해 주세요.');
      return false;
    }
    staging.reset();
    for (const item of staging.items) {
      if (concept.keep.includes(item.kind)) continue;
      item.deleted = true;
      item.group.visible = false;
    }
    const result = plan(concept);
    // A table or desk set lands as separate pieces: the table and each chair is its own item.
    for (const [index, p] of result.placements.entries()) for (const piece of expandPlacement(p, `added-${concept.id}-${index}`)) staging.place(piece.kind, piece);
    if (tour) for (const piece of partPieces(tour, propsOf(concept), staging, `added-${concept.id}-part`)) staging.place(piece.kind, piece);
    staging.rebuild();
    if (walking()) hooks.settle();
    const palette = paletteId ?? pickPalette(concept, state.mood);
    state.applied.set(scope(), tour ? { concept: concept.id, palette, tour } : { concept: concept.id, palette });
    if (url) rememberTheme({ concept: concept.id, palette, plan: themePlan(), tour });
    applyPalette(PALETTES[palette].colors);
    if (is168c()) applyRoomFinishes(appliedHere()); else if (state.matchFloor) setFinish(PALETTES[palette].finish);
    hooks.refreshLayout();
    paint();
    if (frame && !walking()) frameUnit();
    hooks.status(`'${concept.title}' 컨셉을 적용했어요. 2D와 3D에 함께 반영됐어요.`);
    if (url) writeURL();
    if (state.open && compact.matches) setSheet('peek');
    render();
    revealCard(concept.id, tour);
    return true;
  }

  function setPalette(paletteId) {
    const applied = appliedHere();
    if (!applied) return;
    applied.palette = paletteId;
    rememberTheme({ concept: applied.concept, palette: paletteId, plan: themePlan(), tour: applied.tour ?? null });
    applyPalette(PALETTES[paletteId].colors);
    if (is168c()) applyRoomFinishes(applied); else if (state.matchFloor) setFinish(PALETTES[paletteId].finish);
    paint();
    writeURL();
    hooks.status(`색감을 '${PALETTES[paletteId].name}'(으)로 바꿨어요.`);
    render();
    revealCard(applied.concept, applied.tour ?? null);
  }

  function clear({ resetLayout = true } = {}) {
    if (resetLayout) hooks.current().staging.reset();
    if (resetLayout && walking()) hooks.settle();
    const applied = appliedHere();
    state.applied.delete(scope());
    paint();
    if (is168c()) clearRoomFinishes(applied); else if (applied && state.matchFloor) setFinish('original');
    if (resetLayout) hooks.refreshLayout();
    hooks.invalidate();
    writeURL();
    state.view = 'list';
    render();
  }

  // The applied theme is not kept in the address bar: a reload or a reopened browser comes back
  // to the first screen and 우리 집 (168C), not to the 112A plan a theme was applied to. A link
  // that names a concept (?concept=…&palette=…) still opens it once.
  function writeURL() {
    const url = new URL(location.href);
    url.searchParams.delete('concept'); url.searchParams.delete('palette'); url.searchParams.delete('conceptTour');
    history.replaceState(history.state, '', url);
  }

  // --- DOM ---------------------------------------------------------------------------
  // Third studio tab next to 둘러보기 / 꾸미기.
  const tab = element('button', { id: 'mode-concepts', type: 'button', text: '컨셉 보기', onclick: () => {
    if (!state.open) hooks.navigatePanel(open);
  } });
  document.querySelector('.mode-switch')?.append(tab);
  const panel = element('section', { id: 'concept-panel', hidden: true, 'aria-labelledby': 'concept-heading' });
  $('studio-sidebar').append(panel);

  function chips(items, selected, onPick, { allowNone = false, icon } = {}) {
    return element('div', { class: 'concept-chips', role: 'group' }, items.map((item) => element('button', {
      type: 'button', class: 'concept-chip', 'aria-pressed': String(item.id === selected), 'data-value': item.id,
      onclick: () => onPick(allowNone && item.id === selected ? null : item.id),
    }, icon ? icon(item) : element('i', { class: 'concept-dot', style: `background:${item.color}` }), element('span', { text: item.label }))));
  }

  function thumbnail(concept, paletteId) {
    const colors = { ...PALETTES[paletteId].colors, leaf: '#6f8c5f' };
    const [x0, z0, x1, z1] = hooks.current().definition.info.bounds_m || UNIT_BOUNDS;
    const svg = svgNode('svg', { viewBox: `${x0} ${z0} ${x1 - x0} ${z1 - z0}`, class: 'concept-thumb', role: 'img', 'aria-label': `${concept.title} 배치 미리보기` });
    for (const room of hooks.rooms()) {
      const [rx0, rz0, rx1, rz1] = room.bounds_m;
      const balcony = room.kind === 'balcony' || room.kind === 'open_balcony';
      svg.append(room.polygon_m?svgNode('polygon',{points:room.polygon_m.map(p=>p.join(',')).join(' '),class:balcony?'thumb-balcony':'thumb-room'}):svgNode('rect', { x: rx0, y: rz0, width: rx1 - rx0, height: rz1 - rz0, class: balcony ? 'thumb-balcony' : 'thumb-room' }));
    }
    const kept = hooks.current().staging.items.filter((i) => !i.id.startsWith('added-') && concept.keep.includes(i.kind))
      .map((i) => ({ ...i, ...i.initial }));
    for (const p of [...kept, ...plan(concept).placements]) {
      const fill = colors[PLAN_FILL[FURNITURE[p.kind]?.baseKind ?? p.kind] ?? 'wood'] ?? '#bbb';
      const flat = (FURNITURE[p.kind]?.flat) || p.height < 0.05;
      svg.append(svgNode('polygon', { points: corners(p).map((c) => c.join(',')).join(' '), fill, class: flat ? 'thumb-flat' : 'thumb-item' }));
    }
    return svg;
  }

  function renderList() {
    const header = element('header', { class: 'concept-header' },
      element('div', { class: 'concept-title-row' },
        element('h2', { id: 'concept-heading', tabindex: '-1', text: '우리 가족에 맞춘 배치' }),
        element('button', { type: 'button', class: 'concept-close', 'aria-label': '컨셉 보기 닫기', onclick: back, text: '✕' })));
    const household = element('fieldset', { class: 'concept-field' }, element('legend', { text: '가족 구성' }),
      chips(HOUSEHOLDS, state.household, (id) => { state.household = id; render(); }, { allowNone: true, icon: peopleIcon }));
    const mood = element('fieldset', { class: 'concept-field' }, element('legend', { text: '분위기' }),
      chips(MOODS, state.mood, (id) => { state.mood = id; render(); }, { allowNone: true }));
    const results = element('ol', { class: 'concept-results', 'aria-label': '집들이 테마' }, rankedTours().map(({ tour, rank }) => card({ ...rank, tour, palette: tour.palette })));
    const count = element('p', { class: 'concept-count' },
      element('strong', { text: state.household ? `${HOUSEHOLDS.find((h) => h.id === state.household).label} 배치` : `집들이 테마 ${TOURS.length}개` }));
    const footer = appliedHere()
      ? element('button', { type: 'button', class: 'concept-reset', onclick: () => { clear(); hooks.status('기본 배치로 되돌렸어요.'); }, text: '기본 배치로 되돌리기' })
      : null;
    listView.replaceChildren(header, household, mood, count, results, footer);
  }

  // `tour`: the 집들이 this card stands for (the list); without one, the plain concept.
  function card({ concept, needs, palette, tour = null }) {
    const applied = (tour ? appliedHere()?.tour === tour.id : appliedHere()?.concept === concept.id) ? appliedHere() : null;
    concept = conceptForTour(concept, tour?.id ?? applied?.tour);
    const shown = applied?.palette ?? palette;
    const met = needs.filter((n) => n.ok).length;
    const counts = summarize(plan(concept).placements, concept.keep);
    const facts = [`잠자리 ${counts.sleeps}${counts.infant ? ` + 아기 ${counts.infant}` : ''}`, `책상 ${counts.desks}`, `식탁 ${counts.dining}인`];
    // An applied card keeps its place in the list and offers its colors right there.
    const colors = applied
      ? element('div', { class: 'concept-card-palettes', role: 'radiogroup', 'aria-label': `${concept.title} 색감` },
        concept.palettes.map((id) => element('button', {
          type: 'button', role: 'radio', class: 'concept-card-palette', 'aria-checked': String(id === applied.palette), 'aria-label': PALETTES[id].name,
          title: PALETTES[id].name, 'data-palette': id, onclick: () => setPalette(id) }, swatches(id, ['fabric', 'wood', 'accent']))),
        element('span', { class: 'concept-card-palette-name', text: PALETTES[applied.palette].name }))
      : element('p', { class: 'concept-palette-line' }, swatches(palette), element('span', { text: PALETTES[palette].name }));
    const actions = applied
      ? element('div', { class: 'concept-card-actions' },
        element('button', { type: 'button', class: 'concept-walk studio-primary', onclick: () => hooks.navigatePanel(walk), text: '이 집에서 걸어보기' }),
        element('button', { type: 'button', class: 'concept-more', onclick: () => hooks.navigatePanel(() => { state.view = 'detail'; render(); }), text: '자세히' }))
      : element('button', { type: 'button', class: 'concept-apply', 'aria-label': `${tour ? tourName(tour) : concept.title} 적용`,
        onclick: () => (tour ? applyTour(tour) : apply(concept.id, palette)), text: tour ? '이 테마 적용' : '이 컨셉 적용' });
    return element('li', {}, element('article', { class: `concept-card${applied ? ' is-applied' : ''}`, 'data-concept': concept.id, 'data-tour': tour?.id },
      element('div', { class: 'concept-thumb-wrap' }, thumbnail(concept, shown), applied ? element('span', { class: 'concept-applied-tag', text: '적용됨' }) : null),
      element('div', { class: 'concept-card-body' },
        element('h3', { text: tour ? tourName(tour) : concept.title }),
        element('p', { class: 'concept-tagline', text: tour ? `${tourLine(tour)} · ${concept.title}` : concept.tagline }),
        plan(concept).skipped.length?element('p',{class:'concept-hint',text:'이 평면에서 '+plan(concept).skipped.length+'개 가구는 공간 부족으로 제외했어요.'}):null,
        colors,
        element('ul', { class: 'concept-facts' }, facts.map((fact) => element('li', { text: fact }))),
        needs.length ? element('p', { class: `concept-needs${met === needs.length ? ' all-met' : ''}`, text: `${HOUSEHOLDS.find((h) => h.id === state.household).label} 조건 ${met}/${needs.length} 충족` }) : null),
      actions));
  }

  // The studio frames the plan top-down one frame after a mode change; frame the angled
  // dollhouse view after that so the furniture reads in 3D.
  function frameUnit() { requestAnimationFrame(() => requestAnimationFrame(() => hooks.frame(hooks.current().definition.info.bounds_m || UNIT_BOUNDS, compact.matches))); }

  function revealCard(conceptId, tour = null) {
    if (!state.open || state.view !== 'list') return;
    // On a phone the folded sheet shows the card's colors and actions rather than its thumbnail.
    requestAnimationFrame(() => {
      const card = listView.querySelector(tour ? `[data-tour="${tour}"]` : `[data-concept="${conceptId}"]`);
      (compact.matches ? card?.querySelector('.concept-card-palettes') : card)?.scrollIntoView({ block: compact.matches ? 'center' : 'nearest', inline: 'nearest' });
    });
  }

  function renderDetail() {
    const applied = appliedHere();
    const concept = conceptForTour(CONCEPTS.find((c) => c.id === applied.concept), applied.tour);
    const appliedTour = TOURS.find((t) => t.id === applied.tour) ?? null;
    const result = plan(concept);
    const household = state.household ?? concept.households[0];
    const needs = checkNeeds(summarize(result.placements, concept.keep), household);
    const warnings = hooks.warnings().flatMap((w) => w.messages.map((message) => ({ ...w, message })));
    const hard = warnings.filter((w) => w.message !== CLEARANCE_WARNING);
    const close60 = warnings.filter((w) => w.message === CLEARANCE_WARNING);
    const lighting = $('lighting')?.value ?? 'day';
    const byRoom = new Map();
    for (const p of result.placements) {
      if (!byRoom.has(p.room)) byRoom.set(p.room, []);
      byRoom.get(p.room).push(p);
    }
    const keptTitles = concept.keep.map((kind) => hooks.current().staging.items.find((i) => i.kind === kind)).filter(Boolean);
    const roomList = element('ul', { class: 'concept-rooms' }, [...byRoom.entries()].map(([roomId, pieces]) => {
      const room = hooks.rooms().find((r) => r.id === modelRoomId(roomId));
      const names = pieces.filter((p) => !FURNITURE[p.kind].decor).map((p) => p.title);
      if (roomId === 'Master bedroom') names.unshift(...keptTitles.map((i) => `${i.title}(기존)`));
      return element('li', {}, element('button', { type: 'button', onclick: () => { hooks.selectRoom(modelRoomId(roomId)); hooks.frame(room.bounds_m, false); } },
        element('strong', { text: concept.rooms[roomId] ?? room?.name_ko ?? roomId }),
        element('span', { class: 'concept-room-name', text: room?.name_ko ?? roomId }),
        element('span', { class: 'concept-room-items', text: names.join(', ') || '소품' })));
    }));
    detailView.replaceChildren(
      element('button', { type: 'button', class: 'concept-back', onclick: back, text: '← 테마 목록' }),
      element('h2', { id: 'concept-heading', tabindex: '-1', text: appliedTour ? tourName(appliedTour) : concept.title }),
      element('p', { class: 'concept-story', text: appliedTour ? appliedTour.summary : concept.story }),
      element('section', { class: 'concept-section' }, element('h3', { text: '색감' }),
        element('div', { class: 'concept-palettes', role: 'radiogroup', 'aria-label': '색감' }, concept.palettes.map(id => element('button', {
          type: 'button', role: 'radio', class: 'concept-palette', 'aria-checked': String(id === applied.palette), onclick: () => setPalette(id) },
          swatches(id), element('span', { class: 'concept-palette-name' }, element('strong', { text: PALETTES[id].name }),
            element('small', { text: MOODS.find((m) => m.id === PALETTES[id].mood).label })),
          element('span', { class: 'concept-palette-note', text: PALETTES[id].note })))),
        element('label', { class: 'concept-toggle' }, element('input', { type: 'checkbox', checked: state.matchFloor || undefined,
          onchange: (event) => { state.matchFloor = event.target.checked; setFinish(state.matchFloor ? PALETTES[applied.palette].finish : 'original'); } }),
        ' 바닥 마감도 색감에 맞추기')),
      element('section', { class: 'concept-section' }, element('h3', { text: '시간대' }),
        element('div', { class: 'concept-segment', role: 'group', 'aria-label': '시간대' }, Object.entries(LIGHTING_LABELS).map(([id, label]) =>
          element('button', { type: 'button', 'aria-pressed': String(lighting === id), onclick: () => setLighting(id), text: label })))),
      element('section', { class: 'concept-section' }, element('h3', { text: '공간별 구성' }), roomList),
      element('section', { class: 'concept-section' }, element('h3', { text: `${HOUSEHOLDS.find((h) => h.id === household).label} 체크` }),
        element('ul', { class: 'concept-checks' }, needs.map((n) => element('li', { class: n.ok ? 'ok' : 'short' },
          element('span', { 'aria-hidden': 'true', text: n.ok ? '✓' : '!' }), element('span', { text: `${n.label} ${n.value}` }))))),
      element('section', { class: 'concept-section' }, element('h3', { text: '배치 점검' }),
        element('ul', { class: 'concept-checks' },
          element('li', { class: hard.length ? 'short' : 'ok' }, element('span', { 'aria-hidden': 'true', text: hard.length ? '!' : '✓' }),
            element('span', { text: hard.length ? `겹침, 경계, 문 개방 확인 ${hard.length}건` : '가구 겹침 방 경계 문 개방 간섭 없음' })),
          element('li', { class: close60.length ? 'note' : 'ok' }, element('span', { 'aria-hidden': 'true', text: close60.length ? 'i' : '✓' }),
            element('span', { text: close60.length ? `60cm 미만 여유 안내 ${close60.length}건${result.placements.some((p) => p.why) ? ` ${result.placements.find((p) => p.why).why}` : ''}` : '가구 사이 60cm 여유 확보' }))),
        [...result.notes, ...result.skipped.filter((s) => !s.optional).map((s) => `${FURNITURE[s.kind]?.title ?? s.kind}: ${s.reason}`)].map((note) => element('p', { class: 'concept-note', text: note }))),
      element('div', { class: 'concept-actions' },
        element('button', { type: 'button', class: 'studio-primary', onclick: () => hooks.navigatePanel(walk), text: '이 집에서 걸어보기' }),
        element('button', { type: 'button', onclick: () => hooks.navigatePanel(edit), text: '가구 직접 다듬기' })),
      element('button', { type: 'button', class: 'concept-reset', onclick: () => { clear(); hooks.status('기본 배치로 되돌렸어요.'); }, text: '기본 배치로 되돌리기' }));
  }

  // Walk from the living room's north-west corner, looking across the rug toward the sofa and windows.
  function walk() {
    close();
    hooks.selectRoom(modelRoomId('Living front'));
    $('room-walk').click();
    const living = hooks.rooms().find((r) => r.id === modelRoomId('Living front'));
    if (!living) return;
    // The planner's living zone: on the current models 거실, 주방 and 복도 are one model room, and
    // its corner is the far end of the hall (12/8; 집들이 previews stand in the zone too).
    const { definition } = hooks.current();
    const zone = definition.coordinateBased ? zonesFor(planKeyOf(definition.info), definition.info)?.find((z) => z.id === 'Living front') : null;
    const [x1, z1, x2, z2] = zone?.bounds_m ?? living.bounds_m;
    hooks.standAt(x1 + 0.85, z1 + 0.45, x2 - 0.6, (z1 + z2) / 2 + 0.6);
  }
  function edit() { close(); hooks.selectRoom(modelRoomId('Living front')); $('room-edit').click(); }

  const listView = element('div', { class: 'concept-view' });
  const detailView = element('div', { class: 'concept-view' });
  // Phones show the panel as a bottom sheet; after applying it folds down so the 3D shows.
  const compact = matchMedia('(max-width: 650px)');
  const grabber = element('button', { type: 'button', class: 'concept-grabber', 'aria-label': '패널 펼치기/접기',
    onclick: () => setSheet(panel.dataset.sheet === 'peek' ? 'full' : 'peek') });
  function setSheet(mode) {
    panel.dataset.sheet = mode;
    document.body.dataset.conceptSheet = mode;
    grabber.setAttribute('aria-expanded', String(mode === 'full'));
    if (compact.matches && state.open) frameUnit();
  }
  setSheet('full');
  panel.append(grabber, listView, detailView);

  function render() {
    if(!supported()){themes.onMode('complex');return;}
    themes.render();
    if (!state.open) return;
    const detail = state.view === 'detail' && appliedHere();
    listView.hidden = Boolean(detail);
    detailView.hidden = !detail;
    // Only the visible view keeps its content, so the panel has one #concept-heading.
    if (detail) { listView.replaceChildren(); renderDetail(); } else { detailView.replaceChildren(); renderList(); }
    if (state.renderedView !== state.view) { panel.scrollTop = 0; state.renderedView = state.view; }
  }

  // The tab always opens on the household list; details open only on request.
  function open() {
    if (hooks.mode === 'complex' || !supported()) return;
    if (hooks.mode !== 'overview') hooks.setMode('overview');
    ensureTemplates();
    state.open = true;
    state.view = 'list';
    setSheet('full');
    panel.hidden = false;
    document.body.dataset.concepts = 'open';
    tab.classList.add('selected');
    frameUnit();
    render();
    panel.querySelector('h2')?.focus({ preventScroll: true });
  }
  function close() {
    state.open = false;
    panel.hidden = true;
    tab.classList.remove('selected');
    delete document.body.dataset.concepts;
    delete document.body.dataset.conceptSheet;
  }
  function back() {
    if (hooks.backFromPanel()) return;
    if (state.view === 'detail') { state.view = 'list'; render(); }
    else { close(); tab.focus(); }
  }
  panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') back(); });

  // The switcher shown while walking offers the same 집들이 themes; a plain concept applied from
  // an older saved theme still shows by its name.
  const walkThemes = TOURS.map((tour) => ({ id: tour.id, short: tourName(tour), palettes: CONCEPTS.find((c) => c.id === tour.concept).palettes }));
  const themes = createWalkThemes({
    hooks, concepts: walkThemes, known: CONCEPTS, palettes: PALETTES,
    applied: () => { const now = appliedHere(); return now ? { ...now, concept: now.tour ?? now.concept } : null; },
    choose: (id) => (id ? applyTour(TOURS.find((tour) => tour.id === id)) : clear()),
    choosePalette: setPalette,
  });

  // Saved layouts remember their concept and palette alongside the furniture.
  // On 168C the theme's per-face record is saved with it, so 기본 배치로 되돌리기 after a reload
  // still puts back only what the theme laid.
  $('save-layout')?.addEventListener('click', () => {
    const applied = appliedHere(), record = state.themeRecord.get(scope());
    try { localStorage.setItem(STORAGE_KEY(storedScope()), JSON.stringify(applied && record ? { ...applied, themeRecord: record } : applied)); } catch { /* storage unavailable */ }
  });
  // A saved theme, without the record kept beside it (restored into state.themeRecord).
  function savedTheme() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY(storedScope()))); } catch { /* storage unavailable */ }
    if (!saved || !CONCEPTS.some((c) => c.id === saved.concept) || !PALETTES[saved.palette]) return null;
    const { themeRecord, ...applied } = saved;
    if (themeRecord) state.themeRecord.set(scope(), themeRecord); else state.themeRecord.delete(scope());
    return applied;
  }
  $('restore-layout')?.addEventListener('click', () => {
    const saved = savedTheme();
    if (saved) state.applied.set(scope(), saved);
    else state.applied.delete(scope());
    paint(); writeURL(); render();
  });
  $('reset-layout')?.addEventListener('click', () => clear({ resetLayout: false }));
  // A saved layout restored on opening a plan (studio restoreSaved) brings back the theme saved
  // with it, so props and colors match what was saved. Its room finishes come back with the
  // saved interior.
  hooks.onLayoutRestored = () => {
    const saved = savedTheme();
    if (!saved) return;
    state.applied.set(scope(), saved);
    paint(); render();
  };

  const hooksApi = {
    navigation() {
      return state.open ? { view: state.view, household: state.household, mood: state.mood, sheet: panel.dataset.sheet, scroll: panel.scrollTop } : null;
    },
    restoreNavigation(saved) {
      if (!saved || !supported()) { if (state.open) close(); return; }
      if (!state.open) open();
      state.household = saved.household;
      state.mood = saved.mood;
      state.view = saved.view === 'detail' && appliedHere() ? 'detail' : 'list';
      setSheet(saved.sheet);
      render();
      panel.scrollTop = saved.scroll;
    },
    onMode(mode) {
      if (mode !== 'overview' && state.open) close();
      tab.disabled = mode === 'complex' || !supported();tab.hidden=!supported();
      if(!supported()&&state.open)close();
      themes.onMode(supported()?mode:'complex');
      // The phone sidebar keeps the complex screen's scroll; start the unit at its top.
      if (mode === 'overview' && compact.matches) $('studio-sidebar').scrollTop = 0;
    },
    onVariant() {
      if(state.open&&supported())ensureTemplates();
      if(!supported()){close();return;}
      paint();
      writeURL();
      render();
    },
  };

  // Shared links (?concept=…&palette=…) open the unit with that concept applied.
  const linked = CONCEPTS.find((c) => c.id === params.get('concept'));
  if (linked && supported()) queueMicrotask(() => {
    hooks.setMode('overview');
    open();
    apply(linked.id, PALETTES[params.get('palette')] && linked.palettes.includes(params.get('palette')) ? params.get('palette') : undefined, { tour: params.get('conceptTour') || null });
  });

  if (import.meta.env.DEV && params.has('test')) {
    window.__concepts = {
      apply, setPalette, clear, open, close, snapshot: () => hooksApi.api.snapshot(), restore: (s) => hooksApi.api.restore(s),
      state: () => ({ open: state.open, view: state.view, household: state.household, mood: state.mood, applied: appliedHere() }),
      plan: (id, tour) => plan(conceptForTour(CONCEPTS.find((c) => c.id === id), tour)),
      ranked: () => ranked().map((r) => ({ id: r.concept.id, fit: r.fit, palette: r.palette })),
      colors: () => Object.fromEntries(Object.entries(MATERIALS).map(([slot, material]) => [slot, `#${material.color.getHexString()}`])),
    };
  }
  // Used by house tours (src/house-tours): stage a concept, then hand the plan back exactly
  // as it was — furniture, applied concept and floor finish of the loaded plan.
  hooksApi.api = {
    apply,
    // await prepare(concept, tour) before apply() so the 집들이 가구 is loaded (12/6: no longer loaded at start).
    prepare,
    roomId: modelRoomId,
    applied: (key = scope()) => state.applied.get(key)
      ?? (key === variant() || key === themePlan() ? appliedHere() : null),
    snapshot: () => {
      // On 168C, reading the finishes binds the interior first, which may restore the saved layout;
      // the furniture and theme are read after it so the snapshot is one consistent home.
      const finishes = is168c() && hooks.themeFinishes ? { finishes: hooks.themeFinishes.snapshot(), themeRecord: state.themeRecord.get(scope()) ?? null } : {};
      return { variant: variant(), scope: scope(), items: hooks.current().staging.snapshot(), applied: appliedHere() && { ...appliedHere() }, finish: $('finish')?.value ?? 'original', ...finishes };
    },
    restore(snap, { url = true } = {}) {
      if (!snap || snap.variant !== variant() || (snap.scope !== undefined && snap.scope !== scope())) return false;
      ensureTemplates();
      hooks.current().staging.restore(snap.items, hooks.rooms());
      if (snap.applied) state.applied.set(scope(), { ...snap.applied }); else state.applied.delete(scope());
      if (is168c() && hooks.themeFinishes && 'finishes' in snap) {
        hooks.themeFinishes.restoreSnapshot(snap.finishes);
        if (snap.themeRecord) state.themeRecord.set(scope(), snap.themeRecord); else state.themeRecord.delete(scope());
      }
      paint();
      setFinish(snap.finish);
      hooks.refreshLayout();
      if (url) writeURL();
      render();
      return true;
    },
  };
  return hooksApi;
}
