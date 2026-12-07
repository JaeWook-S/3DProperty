import {getBuildingUnits, getFloorUnits, getUnitModelVariants, variantForUnit} from '../property/unit-catalog.js';

// Plan images are the Archisketch public floorplan previews in previews/acro-types/ (sources listed in its sources.json),
// one drawing style for every type. A variant without an image shows the neutral plan drawing.
const TYPE_PREVIEW_OVERRIDE = {'148a-basic-catalog': '148A_expanded'}; // basic preview is unavailable; the plans are nearly the same
function previewPath(variant) {
  const match = /^(.+)-(basic|expanded)-[a-z]+$/.exec(variant || '');
  return match ? `acro-types/${TYPE_PREVIEW_OVERRIDE[variant] ?? `${match[1].toUpperCase()}_${match[2]}`}.webp` : null;
}
const variantLabel = key => key.includes('-basic-') ? '기본형' : '확장형';
// One neutral line plan, the size of the previews, for households whose own plan is still being prepared.
const PLAN_PLACEHOLDER = '<svg viewBox="0 0 124 94" fill="none" stroke="currentColor" stroke-linecap="square"><rect x="16" y="11" width="92" height="72" stroke-width="3"/><path d="M16 45H50M50 11V29M50 41V83M50 60H78M78 60V83M78 11V35M78 47H108" stroke-width="1.8"/><path d="M50 29A12 12 0 0 1 62 41M78 35A12 12 0 0 0 66 47" stroke-width="1"/><path d="M28 83H40M88 11H100" stroke-width="3" stroke-dasharray="2 2"/></svg>';
export function previewFloorCounts(building) {
  const counts = new Map();
  for (const row of getBuildingUnits(building)) if (getUnitModelVariants(row).length) counts.set(row.floor, (counts.get(row.floor) || 0) + 1);
  return counts;
}

// Areas read the way listings print them: 평 first, then ㎡, exclusive before supply (평 = ㎡ × 121/400, as in area-summary.js).
const pyeong = m2 => (m2 * 121 / 400).toFixed(1);
function areaLines(exclusive, supply) {
  const node = document.createElement('span'); node.className = 'unit-area-sizes';
  if (!Number.isFinite(exclusive) || !Number.isFinite(supply)) { node.textContent = '면적 확인 중'; return node; }
  const top = document.createElement('span'); top.innerHTML = `<b>${pyeong(exclusive)}평</b> 전용 / <b>${pyeong(supply)}평</b> 공급`;
  const bottom = document.createElement('span'); bottom.textContent = `${exclusive.toFixed(2)}㎡ 전용 / ${supply.toFixed(2)}㎡ 공급`;
  node.append(top, bottom); return node;
}
function unitName(name, detail) {
  const node = document.createElement('span'); node.className = 'unit-area-name'; node.textContent = name;
  if (detail) { const small = document.createElement('small'); small.textContent = detail; node.append(small); }
  return node;
}
function placeholder() {
  const plan = document.createElement('span'); plan.className = 'floor-plan-placeholder'; plan.setAttribute('aria-hidden', 'true'); plan.innerHTML = PLAN_PLACEHOLDER;
  return plan;
}

