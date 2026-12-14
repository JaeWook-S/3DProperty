import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interpret, resolveTarget, planSegments, planWindows } from '../src/natural-language/command-format.js';
import { runCommands, confirmPreview, cancelPreview } from '../src/natural-language/command-runner.js';
import { isYes, isNo, parseChoice } from '../src/natural-language/chat-panel.js';
import { createMockProvider } from '../src/natural-language/providers/model-mock.js';
import { interiorWallSegments } from '../src/interior/wall-plan.js';
import { FINISHES } from '../src/interior/finish-catalog.js';

// 테스트용 가짜 집과 가짜 편집 API. interior.api와 같은 모양만 흉내 낸다.
function makeScene() {
  const furniture = [
    { id: 'sofa-1', kind: 'sofa', title: '거실 소파', x: 1, z: 1, angle: 0, room: 'living' },
    { id: 'bed-1', kind: 'bed', title: '안방 침대', x: 3, z: 2, angle: 0, room: 'bedroom' },
  ];
  const faces = [
    { key: 'living-wall-1', kind: 'wall', roomId: 'living', label: '거실 벽' },
    { key: 'living-floor-1', kind: 'floor', roomId: 'living', label: '거실 바닥' },
  ];
  const calls = [];
  const api = {
    furniture: () => furniture.map((f) => ({ ...f })),
    faces: () => faces.map((f) => ({ ...f })),
    moveFurniture: (id, x, z) => { calls.push(['move', id, x, z]); const f = furniture.find((i) => i.id === id); f.x = x; f.z = z; },
    rotateFurniture: (id) => { calls.push(['rotate', id]); const f = furniture.find((i) => i.id === id); f.angle += Math.PI / 2; },
    addFurniture: (kind) => { calls.push(['add', kind]); furniture.push({ id: `added-${furniture.length}`, kind, title: kind, x: 0, z: 0, angle: 0, room: 'living' }); },
    removeFurniture: (id) => { calls.push(['remove', id]); const i = furniture.findIndex((x) => x.id === id); if (i >= 0) furniture.splice(i, 1); },
    applyFinish: (keys, finishId) => { calls.push(['finish', keys, finishId]); },
    preview: (keys, finishId) => { calls.push(['preview', keys, finishId]); },
    clearPreview: () => { calls.push(['clearPreview']); },
    demolish: (id) => { calls.push(['demolish', id]); },
    undo: () => { calls.push(['undo']); },
    redo: () => { calls.push(['redo']); },
  };
  const context = {
    furniture: api.furniture(), faces: api.faces(),
    rooms: [{ id: 'living', name: '거실' }, { id: 'bedroom', name: '안방' }],
    finishes: [{ id: 'grey-soft', label: '밝은 회색' }],
    kinds: [{ kind: 'chair', title: '의자' }],
  };
  return { api, context, calls, furniture };
}

test('잘못된 동작과 불완전한 명령은 거절한다', () => {
  const { context } = makeScene();
  assert.equal(interpret({ op: 'teleport' }, context).ok, false);
  assert.equal(interpret({ op: 'move_furniture', target: '소파' }, context).ok, false); // 좌표 없음
});

test('대상 찾기: 하나면 찾고, 없거나 비면 알려준다', () => {
  const { context } = makeScene();
  assert.equal(resolveTarget('소파', context).id, 'sofa-1');
  assert.ok(resolveTarget('없는가구', context).error);
  assert.ok(resolveTarget('', context).error);
});

test('이동 명령을 적용하면 좌표가 바뀐다', async () => {
  const { api, context, furniture } = makeScene();
  const r = await runCommands([{ op: 'move_furniture', target: '소파', to: { x: 2.5, z: 1.0 } }], { api, context });
  assert.equal(r.applied, true);
  assert.equal(furniture.find((f) => f.id === 'sofa-1').x, 2.5);
});

test('대상이 모호하면 적용하지 않고 후보를 준다', async () => {
  const { api, context, calls } = makeScene();
  context.furniture.push({ id: 'sofa-2', kind: 'sofa', title: '서재 소파', x: 5, z: 5, room: 'study' });
  const r = await runCommands([{ op: 'move_furniture', target: '소파', to: { x: 0, z: 0 } }], { api, context });
  assert.equal(r.applied, false);
  assert.equal(r.ambiguous.length, 2);
  assert.equal(calls.length, 0);
});

