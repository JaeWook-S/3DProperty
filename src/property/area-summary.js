import catalog from './acro-unit-areas.json';
import './area-summary.css';

const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};

// Registered areas are metadata, not the mesh footprint or the sum of room polygons.
// Basic/expanded layouts share the same type's supply and exclusive areas.
// area: 평면 정의에 붙은 면적(구조 평형, 지역 단지). 없으면 타입 이름으로 찾는다.
export function renderAreaSummary(host, unitType, { exclusiveOnly = false, area: given = null } = {}) {
  const area = given ?? catalog.units[unitType];
  host.classList.add('area-summary');
  host.setAttribute('aria-label', exclusiveOnly ? `${unitType} 전용면적` : `${unitType} 공급면적과 전용면적`);
  host.setAttribute('aria-live', 'polite');
  host.replaceChildren();
  if (!area) {
    host.append(node('p', '면적 확인 중'));
    return;
  }
  const pyeong = value => `약 ${(value * 121 / 400).toFixed(2)}평`;
  if (exclusiveOnly) {
    const value = area.exclusiveM2;
    const line = node('p', undefined, 'area-summary-single');
    line.append(node('strong', `${value.toFixed(2)}㎡`), ' ', node('span', pyeong(value)));
    host.append(line);
    return;
  }
  const list = node('dl', undefined, 'area-summary-values');
  for (const [label, value] of [['공급면적', area.supplyM2], ['전용면적', area.exclusiveM2]]) {
    const cell = node('div');
    const description = node('dd');
    description.append(node('strong', `${value.toFixed(2)}㎡`), node('span', pyeong(value)));
    cell.append(node('dt', label), description);
    list.append(cell);
  }
  host.append(list);
}