// Acro: one row per household on the chosen floor, with its catalog type and the 기본형/확장형 plans prepared for it.
function householdRows(selection, serviceBase) {
  return [...getFloorUnits(selection.building, selection.floor)].sort((a, b) => a.unit.localeCompare(b.unit, 'ko', {numeric: true})).map(row => ({
    key: row.unit, name: `${row.unit}호`, detail: row.type, exclusive: row.exclusiveM2, supply: row.supplyM2,
    selected: row.unit === selection.unit, variants: getUnitModelVariants(row), variant: variantForUnit(row, selection.sampleVariant),
    label: variantLabel, image: variant => previewPath(variant) ? new URL(`previews/${previewPath(variant)}`, serviceBase).href : null,
    caption: variant => `${row.modelType} ${variantLabel(variant)} 비교 평면 (아키스케치 공개 도면)`, pending: `${row.unit}호 평면은 준비 중입니다.`,
  }));
}
// Regional complexes have no household mapping: one row per example type, its 기본형/확장형 as the tabs.
// Two examples with the same name and form (송도 84 기본형 1, 2) stay separate rows.
function exampleRows(selection, examples) {
  const groups = new Map();
  for (const unit of examples) {
    const twin = examples.some(other => other !== unit && other.label === unit.label && other.area_type === unit.area_type);
    const key = twin ? unit.unitId : unit.label;
    if (!groups.has(key)) groups.set(key, {key, name: unit.label, detail: twin ? unit.title.slice(unit.label.length + 1) : '', units: []});
    groups.get(key).units.push(unit);
  }
  return [...groups.values()].map(group => {
    const chosen = group.units.find(unit => unit.variant === selection.sampleVariant), first = chosen ?? group.units[0];
    const byVariant = variant => group.units.find(unit => unit.variant === variant) ?? first;
    return {
      key: group.key, name: group.name, detail: group.detail || group.units.map(unit => unit.area_type).join(', '),
      exclusive: first.exclusive_m2, supply: first.supply_m2, selected: Boolean(chosen),
      variants: group.units.map(unit => unit.variant), variant: first.variant, label: variant => byVariant(variant).area_type,
      image: variant => byVariant(variant).preview, caption: variant => `${byVariant(variant).title} 평면 (아키스케치 공개 도면)`, pending: '',
    };
  });
}