test('마감 변경: 거실 벽에 적용된다', async () => {
  const { api, context, calls } = makeScene();
  const r = await runCommands([{ op: 'set_finish', scope: 'wall', room: '거실', finish: '밝은 회색' }], { api, context });
  assert.equal(r.applied, true);
  const finishCall = calls.find((c) => c[0] === 'finish');
  assert.deepEqual(finishCall[1], ['living-wall-1']);
  assert.equal(finishCall[2], 'grey-soft');
});

test('마감 변경과 미리보기: 벽 전용 마감은 바닥에 쓰지 않는다', async () => {
  const { api, context, calls } = makeScene();
  context.finishes = [{ id: 'wp-white', label: '실크 · 화이트', surfaces: ['wall'] }, { id: 'fl-oak', label: '강마루 · 오크', surfaces: ['floor'] }];
  for (const op of ['set_finish', 'preview_finish']) {
    const bad = await runCommands([{ op, scope: 'floor', room: '거실', finish: '실크 · 화이트' }], { api, context });
    assert.equal(bad.applied, false);
    assert.match(bad.reason, /벽에만/);
  }
  assert.match((await runCommands([{ op: 'set_finish', scope: 'wall', room: '거실', finish: '강마루 · 오크' }], { api, context })).reason, /바닥에만/);
  assert.equal(calls.length, 0);
  assert.equal((await runCommands([{ op: 'set_finish', scope: 'floor', room: '거실', finish: '강마루 · 오크' }], { api, context })).applied, true);
});

test('가짜 모델: 되돌리기 지시 -> 명령 -> 적용', async () => {
  const { api, context, calls } = makeScene();
  const { commands } = await createMockProvider().propose('방금 거 되돌려', context);
  assert.deepEqual(commands, [{ op: 'undo' }]);
  const r = await runCommands(commands, { api, context });
  assert.equal(r.applied, true);
  assert.deepEqual(calls.at(-1), ['undo']);
});

test('가짜 모델: 회전 지시 -> 소파 회전', async () => {
  const { api, context, calls } = makeScene();
  const { commands } = await createMockProvider().propose('소파 돌려줘', context);
  const r = await runCommands(commands, { api, context });
  assert.equal(r.applied, true);
  assert.ok(calls.some((c) => c[0] === 'rotate' && c[1] === 'sofa-1'));
});

// ---------------------------------------------------------------- 벽 허물기
// 거실(합쳐진 큰 방)과 침실 3 사이 벽 2개, 침실 1과 침실 2 사이 벽 1개.
function wallScene() {
  const scene = makeScene();
  scene.context.rooms = [
    { id: 'living', name: '거실 · 주방 · 복도', center: [5, 5], bounds: [0, 0, 10, 10] },
    { id: 'bed-3', name: '침실 3', center: [8, 8], bounds: [7, 7, 9, 9] },
    { id: 'bed-1', name: '침실 1', center: [1, 1], bounds: [0, 0, 2, 2] },
    { id: 'bed-2', name: '침실 2', center: [3, 1], bounds: [2, 0, 4, 2] },
  ];
  scene.context.segments = planSegments([
    { id: 'w-left', axis: 'z', center: 7, s0: 7, s1: 9, rooms: ['living', 'bed-3'], roomNames: ['거실 · 주방 · 복도', '침실 3'], length: 3.3, openings: [{ kind: 'door' }] },
    { id: 'w-top', axis: 'x', center: 7, s0: 7, s1: 9, rooms: ['bed-3', 'living'], roomNames: ['침실 3', '거실 · 주방 · 복도'], length: 2.26, openings: [] },
    { id: 'w-12', axis: 'z', center: 2, s0: 0, s1: 2, rooms: ['bed-1', 'bed-2'], roomNames: ['침실 1', '침실 2'], length: 2.37, openings: [] },
    { id: 'w-gone', axis: 'x', center: 2, s0: 0, s1: 2, rooms: ['bed-1', 'living'], roomNames: ['침실 1', '거실 · 주방 · 복도'], length: 2, openings: [] },
  ], ['w-gone']);
  return scene;
}

test('벽 허물기: 벽이 하나면 바로 허문다', async () => {
  const { api, context, calls } = wallScene();
  const r = await runCommands([{ op: 'demolish_wall', rooms: ['침실 1', '침실 2'] }], { api, context });
  assert.equal(r.applied, true);
  assert.deepEqual(calls.at(-1), ['demolish', 'w-12']);
});

