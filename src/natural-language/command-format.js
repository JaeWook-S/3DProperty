// 명령 형식과 검사.
// 자연어 모델이 내놓은 명령(JSON)이 규칙에 맞는지, 그리고 대상 가구/마감이
// 현재 집에 실제로 있는지 확인한다. 여기서는 "적용"하지 않는다. 적용은
// command-runner.js가 한다.
//
// context(현재 집 상태) 모양:
//   furniture: [{id, kind, title, x, z, angle, room}]
//   faces:     [{key, kind('wall'|'floor'|...), roomId, label}]
//   rooms:     [{id, name, kind?, center?:[x,z], bounds?:[minX,minZ,maxX,maxZ], polygon?, source?, sourceName?}]
//              source가 있으면 한 방을 나눈 구역(거실, 주방, 복도, 현관)이고 source는 실제 방 id다.
//   finishes:  [{id, label}]   (마감 카탈로그)
//   kinds:     [{kind, title, width?, depth?}] (놓을 수 있는 가구 종류)
//   segments:  planSegments() 결과 (허물 수 있는 내부 벽)
//   windows:   planWindows() 결과 (창가 배치용 창)
import { roomContains } from '../interior/wall-plan.js';

export const OPS = ['move_furniture', 'rotate_furniture', 'add_furniture', 'remove_furniture', 'set_finish', 'preview_finish', 'demolish_wall', 'query_estimate', 'query_count', 'undo', 'redo'];
// 조회 전용 동작(편집하지 않고 답만 돌려준다). command-runner가 이 집합으로 분기한다.
export const INFO_OPS = new Set(['query_estimate', 'query_count']);
// 미리보기 동작(기록 없이 화면에만 보여 준다). 적용/취소는 대화창이 받는다.
export const PREVIEW_OPS = new Set(['preview_finish']);
// 답에 쓰는 가구 이름. 카탈로그 이름 끝의 치수("소파 279 × 117cm")는 뗀다(인테리어 패널과 같은 규칙).
export const plainTitle = (title) => String(title ?? '').replace(/\s*\d+\s*×\s*\d+\s*cm$/, '');

// 한국어 낱말 → 가구 종류/이름에서 찾을 키워드
const ALIASES = {
  소파: ['sofa', '소파'], 침대: ['bed', '침대'], 책상: ['desk', '책상'],
  의자: ['chair', '의자'], 식탁: ['table', '식탁', 'dining'], 옷장: ['wardrobe', '옷장', 'closet'],
  수납장: ['cabinet', '수납'], 티비: ['tv'], tv: ['tv'], 러그: ['rug', '러그'], 조명: ['lamp', 'light', '조명'],
};

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const lower = (s) => String(s ?? '').toLowerCase();

// 구역(거실, 주방처럼 한 방을 나눈 곳)은 source에 실제 방 id를 갖는다. 가구, 면, 벽, 창은 실제 방 id를 쓴다.
const physicalOf = (room) => room?.source ?? room?.id ?? null;
const placeShape = (room) => ({ polygon_m: room.polygon ?? null, bounds_m: room.bounds ?? [-1e9, -1e9, 1e9, 1e9] });
// 가구가 그 장소 안에 있는지. 구역이면 실제 방이 같고 구역 모양 안이어야 한다.
function itemIn(item, room) {
  if (item.room !== physicalOf(room)) return false;
  return !room.source || !(room.polygon || room.bounds) || roomContains(placeShape(room), item.x, item.z);
}
// 가구가 지금 있는 장소. 구역이 있으면 구역을, 없으면 실제 방을 돌려준다.
const placeOf = (item, context) => (context.rooms ?? []).find((r) => r.source && itemIn(item, r)) ?? (context.rooms ?? []).find((r) => r.id === item.room) ?? null;
// 제목의 중심 낱말: 가장 뒤에 나오는 가구 낱말("식탁 의자"는 의자).
function headWord(title) {
  const t = lower(title); let best = null, at = -1;
  for (const k of Object.keys(ALIASES)) { const i = t.lastIndexOf(k); if (i > at) { at = i; best = k; } }
  return best;
}

function textMatches(item, ref) {
  const r = lower(ref).trim();
  if (!r) return false;
  const hay = `${lower(item.title)} ${lower(item.kind)}`;
  if (hay.includes(r)) return true;
  const alias = ALIASES[r] || ALIASES[r.replace(/\s/g, '')];
  return Array.isArray(alias) && alias.some((a) => hay.includes(lower(a)));
}

