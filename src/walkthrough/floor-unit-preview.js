import {getBuildingUnits, getFloorUnits, getUnitModelVariants, variantForUnit} from '../property/unit-catalog.js';

// Card images are the Archisketch public floorplan previews in previews/acro-types/ (sources listed in its sources.json),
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

// A catalog list beside the cutaway, never a spatial arrangement on its floor plate.
// Only the existing PNG previews are requested here. Models load on explicit navigation.
// Every household is shown the same way; the site tour says "준비 중" when an unprepared one is chosen.
export function installFloorUnitPreview({host, serviceBase, onChooseUnit, onOpen}) {
  host.innerHTML = `<div class="floor-units-heading"><p>FLOOR PREVIEW</p><h2 id="floor-units-title">층별 호수 미리보기</h2><span id="floor-units-count" role="status"></span></div><div id="floor-unit-list" role="list" aria-label="선택층 등록 호수"></div><p id="floor-units-empty">동과 층을 고르면 등록된 호수와 평면을 볼 수 있어요.</p>`;
  const list = host.querySelector('#floor-unit-list');
  let lastKey = '', lastFloorKey = '';
  host.addEventListener('click', event => {
    const button = event.target.closest('button[data-unit]');
    if (!button || !host.contains(button)) return;
    onChooseUnit(button.dataset.unit, button.dataset.variant);
    if (button.dataset.open) onOpen(button.dataset.open);
  });
  function button(text, row, action, variant) {
    const node = document.createElement('button'); node.type = 'button'; node.textContent = text;
    node.dataset.unit = row.unit; node.dataset.focusKey = `${row.unit}:${action}:${variant || ''}`;
    if (variant) node.dataset.variant = variant;
    if (action === 'plan' || action === '3d') node.dataset.open = action;
    return node;
  }
  return {render(selection) {
    const key = JSON.stringify([selection.building, selection.floor, selection.unit, selection.sampleVariant]);
    if (key === lastKey) return;
    lastKey = key;
    const focused = host.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    const floorKey = `${selection.building}/${selection.floor}`;
    const scrollTop = floorKey === lastFloorKey ? host.scrollTop : 0; lastFloorKey = floorKey;
    const rows = getFloorUnits(selection.building, selection.floor);
    host.querySelector('#floor-units-title').textContent = selection.building && selection.floor ? `${selection.building}동 ${selection.floor}층` : '층별 호수 미리보기';
    host.querySelector('#floor-units-count').textContent = rows.length ? `${rows.length}호` : '';
    const empty = host.querySelector('#floor-units-empty'); empty.hidden = !!rows.length;
    empty.textContent = selection.floor ? '이 층에 등록된 세대가 없습니다. 다른 층을 선택해 주세요.' : '동과 층을 고르면 등록된 호수와 평면을 볼 수 있어요.';
    list.replaceChildren();
    for (const row of [...rows].sort((a,b) => a.unit.localeCompare(b.unit, 'ko', {numeric:true}))) {
      const allowed = getUnitModelVariants(row), variant = variantForUnit(row, selection.sampleVariant), selected = row.unit === selection.unit;
      const card = document.createElement('article'); card.className = 'floor-unit-card'; card.role = 'listitem'; card.dataset.unit = row.unit; card.dataset.planReady = String(allowed.length > 0); card.dataset.selected = String(selected);
      const select = button('', row, 'select', variant); select.className = 'floor-unit-select'; select.setAttribute('aria-pressed', String(selected)); select.setAttribute('aria-label', `${row.unit}호 ${row.type} 평면 선택`);
      if (allowed.length && previewPath(variant)) {
        const image = document.createElement('img'); image.src = new URL(`previews/${previewPath(variant)}`, serviceBase).href; image.alt = `${row.modelType} ${variantLabel(variant)} 비교 평면`; image.loading = 'lazy'; image.decoding = 'async'; image.width = 124; image.height = 94;
        image.onerror = () => { image.hidden = true; const note = document.createElement('small'); note.className = 'floor-preview-error'; note.textContent = '이미지 로딩 실패 2D 평면으로 확인'; select.prepend(note); };
        select.append(image);
      } else {
        const plan = document.createElement('span'); plan.className = 'floor-plan-placeholder'; plan.setAttribute('aria-hidden', 'true'); plan.innerHTML = PLAN_PLACEHOLDER; select.append(plan);
      }
      const caption = document.createElement('span'); caption.className = 'floor-unit-caption';
      const name = document.createElement('strong'); name.textContent = `${row.unit}호`; const type = document.createElement('span'); type.textContent = row.type;
      const state = document.createElement('small'); state.textContent = allowed.length ? `${row.modelType} 비교 평면` : '평면 보기'; caption.append(name,type,state); select.append(caption); card.append(select);
      if (allowed.length) {
        const choices = document.createElement('div'); choices.className = 'floor-unit-variants'; choices.role = 'group'; choices.setAttribute('aria-label', `${row.unit}호 비교할 평면`);
        for (const key of allowed) { const choice = button(variantLabel(key), row, 'variant', key); choice.setAttribute('aria-pressed', String(variant === key)); choices.append(choice); }
        card.append(choices);
        if (selected) { const links = document.createElement('div'); links.className = 'floor-unit-actions'; links.append(button('2D 평면',row,'plan',variant),button('실내 3D →',row,'3d',variant)); card.append(links); }
      }
      list.append(card);
    }
    host.scrollTop = scrollTop;
    // Keep newly selected actions visible in the desktop panel; never move the mobile page.
    if (matchMedia('(min-width:651px)').matches && selection.unit) list.querySelector('[data-selected="true"]')?.scrollIntoView({block:'nearest'});
    if (focused) [...host.querySelectorAll('button')].find(node => node.dataset.focusKey === focused)?.focus({preventScroll:true});
  }};
}