test('벽 허물기: 여러 개면 설명을 붙인 후보를 돌려주고, 아무것도 허물지 않는다', async () => {
  const { api, context, calls } = wallScene();
  const r = await runCommands([{ op: 'demolish_wall', rooms: ['거실', '침실 3'] }], { api, context });
  assert.equal(r.applied, false);
  assert.equal(r.index, 0);
  assert.deepEqual(r.ambiguous.map((a) => a.id), ['w-left', 'w-top']);
  assert.equal(r.ambiguous[0].title, '침실 3 왼쪽 벽 3.30m, 문 1개');
  assert.equal(r.ambiguous[1].title, '침실 3 위쪽 벽 2.26m');
  assert.equal(calls.length, 0);
});

test('벽 허물기: 긴 벽, 방향, id로 하나를 고른다', async () => {
  const { context } = wallScene();
  assert.equal(interpret({ op: 'demolish_wall', rooms: ['거실', '침실 3'], pick: 'short' }, context).action.id, 'w-top');
  assert.equal(interpret({ op: 'demolish_wall', rooms: ['거실', '침실 3'], side: 'left', of: '침실 3' }, context).action.id, 'w-left');
  const byId = interpret({ op: 'demolish_wall', rooms: ['거실', '침실 3'], id: 'w-left' }, context);
  assert.equal(byId.action.id, 'w-left');
  assert.equal(byId.label, '침실 3 왼쪽 벽 3.30m 허물기 (문 1개 함께 철거)');
});

test('벽 허물기: 이미 허문 벽은 후보에서 뺀다', () => {
  const { context } = wallScene();
  assert.equal(interpret({ op: 'demolish_wall', rooms: ['침실 1', '거실'] }, context).ok, false);
  assert.equal(interpret({ op: 'demolish_wall', id: 'w-gone' }, context).ok, false);
});

test('후보 고르기: 번호, 서수, 긴 것과 짧은 것', () => {
  const c = [{ id: 'a', length: 3.3 }, { id: 'b', length: 2.26 }];
  assert.equal(parseChoice('1', c), 0);
  assert.equal(parseChoice('2번', c), 1);
  assert.equal(parseChoice('두 번째', c), 1);
  assert.equal(parseChoice('긴 거', c), 0);
  assert.equal(parseChoice('짧은 벽으로', c), 1);
  assert.equal(parseChoice('3번', c), -1);
  assert.equal(parseChoice('2m 옮겨줘', c), -1);
  assert.equal(parseChoice('소파 돌려줘', c), -1);
});

// ---------------------------------------------------------------- 마감 미리보기
test('미리보기: 화면에만 띄우고 적용은 하지 않는다', async () => {
  const { api, context, calls } = makeScene();
  const r = await runCommands([{ op: 'preview_finish', scope: 'wall', room: '거실', finish: '밝은 회색' }], { api, context });
  assert.equal(r.applied, true);
  assert.deepEqual(r.preview, { keys: ['living-wall-1'], finishId: 'grey-soft', label: '거실 벽 밝은 회색' });
  assert.deepEqual(calls, [['preview', ['living-wall-1'], 'grey-soft']]);
});

test('미리보기: 확정하면 지우고 적용, 취소하면 지우기만', () => {
  const { api, calls } = makeScene();
  const preview = { keys: ['living-wall-1'], finishId: 'grey-soft', label: '거실 벽 밝은 회색' };
  confirmPreview(preview, api);
  assert.deepEqual(calls, [['clearPreview'], ['finish', ['living-wall-1'], 'grey-soft']]);
  calls.length = 0;
  cancelPreview(api);
  assert.deepEqual(calls, [['clearPreview']]);
});

test('미리보기: 편집과 섞이면 거절한다', async () => {
  const { api, context, calls } = makeScene();
  const r = await runCommands([{ op: 'preview_finish', scope: 'wall', finish: '밝은 회색' }, { op: 'rotate_furniture', target: '소파' }], { api, context });
  assert.equal(r.applied, false);
  assert.equal(calls.length, 0);
});

test('미리보기 답: 적용과 취소를 구분하고, 다른 요청은 둘 다 아니다', () => {
  for (const t of ['응', '좋아', '적용', '적용해 주세요', '이걸로 해줘', 'ok']) assert.equal(isYes(t), true, t);
  for (const t of ['아니', '별로야', '취소', '원래대로 해줘']) assert.equal(isNo(t), true, t);
  for (const t of ['어두운 색으로 보여줘', '바닥도 바꿔줘', '네 번째']) { assert.equal(isYes(t), false, t); assert.equal(isNo(t), false, t); }
});