// 방 이름/아이디로 후보를 좁힌다. 방을 못 찾으면 방 조건은 무시한다.
function inRoom(item, roomRef, rooms) {
  if (!roomRef) return true;
  const r = lower(roomRef);
  const room = (rooms || []).find((x) => lower(x.id) === r || lower(x.name) === r || lower(x.name).includes(r));
  if (!room) return true;
  return itemIn(item, room);
}

// "그거/이거/방금 거/아까" 같은 대명사. 대상 생략 시와 함께 직전 대상으로 해석한다(B2 대화 맥락).
const PRONOUNS = new Set(['그거', '그걸', '그것', '그', '이거', '이걸', '이것', '저거', '저걸', '방금거', '방금', '아까거', '아까', '얘', '걔', 'it', 'that', 'this']);

// 대상 가구 하나를 찾는다. 못 찾거나 여러 개면 적용하지 말라고 알려준다.
// 대상이 비었거나 대명사면 context.lastTarget(직전에 다룬 가구)로 해석한다.
export function resolveTarget(ref, context, roomRef) {
  const items = context.furniture ?? [];
  const useLast = () => {
    const item = context.lastTarget?.id ? items.find((i) => i.id === context.lastTarget.id) : null;
    return item ? { id: item.id, item } : { error: '어떤 가구인지 알려주세요.' };
  };
  if (ref == null || ref === '') return useLast();
  const exact = items.find((i) => i.id === ref);
  if (exact) return { id: exact.id, item: exact };
  if (PRONOUNS.has(lower(ref).replace(/\s+/g, ''))) return useLast();
  let matches = items.filter((i) => textMatches(i, ref) && inRoom(i, roomRef, context.rooms));
  // "식탁"이 식탁 의자까지 잡지 않게, 여럿이면 중심 낱말이 같은 것만 남긴다.
  const word = lower(ref).replace(/\s/g, '');
  if (matches.length > 1 && ALIASES[word]) { const heads = matches.filter((m) => headWord(m.title) === word); if (heads.length) matches = heads; }
  if (matches.length === 1) return { id: matches[0].id, item: matches[0] };
  if (matches.length === 0) return { error: `"${ref}"에 해당하는 가구를 찾지 못했어요.` };
  const roomName = (id) => (context.rooms ?? []).find((r) => r.id === id)?.name ?? null;
  return {
    error: `"${ref}"가 ${matches.length}개 있어요. 번호로 골라 주세요.`,
    ambiguous: matches.map((m) => ({ id: m.id, title: roomName(m.room) && !m.title.includes(roomName(m.room)) ? `${plainTitle(m.title)} (${roomName(m.room)})` : plainTitle(m.title), room: m.room })),
  };
}

// 끝의 "(...)" 같은 부가 표기를 떼고 비교하기 좋게 다듬는다.
const clean = (s) => lower(s).replace(/\s*\([^)]*\)\s*$/, '').trim();

// 마감 이름 → 카탈로그의 마감 id. 모델이 라벨에 "(wall)" 등을 붙여 와도 맞춘다(양방향 부분일치).
export function resolveFinish(name, context) {
  const finishes = context.finishes ?? [];
  if (!name) return { error: '어떤 마감인지 알려주세요.' };
  const raw = lower(name).trim();
  const r = clean(name);
  const hit = finishes.find((f) => {
    const l = clean(f.label);
    return lower(f.id) === raw || l === r || (r && (l.includes(r) || r.includes(l)));
  });
  if (!hit) return { error: `"${name}" 마감을 카탈로그에서 찾지 못했어요.` };
  return { finishId: hit.id, label: hit.label };
}

// 가구 종류(kind) 확인: add_furniture용
export function resolveKind(kind, context) {
  const kinds = context.kinds ?? [];
  if (!kind) return { error: '어떤 가구를 놓을지 알려주세요.' };
  const r = clean(kind);
  const alias = ALIASES[r] || [];
  const hit = kinds.find((k) => {
    const t = clean(k.title), kk = lower(k.kind);
    return kk === r || t === r || (r && (t.includes(r) || r.includes(t))) ||
      alias.some((a) => kk.includes(lower(a)) || t.includes(lower(a)));
  });
  if (!hit) return { error: `"${kind}" 종류의 가구를 찾지 못했어요.` };
  return { kind: hit.kind, title: plainTitle(hit.title) };
}