// The area picker and plan card in the site tour's side panel (12/6, replaces the separate floor cards).
// Only the existing plan images are requested here. Models load on explicit navigation.
// Every household is listed the same way; the site tour says "준비 중" when an unprepared one is chosen.
export function installFloorUnitPreview({host, serviceBase, onChooseUnit, examples = null, buildingTitle = id => `${id}동`}) {
  host.innerHTML = `<div class="unit-area-heading"><span class="tour-field-title" id="tour-unit-label">면적 정보</span><span id="floor-units-count" role="status"></span></div>
<div class="unit-area"><button id="tour-unit" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="tour-unit-list" aria-labelledby="tour-unit-label tour-unit" disabled></button><ul id="tour-unit-list" role="listbox" aria-labelledby="tour-unit-label" hidden></ul></div>
<p id="floor-units-empty"></p>
<div id="tour-unit-plan" hidden><div id="tour-variant" role="group" aria-label="평면 종류"></div><div class="unit-plan-figure"></div><p class="unit-plan-caption"></p></div>`;
  const trigger = host.querySelector('#tour-unit'), list = host.querySelector('#tour-unit-list'), plan = host.querySelector('#tour-unit-plan');
  const tabs = host.querySelector('#tour-variant'), figure = host.querySelector('.unit-plan-figure'), caption = host.querySelector('.unit-plan-caption');
  let lastKey = '', rows = [];
  const options = () => [...list.querySelectorAll('[role=option]')];
  function close(focusTrigger) { list.hidden = true; trigger.setAttribute('aria-expanded', 'false'); if (focusTrigger) trigger.focus({preventScroll: true}); }
  function open() {
    if (trigger.disabled) return;
    list.hidden = false; trigger.setAttribute('aria-expanded', 'true');
    const target = options().find(node => node.getAttribute('aria-selected') === 'true') ?? options()[0];
    target?.focus({preventScroll: true}); target?.scrollIntoView({block: 'nearest'});
  }
  function choose(key, variant) { close(true); const row = rows.find(item => item.key === key); if (row) onChooseUnit(row.key, variant ?? row.variant); }
  trigger.addEventListener('click', () => list.hidden ? open() : close(false));
  trigger.addEventListener('keydown', event => { if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); open(); } });
  list.addEventListener('click', event => { const option = event.target.closest('[role=option]'); if (option) choose(option.dataset.unit); });
  list.addEventListener('keydown', event => {
    const all = options(), index = all.indexOf(document.activeElement);
    const move = next => { event.preventDefault(); all[(next + all.length) % all.length]?.focus(); };
    if (event.key === 'ArrowDown') move(index + 1); else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0); else if (event.key === 'End') move(all.length - 1);
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (all[index]) choose(all[index].dataset.unit); }
    else if (event.key === 'Escape') { event.preventDefault(); close(true); } else if (event.key === 'Tab') close(false);
  });
  document.addEventListener('pointerdown', event => { if (!list.hidden && !host.querySelector('.unit-area').contains(event.target)) close(false); });
  tabs.addEventListener('click', event => {
    const tab = event.target.closest('button[data-variant]'); const row = rows.find(item => item.selected);
    if (tab && row) onChooseUnit(row.key, tab.dataset.variant);
  });

  return {render(selection) {
    const key = JSON.stringify([selection.building, selection.floor, selection.unit, selection.sampleVariant]);
    if (key === lastKey) return;
    lastKey = key;
    const floorChosen = Boolean(selection.building && selection.floor);
    const focusedTab = tabs.contains(document.activeElement) ? document.activeElement.dataset.variant : null;
    rows = !floorChosen ? [] : examples ? exampleRows(selection, examples) : householdRows(selection, serviceBase);
    const current = rows.find(row => row.selected) ?? null;
    host.querySelector('#floor-units-count').textContent = !floorChosen ? '' : examples ? `예시 평형 ${rows.length}개` : `${buildingTitle(selection.building)} ${selection.floor}층 ${rows.length}세대`;
    const empty = host.querySelector('#floor-units-empty');
    empty.textContent = !floorChosen ? (examples ? '동과 층을 고르면 이 단지의 예시 평형과 면적을 볼 수 있어요.' : '동과 층을 고르면 그 층의 세대와 면적을 볼 수 있어요.')
      : examples ? '이 단지는 호수별 평면이 확인되지 않아 예시 평형으로 보여 드려요.'
      : rows.length ? '' : '이 층에 등록된 세대가 없습니다. 다른 층을 선택해 주세요.';
    empty.hidden = !empty.textContent;

    trigger.disabled = !rows.length; trigger.replaceChildren();
    if (current) trigger.append(unitName(current.name, current.detail), areaLines(current.exclusive, current.supply));
    else { const text = document.createElement('span'); text.className = 'unit-placeholder'; text.textContent = !floorChosen ? '동과 층을 먼저 선택하세요' : !rows.length ? '선택할 세대가 없습니다' : examples ? '평형을 선택하세요' : '호수를 선택하세요'; trigger.append(text); }
    const chevron = document.createElement('span'); chevron.className = 'unit-area-chevron'; chevron.setAttribute('aria-hidden', 'true'); trigger.append(chevron);
    list.replaceChildren(...rows.map(row => {
      const option = document.createElement('li'); option.role = 'option'; option.id = `tour-unit-option-${row.key}`; option.tabIndex = -1;
      option.dataset.unit = row.key; option.dataset.planReady = String(row.variants.length > 0); option.setAttribute('aria-selected', String(row.selected));
      option.append(unitName(row.name, row.detail), areaLines(row.exclusive, row.supply));
      return option;
    }));
    if (!rows.length) close(false);

    plan.hidden = !current; tabs.replaceChildren(); figure.replaceChildren(); caption.textContent = '';
    if (!current) return;
    plan.dataset.planReady = String(current.variants.length > 0);
    tabs.hidden = !current.variants.length;
    for (const variant of current.variants) {
      const tab = document.createElement('button'); tab.type = 'button'; tab.dataset.variant = variant; tab.textContent = current.label(variant);
      tab.setAttribute('aria-pressed', String(variant === current.variant)); tabs.append(tab);
    }
    const src = current.variants.length ? current.image(current.variant) : null;
    if (src) {
      const image = document.createElement('img'); image.className = 'unit-plan-image'; image.src = src; image.alt = current.caption(current.variant);
      image.decoding = 'async'; image.width = 300; image.height = 230;
      image.onerror = () => { image.replaceWith(placeholder()); caption.textContent = '이미지를 불러오지 못했어요. 2D 평면으로 확인해 주세요.'; };
      figure.append(image); caption.textContent = current.caption(current.variant);
    } else { figure.append(placeholder()); caption.textContent = current.pending || '평면 그림이 준비 중입니다.'; }
    if (focusedTab) [...tabs.querySelectorAll('button')].find(node => node.dataset.variant === focusedTab)?.focus({preventScroll: true});
  }};
}