// ---------------------------------------------------------------- 창가
function windowScene() {
  const scene = makeScene();
  scene.context.kinds = [{ kind: 'sofa', title: '소파', depth: 0.9 }];
  scene.context.windows = [
    { id: 'big', room: 'living', x: 2, z: 0, nx: 0, nz: 1, width: 3.6 },
    { id: 'small', room: 'living', x: 0, z: 2, nx: 1, nz: 0, width: 1.2 },
  ];
  return scene;
}

test('창가: 가장 넓은 창 앞, 창 쪽으로 뻗은 길이의 절반 + 15cm 안쪽으로 옮긴다', () => {
  const { context } = windowScene();
  context.kinds = [{ kind: 'sofa', title: '소파', width: 2.8, depth: 0.9 }];
  // 회전 0: 창(z = 0 벽)과 수직인 z 방향 길이는 깊이 0.9 -> 0.45 + 0.15
  const r = interpret({ op: 'move_furniture', target: '소파', anchor: { type: 'window' } }, context);
  assert.equal(r.ok, true);
  assert.deepEqual([r.action.x, r.action.z], [2, 0.6]);
  assert.equal(r.label, '거실 소파 창가로 이동');
  assert.equal(r.action.turn, undefined);
  // 창이 x = 0 벽에 있으면 긴 쪽(2.8m)이 창에 수직이라 90도 돌리고, x 방향 길이는 깊이 0.9가 된다
  context.windows = [{ id: 'side', room: 'living', x: 0, z: 2, nx: 1, nz: 0, width: 3 }];
  const side = interpret({ op: 'move_furniture', target: '소파', anchor: { type: 'window' } }, context);
  assert.deepEqual([side.action.x, side.action.z, side.action.turn], [0.6, 2, true]);
  assert.equal(side.label, '거실 소파 창가로 이동 (창과 나란히 돌림)');
  // 이미 나란하면(90도) 돌리지 않는다
  context.furniture[0].angle = Math.PI / 2;
  const turned = interpret({ op: 'move_furniture', target: '소파', anchor: { type: 'window' } }, context);
  assert.deepEqual([turned.action.x, turned.action.z, turned.action.turn], [0.6, 2, undefined]);
});

test('창가: 돌리고 옮기며, 실패하면 회전까지 되돌린다', async () => {
  const { api, context, calls } = windowScene();
  context.kinds = [{ kind: 'sofa', title: '소파', width: 2.8, depth: 0.9 }];
  context.windows = [{ id: 'side', room: 'living', x: 0, z: 2, nx: 1, nz: 0, width: 3 }];
  const ok = await runCommands([{ op: 'move_furniture', target: '소파', anchor: { type: 'window' } }], { api, context });
  assert.equal(ok.applied, true);
  assert.deepEqual(calls.map((c) => c[0]), ['rotate', 'move']);
  calls.length = 0;
  api.moveFurniture = () => { throw new Error('막힘'); };
  const bad = await runCommands([{ op: 'rotate_furniture', target: '소파', deg: 180 }, { op: 'move_furniture', target: '소파', to: { x: 1, z: 1 } }], { api, context });
  assert.equal(bad.applied, false);
  // 180도 회전은 한 번에 돌리므로(편집 기록 하나) 하나만 되돌린다(12/14부터 임의 각도).
  assert.equal(calls.filter((c) => c[0] === 'undo').length, 1);
});

test('창가: 창이 없는 방이면 이유를 말한다', () => {
  const { context } = windowScene();
  const r = interpret({ op: 'move_furniture', target: '소파', anchor: { type: 'window', room: '안방' } }, context);
  assert.equal(r.ok, false);
  assert.match(r.error, /안방에는 창이 없어요/);
});

test('가짜 모델: 창가, 미리보기, 벽 허물기 문장', async () => {
  const { context } = wallScene();
  const mock = createMockProvider();
  assert.deepEqual((await mock.propose('소파를 창가로', context)).commands[0].anchor, { type: 'window' });
  assert.equal((await mock.propose('침실 3 벽을 밝은 회색으로 미리 보여줘', context)).commands[0].op, 'preview_finish');
  assert.deepEqual((await mock.propose('침실 1과 침실 2 사이 벽 허물어줘', context)).commands[0].rooms, ['침실 1', '침실 2']);
});