// 마감 범위에 해당하는 표면(face) 키들을 모은다.
function finishKeys(scope, roomRef, context) {
  const wantWall = scope === 'wall';
  return (context.faces ?? []).filter((face) => {
    if (wantWall ? face.kind !== 'wall' : face.kind !== 'floor') return false;
    if (!roomRef) return true;
    const r = lower(roomRef);
    const room = (context.rooms ?? []).find((x) => lower(x.id) === r || lower(x.name).includes(r));
    return !room || face.roomId === physicalOf(room);
  }).map((f) => f.key);
}

// 방향 라벨 → 평면 단위 벡터(미터, x는 좌우 z는 앞뒤). 모델이 좌표를 못 내므로 코드가 해석한다.
const DIR_VECTORS = {
  left: [-1, 0], right: [1, 0], front: [0, -1], back: [0, 1], forward: [0, -1], backward: [0, 1],
  왼쪽: [-1, 0], 오른쪽: [1, 0], 왼: [-1, 0], 오른: [1, 0], 앞: [0, -1], 뒤: [0, 1],
};
const dirVec = (d) => DIR_VECTORS[lower(d).trim()] ?? null;


// 기준점(anchor)을 실제 좌표로 바꾼다. 좌표는 코드가 계산하고, 모델은 기준만 고른다.
function resolveAnchor(anchor, item, context) {
  const type = lower(anchor?.type ?? anchor?.kind).trim();
  if (type === 'room_center' || type === 'center' || type === '중앙' || type === '가운데') {
    // 방을 말하지 않으면 가구가 지금 있는 구역(없으면 방)의 가운데로 옮긴다.
    const room = anchor.room ? findRoom(anchor.room, context) : placeOf(item, context);
    if (anchor.room && !room) return { error: `"${anchor.room}" 공간을 찾지 못했어요.` };
    if (!room || !Array.isArray(room.center)) return { error: '방 중심 위치를 알 수 없어요.' };
    return { to: { x: room.center[0], z: room.center[1] }, note: anchor.room ? `${room.name} 가운데` : null };
  }
  if (type === 'beside' || type === 'near' || type === 'next_to' || type === '옆') {
    const ref = resolveTarget(anchor.ref ?? anchor.target, context);
    if (ref.error) return { error: ref.error };
    const dist = isNumber(anchor.dist) ? anchor.dist : 0.8;
    const [sx, sz] = dirVec(anchor.side) ?? [1, 0];
    return { to: { x: ref.item.x + sx * dist, z: ref.item.z + sz * dist } };
  }
  if (type === 'direction' || type === 'relative' || type === 'move') {
    const v = dirVec(anchor.dir ?? anchor.direction ?? anchor.side);
    if (!v) return { error: '어느 방향으로 옮길지 모르겠어요.' };
    const dist = isNumber(anchor.dist) ? anchor.dist : 0.5;
    return { to: { x: item.x + v[0] * dist, z: item.z + v[1] * dist } };
  }
  if (type === 'window' || type === '창가' || type === '창문' || type === '창') return windowAnchor(anchor, item, context);
  return { error: '어디로 옮길지 알려주세요 (예: 방 중심, 소파 옆, 창가, 왼쪽).' };
}

function findRoom(roomRef, context) {
  const r = lower(roomRef).trim();
  if (!r) return null;
  return (context.rooms ?? []).find((x) => lower(x.id) === r || lower(x.name) === r) ??
    (context.rooms ?? []).find((x) => lower(x.name).includes(r)) ?? null;
}

// 창가: 그 방에서 가장 넓은 창 앞. 가구가 창 쪽으로 뻗은 길이의 절반 + 15cm만큼 안쪽에 둔다.
// 긴 쪽이 창에 수직이면(소파 끝만 창에 닿는 모양) 90도 돌려 창과 나란히 둔다(turn).
// 창 좌표와 안쪽 방향은 planWindows()가 미리 계산해 둔다.
function windowAnchor(anchor, item, context) {
  const room = anchor.room ? findRoom(anchor.room, context) : null;
  if (anchor.room && !room) return { error: `"${anchor.room}" 공간을 찾지 못했어요.` };
  const roomId = room ? physicalOf(room) : item.room;
  const name = room?.name ?? (context.rooms ?? []).find((r) => r.id === roomId)?.name ?? '이 공간';
  let wins = (context.windows ?? []).filter((w) => w.room === roomId);
  // 구역이면 그 구역 쪽으로 난 창만 쓴다(거실 창가가 주방 창으로 가지 않게).
  if (room?.source) wins = wins.filter((w) => roomContains(placeShape(room), w.x + w.nx * 0.35, w.z + w.nz * 0.35));
  if (!wins.length) return { error: `${name}에는 창이 없어요. 방 중심이나 다른 가구 옆은 어떨까요?` };
  const far = (w) => Math.hypot(w.x - item.x, w.z - item.z);
  const best = wins.reduce((a, b) => (b.width > a.width + 0.01 || (Math.abs(b.width - a.width) <= 0.01 && far(b) < far(a)) ? b : a));
  const size = (context.kinds ?? []).find((k) => k.kind === item.kind) ?? {};
  const w = isNumber(size.width) ? size.width : 0.6, d = isNumber(size.depth) ? size.depth : 0.6, t0 = isNumber(item.angle) ? item.angle : 0;
  const acrossX = best.nx !== 0;   // 창이 x = 상수 벽에 있으면 창과 수직인 방향은 x
  const reachAt = (t) => { const c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)); return acrossX ? c * w + s * d : s * w + c * d; };
  const turn = w > d + 0.05 && reachAt(t0) > reachAt(t0 + Math.PI / 2) + 0.05;
  const dist = isNumber(anchor.dist) ? anchor.dist : reachAt(turn ? t0 + Math.PI / 2 : t0) / 2 + 0.15;
  return { to: { x: best.x + best.nx * dist, z: best.z + best.nz * dist }, note: anchor.room ? `${name} 창가` : '창가', turn };
}

// ---------------------------------------------------------------- 벽 허물기
// 평면의 내부 벽(interior-studio의 segments)을 LLM 컨텍스트용으로 줄인다.
// axis 'x'는 x 방향으로 뻗은 벽(z = center), 'z'는 z 방향으로 뻗은 벽(x = center)이다.
export function planSegments(segments, removed = []) {
  return (segments ?? []).map((s) => ({
    id: s.id, axis: s.axis, center: s.center, s0: s.s0, s1: s.s1, rooms: s.rooms ?? [], roomNames: s.roomNames ?? [], length: s.length,
    doors: (s.openings ?? []).filter((o) => o.kind === 'door' || o.kind === 'sliding').length,
    windows: (s.openings ?? []).filter((o) => o.kind === 'window').length,
    removed: removed.includes(s.id),
  }));
}

const roomArea = (room) => (Array.isArray(room?.bounds) ? (room.bounds[2] - room.bounds[0]) * (room.bounds[3] - room.bounds[1]) : Infinity);
// 벽을 설명할 기준 방: 사용자가 of로 말한 방, 아니면 두 방 중 작은 방(거실, 주방, 복도처럼 합쳐진 큰 방보다 구체적이다).
function segmentRef(seg, context, ofRef) {
  const rooms = (seg.rooms ?? []).map((id, i) => (context.rooms ?? []).find((r) => r.id === id) ?? { id, name: seg.roomNames?.[i] ?? id });
  if (ofRef) { const o = lower(ofRef).trim(); const hit = rooms.find((r) => lower(r.name) === o) ?? rooms.find((r) => lower(r.name).includes(o) || o.includes(lower(r.name))); if (hit) return hit; }
  return [...rooms].sort((a, b) => roomArea(a) - roomArea(b))[0] ?? null;
}
// 평면 화면 기준 방향(x 오른쪽, z 아래쪽). 기준 방 중심에서 벽이 어느 쪽에 있는지.
function segmentSide(seg, room) {
  const c = room?.center;
  if (!Array.isArray(c)) return null;
  return seg.axis === 'x' ? (seg.center < c[1] ? 'up' : 'down') : (seg.center < c[0] ? 'left' : 'right');
}
const SIDE_KO = { up: '위쪽', down: '아래쪽', left: '왼쪽', right: '오른쪽' };
const SIDE_ALIASES = { up: 'up', top: 'up', 위: 'up', 위쪽: 'up', 북: 'up', down: 'down', bottom: 'down', 아래: 'down', 아래쪽: 'down', 남: 'down', left: 'left', 왼: 'left', 왼쪽: 'left', right: 'right', 오른: 'right', 오른쪽: 'right' };
function describeSegment(seg, context) {
  const ref = segmentRef(seg, context);
  const side = segmentSide(seg, ref);
  const extra = [seg.doors ? `문 ${seg.doors}개` : null, seg.windows ? `창 ${seg.windows}개` : null].filter(Boolean).join(', ');
  return `${ref?.name ?? seg.roomNames.join(' - ')} ${side ? `${SIDE_KO[side]} ` : ''}벽 ${Number(seg.length).toFixed(2)}m${extra ? `, ${extra}` : ''}`;
}