test('가짜 모델: 문장에 나온 마감을 그 면에 쓸 수 있는 것 중에서 고른다', async () => {
  const mock = createMockProvider();
  const context = { rooms: [{ id: 'living', name: '거실' }], furniture: [], finishes: FINISHES.map((f) => ({ id: f.id, label: f.name, surfaces: f.surfaces })) };
  const finishOf = async (text) => (await mock.propose(text, context)).commands[0]?.finish;
  assert.equal(await finishOf('거실 바닥을 오크로 미리 보여줘'), '강마루 내추럴 오크');
  assert.equal(await finishOf('거실 벽을 세이지 그린으로'), '실크 세이지 그린');
  assert.equal(await finishOf('거실 벽을 마이크로시멘트로 하면 어때?'), '마이크로시멘트 라이트 그레이');
  assert.equal(await finishOf('거실 벽을 밝은 회색으로'), '마이크로시멘트 라이트 그레이');
  const unknown = await mock.propose('거실 바닥을 예쁘게 바꿔줘', context);
  assert.equal(unknown.commands.length, 0);
  assert.match(unknown.reply, /바닥에는 예를 들어/);
});

test('답에 쓰는 가구 이름에서 카탈로그 치수를 뗀다', async () => {
  const { api, context } = makeScene();
  context.furniture[0].title = '소파 279 × 117cm';
  const r = await runCommands([{ op: 'rotate_furniture', target: '소파' }], { api, context });
  assert.equal(r.steps[0].label, '소파 시계 방향 90° 회전');
});

// ---------------------------------------------------------------- 실제 평면 데이터
const planInfo = (path) => { const src = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')); return { rooms: src.rooms.map((r) => ({ ...r, name_ko: r.name })), openings: src.openings }; };
const PLANS = {
  '168C 확장형': '../assets/models/acro-river-park/168c/archisketch-vr-kitchen-v2/expanded/model-info.json',
  '112A 확장형': '../assets/models/acro-river-park/112a/archisketch-metric-v1/expanded/model-info.json',
};

test('실제 평면: 거실 창가는 가장 넓은 창이고, 방 사이 미닫이(붙박이장 문)는 창으로 치지 않는다', () => {
  const info = planInfo(PLANS['168C 확장형']);
  const wins = planWindows(info);
  const living = info.rooms.find((r) => r.kind === 'living');
  const mine = wins.filter((w) => w.room === living.id);
  assert.equal(mine.reduce((a, b) => (b.width > a.width ? b : a)).id, 'living-main-window');
  const storage = info.rooms.filter((r) => r.kind === 'storage').map((r) => r.id);
  assert.equal(wins.filter((w) => storage.includes(w.room)).length, 0, '수납 공간 미닫이가 창으로 잡히면 안 된다');
  for (const w of wins) assert.equal(Math.hypot(w.nx, w.nz), 1);
});

test('실제 평면: 모든 내부 벽을 이름, 번호 고르기, id 중 하나로 허물 수 있다', () => {
  for (const [plan, path] of Object.entries(PLANS)) {
    const info = planInfo(path);
    const context = {
      rooms: info.rooms.map((r) => ({ id: r.id, name: r.name, kind: r.kind, center: r.bounds_m ? [(r.bounds_m[0] + r.bounds_m[2]) / 2, (r.bounds_m[1] + r.bounds_m[3]) / 2] : null, bounds: r.bounds_m })),
      segments: planSegments(interiorWallSegments(info)),
    };
    for (const seg of context.segments) {
      const r = interpret({ op: 'demolish_wall', rooms: seg.roomNames }, context);
      const ids = r.ok ? [r.action.id] : (r.ambiguous ?? []).map((a) => a.id);
      assert.ok(ids.includes(seg.id), `${plan} ${seg.id}: 후보에 없음`);
      if (!r.ok) {
        assert.ok(r.ambiguous.length <= 2, `${plan} ${seg.roomNames.join('/')}: 후보가 너무 많다 ${r.ambiguous.length}`);
        const titles = r.ambiguous.map((a) => a.title);
        assert.equal(new Set(titles).size, titles.length, `${plan} ${seg.roomNames.join('/')}: 후보 설명이 겹친다 ${titles.join(' | ')}`);
      }
    }
  }
});

test('실제 평면: 이미 트인 공간(거실과 주방) 사이는 벽이 없다고 답한다', () => {
  const info = planInfo(PLANS['168C 확장형']);
  const context = { rooms: info.rooms.map((r) => ({ id: r.id, name: r.name })), segments: planSegments(interiorWallSegments(info)) };
  const r = interpret({ op: 'demolish_wall', rooms: ['거실', '주방'] }, context);
  assert.equal(r.ok, false);
  assert.match(r.error, /이미 한 공간/);
});