// 허물 벽 하나를 찾는다. 방 이름으로 후보를 고르고, pick(긴/짧은/문 있는/문 없는)과 side(기준 방의 위/아래/왼쪽/오른쪽)로 좁힌다.
// 그래도 여러 개면 설명을 붙여 후보로 돌려준다(대화창이 번호로 다시 묻는다).
function resolveSegment(command, context) {
  const segs = (context.segments ?? []).filter((s) => !s.removed && Array.isArray(s.roomNames));
  const byId = command.id ?? command.segment;
  if (byId) {
    const seg = segs.find((s) => s.id === byId);
    return seg ? { id: seg.id, seg } : { error: '그 벽은 이미 허물었거나 찾을 수 없어요.' };
  }
  const roomRefs = command.rooms ?? command.between ?? command.room ?? command.target;
  const wants = (Array.isArray(roomRefs) ? roomRefs : [roomRefs]).filter(Boolean).map((x) => lower(x).trim());
  if (!wants.length) return { error: '어느 벽을 허물지 알려주세요 (예: 침실 1과 침실 2 사이).' };
  // 말한 방마다 해당하는 방 id들을 고른다. 이름이 정확히 같은 방 > 합쳐진 방의 부분 이름(거실 · 주방 · 복도의 "주방") > 이름 일부.
  // ("안방"이 "안방 화장실", "안방 발코니"까지 잡지 않게 한다.)
  const named = (context.rooms ?? []).length ? context.rooms : segs.flatMap((sg) => sg.rooms.map((id, i) => ({ id, name: sg.roomNames[i] })));
  const roomIds = (w) => {
    const name = (r) => lower(r.name).trim();
    const exact = named.filter((r) => name(r) === w || lower(r.id) === w);
    if (exact.length) return new Set(exact.map(physicalOf));
    const token = named.filter((r) => name(r).split(/[,\u00b7]/u).map((t) => t.trim()).includes(w));
    if (token.length) return new Set(token.map(physicalOf));
    return new Set(named.filter((r) => name(r).includes(w)).map(physicalOf));
  };
  const sets = wants.map(roomIds);
  const missing = wants.filter((w, i) => !sets[i].size);
  if (missing.length) return { error: `"${missing.join(', ')}" 공간을 찾지 못했어요.` };
  if (sets.length === 2 && sets[0].size === 1 && [...sets[0]].every((id) => sets[1].has(id)) && sets[1].size === 1) {
    return { error: `${wants.join(', ')}은(는) 이미 한 공간으로 트여 있어서 사이에 벽이 없어요.` };
  }
  const covers = (seg) => sets.every((set) => seg.rooms.some((id) => set.has(id))) && (sets.length < 2 || seg.rooms.some((id) => sets[0].has(id) && !sets[1].has(id)) || seg.rooms.some((id) => sets[1].has(id) && !sets[0].has(id)));
  let matches = segs.filter(covers);
  if (!matches.length) return { error: `${wants.join(', ')} 사이에 허물 수 있는 벽을 찾지 못했어요.` };
  const all = matches;
  const side = SIDE_ALIASES[lower(command.side).trim()];
  if (side && matches.length > 1) {
    const kept = matches.filter((seg) => segmentSide(seg, segmentRef(seg, context, command.of)) === side);
    if (kept.length) matches = kept;
  }
  const pick = lower(command.pick).replace(/[\s-]/g, '_');
  if (pick && matches.length > 1) {
    if (['long', 'longest', 'longer', '긴', '긴벽'].includes(pick)) matches = [matches.reduce((a, b) => (b.length > a.length ? b : a))];
    else if (['short', 'shortest', 'shorter', '짧은', '짧은벽'].includes(pick)) matches = [matches.reduce((a, b) => (b.length < a.length ? b : a))];
    else if (['door', 'with_door', '문'].includes(pick)) { const k = matches.filter((s) => s.doors > 0); if (k.length) matches = k; }
    else if (['no_door', 'without_door', 'nodoor'].includes(pick)) { const k = matches.filter((s) => !s.doors); if (k.length) matches = k; }
  }
  if (matches.length === 1) return { id: matches[0].id, seg: matches[0] };
  const list = matches.length ? matches : all;
  return {
    error: `허물 수 있는 벽이 ${list.length}개예요. 번호로 골라 주세요.`,
    ambiguous: list.map((m) => ({ id: m.id, title: describeSegment(m, context), length: m.length })),
  };
}

// ---------------------------------------------------------------- 창가
// 평면 정보(info.rooms, info.openings)에서 창가 배치에 쓸 창을 뽑는다.
// 창(window)은 전부, 미닫이(sliding)는 바깥이나 발코니로 나가는 것만 넣는다(방 사이 미닫이는 붙박이장, 드레스룸 문이다).
// 창 하나가 두 방에 걸치면 방마다 한 줄씩 넣고, nx/nz는 그 방 안쪽을 가리키는 단위 벡터다.
const isBalcony = (room) => ['balcony', 'open_balcony'].includes(room?.kind) || /발코니/.test(room?.name_ko ?? room?.name ?? '');
export function planWindows(info) {
  const rooms = (info?.rooms ?? []).filter((r) => r.polygon_m || r.bounds_m);
  const out = [];
  for (const o of info?.openings ?? []) {
    if ((o.kind !== 'window' && o.kind !== 'sliding') || !Array.isArray(o.center_m)) continue;
    const [x, z] = o.center_m;
    const sides = [-1, 1].map((s) => {
      const nx = o.axis === 'z' ? s : 0, nz = o.axis === 'x' ? s : 0;
      return { nx, nz, room: rooms.find((r) => roomContains(r, x + nx * 0.35, z + nz * 0.35)) ?? null };
    });
    if (o.kind === 'sliding' && sides.every((sd) => sd.room && !isBalcony(sd.room))) continue;
    for (const sd of sides) if (sd.room) out.push({ id: o.id, room: sd.room.id, x, z, nx: sd.nx, nz: sd.nz, width: o.width_m ?? 1 });
  }
  return out;
}

// 모델이 {"add_furniture":{kind,room}}처럼 동작명을 키로 쓴 경우 {op,...인자}로 바꾼다.
// (작은 모델이 가끔 이 형태로 뱉는다.) 이미 op가 있으면 그대로 둔다.
export function normalizeCommand(command) {
  if (!command || typeof command !== 'object' || command.op) return command;
  const key = Object.keys(command).find((k) => OPS.includes(k));
  if (!key) return command;
  const payload = command[key];
  return { op: key, ...(payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}) };
}

// 명령 하나를 해석해 실행 가능한 action으로 바꾼다.
// 반환: {ok:true, action, label} 또는 {ok:false, error, ambiguous?}
export function interpret(command, context) {
  command = normalizeCommand(command);
  if (!command || typeof command !== 'object') return { ok: false, error: '명령 형식이 올바르지 않아요.' };
  const op = command.op;
  if (!OPS.includes(op)) return { ok: false, error: `알 수 없는 동작이에요: ${op}` };

  if (op === 'undo' || op === 'redo') return { ok: true, action: { op }, label: op === 'undo' ? '되돌리기' : '다시 하기' };

  if (op === 'move_furniture') {
    const t = resolveTarget(command.target, context, command.room);
    if (t.error) return { ok: false, error: t.error, ambiguous: t.ambiguous };
    let x, z, note = null, turn = false;
    if (command.to && isNumber(command.to.x) && isNumber(command.to.z)) { x = command.to.x; z = command.to.z; }
    else if (command.by && isNumber(command.by.dx) && isNumber(command.by.dz)) { x = t.item.x + command.by.dx; z = t.item.z + command.by.dz; }
    else if (command.anchor) { const a = resolveAnchor(command.anchor, t.item, context); if (a.error) return { ok: false, error: a.error }; x = a.to.x; z = a.to.z; note = a.note ?? null; turn = Boolean(a.turn); }
    else return { ok: false, error: '옮길 위치(미터 좌표)나 기준점(방 중심, 소파 옆, 창가 등)이 필요해요.' };
    return { ok: true, action: { op, id: t.id, x: +x.toFixed(3), z: +z.toFixed(3), ...(turn ? { turn: true } : {}) },
      label: note ? `${plainTitle(t.item.title)} ${note}로 이동${turn ? ' (창과 나란히 돌림)' : ''}` : `${plainTitle(t.item.title)} 이동` };
  }

  if (op === 'rotate_furniture') {
    const t = resolveTarget(command.target, context, command.room);
    if (t.error) return { ok: false, error: t.error, ambiguous: t.ambiguous };
    const deg = isNumber(command.deg) ? command.deg : 90;
    return { ok: true, action: { op, id: t.id, deg }, label: `${plainTitle(t.item.title)} 회전` };
  }

  if (op === 'remove_furniture') {
    const t = resolveTarget(command.target, context, command.room);
    if (t.error) return { ok: false, error: t.error, ambiguous: t.ambiguous };
    return { ok: true, action: { op, id: t.id }, label: `${plainTitle(t.item.title)} 빼기` };
  }

  if (op === 'add_furniture') {
    const k = resolveKind(command.kind, context);
    if (k.error) return { ok: false, error: k.error };
    // 방을 말하지 않으면 지금 보고 있는 장소(context.currentPlace)에 놓는다.
    const room = command.room ? findRoom(command.room, context) : (context.rooms ?? []).find((r) => r.id === context.currentPlace) ?? null;
    if (command.room && !room) return { ok: false, error: `"${command.room}" 공간을 찾지 못했어요.` };
    return { ok: true, action: { op, kind: k.kind, room: room?.id ?? null }, label: `${room ? `${room.name}에 ` : ''}${k.title} 추가` };
  }

  // 미리보기는 마감 변경과 인자가 같다. 적용하지 않고 화면에만 보여 준다(command-runner, chat-panel).
  if (op === 'set_finish' || op === 'preview_finish') {
    if (command.scope !== 'wall' && command.scope !== 'floor') return { ok: false, error: '마감 범위는 벽 또는 바닥이어야 해요.' };
    const f = resolveFinish(command.finish, context);
    if (f.error) return { ok: false, error: f.error };
    const surfaces = (context.finishes ?? []).find((x) => x.id === f.finishId)?.surfaces;
    if (surfaces && !surfaces.includes(command.scope)) return { ok: false, error: `${f.label}은(는) ${command.scope === 'wall' ? '바닥' : '벽'}에만 쓸 수 있어요.` };
    const keys = finishKeys(command.scope, command.room, context);
    if (!keys.length) return { ok: false, error: '바꿀 표면을 찾지 못했어요.' };
    // 구역을 말해도 마감은 실제 방 단위로 바뀌므로 실제 방 이름(거실, 주방, 복도)을 알려 준다.
    const whereRoom = command.room ? findRoom(command.room, context) : null;
    const where = whereRoom ? (whereRoom.sourceName ?? whereRoom.name) : null;
    const label = `${where ? `${where} ` : ''}${command.scope === 'wall' ? '벽' : '바닥'} ${f.label}`;
    return { ok: true, action: { op, keys, finishId: f.finishId }, label: op === 'preview_finish' ? `${label} 미리보기` : label };
  }

  if (op === 'demolish_wall') {
    const s = resolveSegment(command, context);
    if (s.error) return { ok: false, error: s.error, ambiguous: s.ambiguous };
    const extra = [s.seg.doors ? `문 ${s.seg.doors}개` : null, s.seg.windows ? `창 ${s.seg.windows}개` : null].filter(Boolean).join(', ');
    return { ok: true, action: { op, id: s.id }, label: `${describeSegment(s.seg, context).replace(/, (문|창) .*$/, '')} 허물기${extra ? ` (${extra} 함께 철거)` : ''}` };
  }

  if (op === 'query_estimate') return { ok: true, action: { op }, label: '견적 조회' };

  if (op === 'query_count') {
    const ref = command.kind ?? command.target ?? command.furniture;
    const items = context.furniture ?? [];
    const matched = ref ? items.filter((i) => textMatches(i, ref)) : items;
    const name = ref ? plainTitle(matched[0]?.title ?? String(ref)) : '가구';
    return { ok: true, action: { op, text: ref ? `지금 ${name} ${matched.length}개 있어요.` : `지금 가구가 ${matched.length}개 있어요.` }, label: '개수 조회' };
  }

  return { ok: false, error: `처리할 수 없는 동작이에요: ${op}` };
}
