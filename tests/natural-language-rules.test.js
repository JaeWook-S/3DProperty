// Cortex AI: 실제 LLM으로 51문장을 확인하며 나온 문제(2026-12-14)를 막는 테스트.
// 앱처럼 한 방(거실·주방·복도)을 구역으로 나눈 평면과 실제 마감 카탈로그를 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpret, plainTitle } from '../src/natural-language/command-format.js';
import { runCommands } from '../src/natural-language/command-runner.js';
import { quickCommands, refineCommands } from '../src/natural-language/rules.js';
import { errorText } from '../src/natural-language/chat-panel.js';
import { createMockProvider } from '../src/natural-language/providers/model-mock.js';
import { buildMessages } from '../src/natural-language/providers/model-local.js';
import { FINISHES } from '../src/interior/finish-catalog.js';

const box = (x0, z0, x1, z1) => ({ bounds: [x0, z0, x1, z1], polygon: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], center: [(x0 + x1) / 2, (z0 + z1) / 2] });
function zoneScene() {
  const furniture = [
    { id: 'sofa', kind: 'sofa', title: '소파 279 × 117cm', x: 2, z: 2, angle: 0, room: 'lkh', price: 1100000 },
    { id: 'table', kind: 'table', title: '거실 테이블 110 × 58cm', x: 1, z: 3, angle: 0, room: 'lkh', price: 300000 },
    { id: 'chair-1', kind: 'chair', title: '가죽 식탁의자', x: 5, z: 1, angle: 0, room: 'lkh', price: null },
    { id: 'chair-2', kind: 'chair', title: '가죽 식탁의자', x: 5.5, z: 1, angle: 0, room: 'lkh', price: null },
  ];
  const lkh = { source: 'lkh', sourceName: '거실, 주방, 복도' };
  const rooms = [
    { id: 'living', name: '거실', ...lkh, ...box(0, 0, 4, 4) },
    { id: 'kitchen', name: '주방', ...lkh, ...box(4, 0, 6, 2) },
    { id: 'hall', name: '복도', ...lkh, ...box(4, 2, 6, 4) },
    { id: 'primary', name: '안방', ...box(6, 0, 10, 4) },
    { id: 'bath-1', name: '화장실 1', ...box(10, 0, 12, 2) },
  ];
  const faces = ['lkh', 'primary', 'bath-1'].flatMap((id) => [
    { key: `${id}-wall`, kind: 'wall', roomId: id, label: '벽' },
    { key: `${id}-floor`, kind: 'floor', roomId: id, label: '바닥' },
  ]);
  const calls = [];
  const api = {
    furniture: () => furniture.map((f) => ({ ...f })),
    moveFurniture: (id, x, z) => { calls.push(['move', id, x, z]); const f = furniture.find((i) => i.id === id); f.x = x; f.z = z; },
    rotateFurniture: (id, deg) => { calls.push(['rotate', id, deg]); },
    addFurniture: (kind, room) => { calls.push(['add', kind, room]); },
    removeFurniture: (id) => { calls.push(['remove', id]); },
    applyFinish: (keys, finishId) => { calls.push(['finish', keys, finishId]); },
    estimate: () => ({ totals: { grand: 18260000, total: 17160000, furniture: 1100000 }, days: 12.4 }),
    undo: () => { calls.push(['undo']); }, redo: () => { calls.push(['redo']); },
  };
  const context = {
    furniture: api.furniture(), faces, rooms,
    kinds: [{ kind: 'sofa', title: '소파' }, { kind: 'chair', title: '가죽 식탁의자' }, { kind: 'rug', title: '화이트 오크 - 사각 러그' }, { kind: 'vanity', title: '공용 - 화이트 거울 화장대' }],
    finishes: FINISHES.map((f) => ({ id: f.id, label: f.name, surfaces: f.surfaces })),
  };
  return { api, context, calls, furniture };
}
const finishIdOf = (context, label) => context.finishes.find((f) => f.label === label)?.id;

// ---------------------------------------------------------------- 1. 구역으로 나뉜 방의 id
test('가구 목록의 실제 방 id(거실·주방·복도)로 말해도 그 방의 가장 넓은 구역을 찾는다', () => {
  const { context } = zoneScene();
  const r = interpret({ op: 'add_furniture', kind: '화이트 오크 - 사각 러그', room: 'lkh' }, context);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.action.room, 'living');
  assert.equal(r.label, '거실에 사각 러그 추가');
});

test('못 찾은 공간은 내부 id를 보여 주지 않고 방 이름 예를 든다', () => {
  const { context } = zoneScene();
  const r = interpret({ op: 'add_furniture', kind: '소파', room: 'living-kitchen-hall' }, context);
  assert.equal(r.ok, false);
  assert.doesNotMatch(r.error, /living-kitchen-hall/);
  assert.match(r.error, /공간을 찾지 못했어요.*거실/);
});

// ---------------------------------------------------------------- 2. 마감 범위
test('마감: 못 찾은 공간이면 집 전체로 바꾸지 않고 묻는다', async () => {
  const { api, context, calls } = zoneScene();
  const r = await runCommands([{ op: 'set_finish', scope: 'wall', room: '서재', finish: '실크 쿨 그레이' }], { api, context });
  assert.equal(r.applied, false);
  assert.match(r.reason, /"서재" 공간을 찾지 못했어요/);
  assert.equal(calls.length, 0);
});

test('마감: 실제 방 id는 그 방 면만, "전체"는 집 전체, 방을 안 말하면 지금 보는 곳', () => {
  const { context } = zoneScene();
  const wall = (room, extra = {}) => interpret({ op: 'set_finish', scope: 'wall', room, finish: '실크 쿨 그레이' }, { ...context, ...extra });
  assert.deepEqual(wall('lkh').action.keys, ['lkh-wall']);
  assert.equal(wall('lkh').label, '거실, 주방, 복도 벽 실크 쿨 그레이');
  assert.deepEqual(wall('전체').action.keys, ['lkh-wall', 'primary-wall', 'bath-1-wall']);
  assert.equal(wall('전체').label, '집 전체 벽 실크 쿨 그레이');
  assert.deepEqual(wall(undefined).action.keys, ['lkh-wall', 'primary-wall', 'bath-1-wall']);
  assert.deepEqual(wall(undefined, { currentPlace: 'primary' }).action.keys, ['primary-wall']);
  assert.equal(wall(undefined, { currentPlace: 'primary' }).label, '안방 벽 실크 쿨 그레이');
});

// ---------------------------------------------------------------- 3. 지어낸 좌표
test('이동: 집 밖 좌표는 옮기지 않는다', () => {
  const { context } = zoneScene();
  const out = interpret({ op: 'move_furniture', target: '소파', to: { x: 15, z: 5 } }, context);
  assert.equal(out.ok, false);
  assert.match(out.error, /벽 속이거나 집 밖/);
  assert.equal(interpret({ op: 'move_furniture', target: '소파', to: { x: 3, z: 3 } }, context).ok, true);
});

test('이동: 맞은편은 방 가운데를 지나 반대쪽, 자리 바꾸기는 두 가구 위치를 맞바꾼다', async () => {
  const { api, context, calls } = zoneScene();
  const opp = interpret({ op: 'move_furniture', target: '거실 테이블', anchor: { type: 'opposite', ref: '소파' } }, context);
  assert.equal(opp.ok, true, opp.error);
  assert.deepEqual([opp.action.x, opp.action.z], [2, 2]);   // 소파가 거실 가운데라 그 자리
  const swap = await runCommands([{ op: 'swap_furniture', target: '소파', with: '거실 테이블' }], { api, context });
  assert.equal(swap.applied, true, swap.reason);
  assert.deepEqual(calls, [['move', 'sofa', 1, 3], ['move', 'table', 2, 2]]);
  assert.equal(swap.steps[0].label, '소파와 거실 테이블 자리 바꾸기');
});

// ---------------------------------------------------------------- 4. 조회는 코드가 답한다
test('조회: 방 목록, 가구 목록, 넓이, 가구 가격, 공사 기간', async () => {
  const { api, context } = zoneScene();
  const ask = async (cmd) => (await runCommands([cmd], { api, context })).info?.[0];
  assert.equal(await ask({ op: 'query_rooms' }), '이 집의 공간은 5곳이에요: 거실, 주방, 복도, 안방, 화장실 1.');
  assert.equal(await ask({ op: 'query_furniture' }), '지금 놓인 가구는 4개예요. 거실: 소파, 거실 테이블 / 주방: 가죽 식탁의자 2개');
  assert.equal(await ask({ op: 'query_furniture', room: '안방' }), '안방에는 놓인 가구가 없어요.');
  assert.equal(await ask({ op: 'query_area', room: '안방' }), '안방은 약 16.0㎡(약 4.8평)이에요.');
  assert.equal(await ask({ op: 'query_area', room: '화장실 1' }), '화장실 1은 약 4.0㎡(약 1.2평)이에요.');
  assert.equal(await ask({ op: 'query_price', target: '소파' }), '소파는 약 110만원이에요.');
  assert.equal(await ask({ op: 'query_price', target: '식탁의자' }), '가죽 식탁의자는 가격 정보가 없어요.');
  assert.equal(await ask({ op: 'query_duration' }), '예상 공사 기간은 약 13일이에요.');
  api.estimate = () => ({ totals: { grand: 1100000, total: 0, furniture: 1100000 }, days: 0 });
  assert.equal(await ask({ op: 'query_duration' }), '지금은 공사할 항목이 없어요. 가구만 바꾸면 공사 기간은 없어요.');
});

test('규칙: 짧은 질문과 되돌리기·다시 하기는 모델을 부르지 않고 바로 명령으로 바꾼다', () => {
  const { context } = zoneScene();
  const q = (t) => quickCommands(t, context);
  assert.deepEqual(q('실행 취소'), [{ op: 'undo' }]);
  assert.deepEqual(q('원래대로 돌려줘'), [{ op: 'undo' }]);
  assert.deepEqual(q('방금 거 되돌려'), [{ op: 'undo' }]);
  assert.deepEqual(q('다시 해줘'), [{ op: 'redo' }]);
  assert.deepEqual(q('다시 실행해 줘'), [{ op: 'redo' }]);
  assert.deepEqual(q('어떤 방들이 있어?'), [{ op: 'query_rooms' }]);
  assert.deepEqual(q('지금 가구 뭐 있어?'), [{ op: 'query_furniture' }]);
  assert.deepEqual(q('거실에 뭐 있어?'), [{ op: 'query_furniture', room: '거실' }]);
  assert.deepEqual(q('거실 몇 평이야?'), [{ op: 'query_area', room: '거실' }]);
  assert.deepEqual(q('소파 가격 얼마야?'), [{ op: 'query_price', target: '소파' }]);
  assert.deepEqual(q('공사 기간 얼마나 걸려?'), [{ op: 'query_duration' }]);
  assert.deepEqual(q('견적 얼마야?'), [{ op: 'query_estimate' }]);
  assert.deepEqual(q('소파 몇 개 있어?'), [{ op: 'query_count', kind: '소파' }]);
  for (const t of ['소파를 다시 창가로 옮겨줘', '소파 90도 돌려줘', '거실 벽을 마이크로시멘트로 바꿔줘', '침실 1과 침실 2 사이 벽 허물어줘', '거실에 소파 하나 놔줘', '안녕']) assert.equal(q(t), null, t);
});

// ---------------------------------------------------------------- 5. 모델 결과를 문장에 맞게 고친다
const refine = (cmds, text, context) => refineCommands(cmds, text, context);

test('규칙: 타일·벽지·원목처럼 재질을 말하면 그 재질 안에서 고른다', () => {
  const { context } = zoneScene();
  const floor = refine([{ op: 'set_finish', scope: 'floor', room: 'lkh', finish: '강마루 화이트 오크' }], '집 전체 바닥 타일로 바꿔줘', context).commands[0];
  assert.match(finishIdOf(context, floor.finish), /^tl-/);
  assert.equal(floor.room, '전체');
  const wall = refine([{ op: 'set_finish', scope: 'wall', room: 'kitchen', finish: '마이크로시멘트 라이트 그레이' }], '주방 벽에 타일 붙여줘', context).commands[0];
  assert.match(finishIdOf(context, wall.finish), /^tl-/);
  assert.equal(refine([{ op: 'set_finish', scope: 'wall', room: '거실', finish: '페인트 퓨어 화이트 (wall)' }], '거실 벽지 흰색으로 바꿔줘', context).commands[0].finish, '실크 스노우 화이트');
  assert.equal(refine([{ op: 'set_finish', scope: 'floor', room: 'primary', finish: '원목마루 월넛' }], '안방 바닥 원목으로 해줘', context).commands[0].finish, '원목마루 월넛');
  assert.match(refine([{ op: 'set_finish', scope: 'floor', room: '거실', finish: '실크 쿨 그레이' }], '거실 바닥 벽지로 바꿔줘', context).reply, /벽지는 바닥에 쓸 수 없어요/);
});

test('규칙: 한 문장에 벽과 바닥을 따로 말하면 재질도 따로 읽는다', () => {
  const { context } = zoneScene();
  const out = refine([
    { op: 'set_finish', scope: 'wall', room: 'living', finish: '마이크로시멘트 라이트 그레이' },
    { op: 'set_finish', scope: 'floor', room: 'living', finish: '헤링본 세이지' },
  ], '거실 벽 마이크로시멘트로 바꾸고 바닥은 헤링본으로', context).commands;
  assert.deepEqual(out.map((c) => [c.scope, c.finish, c.room]), [['wall', '마이크로시멘트 라이트 그레이', 'living'], ['floor', '헤링본 세이지', 'living']]);
});

test('규칙: 놓을 방을 모델이 빠뜨리면 문장의 방을 채운다', () => {
  const { context } = zoneScene();
  assert.equal(refine([{ op: 'add_furniture', kind: '가죽 식탁의자' }], '거실에 의자 두 개 놔줘', context).commands[0].room, '거실');
  assert.equal(refine([{ op: 'add_furniture', kind: '가죽 식탁의자' }], '의자 하나 놔줘', context).commands[0].room, undefined);
});

test('규칙: 마감을 말하지 않은 요청은 적용하지 않고 예를 들어 묻는다', () => {
  const { context } = zoneScene();
  const vague = refine([{ op: 'set_finish', scope: 'floor', room: '화장실 1', finish: '마이크로시멘트 라이트 그레이' }], '화장실 바닥 바꿔줘', context);
  assert.deepEqual(vague.commands, []);
  assert.match(vague.reply, /어떤 마감으로 바꿀까요\? 바닥에는 예를 들어/);
  const bright = refine([{ op: 'set_finish', scope: 'wall', room: '거실', finish: '마이크로시멘트 라이트 그레이' }], '거실 벽 좀 밝게 해줘', context);
  assert.deepEqual(bright.commands, []);
  assert.match(bright.reply, /화이트/);
  assert.equal(refine([{ op: 'set_finish', scope: 'wall', room: '거실', finish: '마이크로시멘트 라이트 그레이' }], '거실 벽을 마이크로시멘트로 바꿔줘', context).commands.length, 1);
});

test('규칙: 문장에 없는 방은 빼고, 문장에 있는 방으로 바꾼다', () => {
  const { context } = zoneScene();
  assert.equal(refine([{ op: 'set_finish', scope: 'wall', room: 'lkh', finish: '실크 쿨 그레이' }], '벽 색 쿨 그레이로', context).commands[0].room, undefined);
  assert.equal(refine([{ op: 'set_finish', scope: 'wall', room: 'lkh', finish: '실크 쿨 그레이' }], '안방 벽 쿨 그레이로', context).commands[0].room, '안방');
  assert.equal(refine([{ op: 'set_finish', scope: 'wall', room: 'kitchen', finish: '실크 쿨 그레이' }], '주방 벽 쿨 그레이로', context).commands[0].room, 'kitchen');
});

test('규칙: 복층의 "위층 안방"은 "안방"이라고만 말해도 그 방이다(집 전체로 넓히지 않는다)', () => {
  const context = { rooms: [{ id: 'up-master', name: '위층 안방' }, { id: 'down-living', name: '아래층 거실, 주방, 복도' }, { id: 'up-bath', name: '위층 욕실 2' }], furniture: [], finishes: FINISHES.map((f) => ({ id: f.id, label: f.name, surfaces: f.surfaces })) };
  const cmd = { op: 'set_finish', scope: 'floor', room: '위층 안방', finish: '헤링본 마루 라이트 오크' };
  assert.equal(refine([cmd], '안방 바닥을 헤링본으로 바꿔줘', context).commands[0].room, '위층 안방');
  assert.equal(refine([{ ...cmd, room: undefined }], '안방 바닥을 헤링본으로 바꿔줘', context).commands[0].room, '위층 안방');
  assert.equal(refine([{ ...cmd, room: '위층 욕실 2' }], '거실 바닥을 헤링본으로 바꿔줘', context).commands[0].room, '아래층 거실, 주방, 복도');
});

test('가짜 모델이 아닌 실제 모델이 JSON 대신 문장으로 답하면 그 문장을 답으로 쓴다', async () => {
  const { createLocalProvider } = await import('../src/natural-language/providers/model-local.js');
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '안녕하세요! 무엇을 바꿔드릴까요?' } }] }) });
  try {
    const r = await createLocalProvider({ baseUrl: 'http://x/v1' }).propose('안녕', { furniture: [], rooms: [] });
    assert.deepEqual(r.commands, []);
    assert.equal(r.reply, '안녕하세요! 무엇을 바꿔드릴까요?');
  } finally { globalThis.fetch = original; }
});

test('규칙: 각도, 반대로, 반시계를 문장에서 읽는다', () => {
  const { context } = zoneScene();
  const deg = (t, d = 90) => refine([{ op: 'rotate_furniture', target: '소파', deg: d }], t, context).commands[0].deg;
  assert.equal(deg('소파 45도 돌려줘'), 45);
  assert.equal(deg('소파 왼쪽으로 30도 돌려줘'), -30);
  assert.equal(deg('소파 반시계 방향으로 90도'), -90);
  assert.equal(deg('소파 반대로 돌려줘'), 180);
  assert.equal(deg('소파 돌려줘'), 90);
});

test('규칙: 개수, 전부 빼기, 자리 바꾸기, 맞은편에 놓기', () => {
  const { context } = zoneScene();
  assert.equal(refine([{ op: 'add_furniture', kind: '가죽 식탁의자', room: '거실' }], '거실에 의자 두 개 놔줘', context).commands[0].count, 2);
  assert.equal(refine([{ op: 'add_furniture', kind: '가죽 식탁의자' }], '의자 3개 추가해줘', context).commands[0].count, 3);
  assert.equal(refine([{ op: 'remove_furniture', target: '가죽 식탁의자' }], '의자 다 빼줘', context).commands[0].all, true);
  const moves = [{ op: 'move_furniture', target: '소파', to: { x: 15, z: 5 } }, { op: 'move_furniture', target: '거실 테이블', to: { x: 2, z: 2 } }];
  assert.deepEqual(refine(moves, '소파랑 테이블 자리 바꿔줘', context).commands, [{ op: 'swap_furniture', target: '소파', with: '테이블' }]);
  assert.deepEqual(refine([{ op: 'add_furniture', kind: '소파', room: 'lkh' }], '소파를 테이블 맞은편에 놔줘', context).commands,
    [{ op: 'move_furniture', target: '소파', anchor: { type: 'opposite', ref: '테이블' } }]);
});

test('규칙: 지어낸 좌표는 문장대로 방 가운데·방향 이동으로 바꾸고, 근거가 없으면 묻는다', () => {
  const { context } = zoneScene();
  assert.deepEqual(refine([{ op: 'move_furniture', target: '거실 테이블', to: { x: 15, z: 5 } }], '식탁을 주방으로 옮겨줘', context).commands,
    [{ op: 'move_furniture', target: '거실 테이블', anchor: { type: 'room_center', room: '주방' } }]);
  assert.deepEqual(refine([{ op: 'move_furniture', target: '소파', to: { x: 3.1, z: 2 } }], '소파를 1미터 오른쪽으로 옮겨줘', context).commands,
    [{ op: 'move_furniture', target: '소파', anchor: { type: 'direction', dir: 'right', dist: 1 } }]);
  assert.equal(refine([{ op: 'move_furniture', target: '소파', to: { x: 2, z: 2 } }], '소파 50cm 앞으로', context).commands[0].anchor.dist, 0.5);
  assert.match(refine([{ op: 'move_furniture', target: '소파', to: { x: 9, z: 9 } }], '소파 옮겨줘', context).reply, /어디로 옮길까요/);
});

// ---------------------------------------------------------------- 6. 적용
test('적용: 임의 각도 회전은 한 번에, 개수만큼 추가, 같은 가구 전부 빼기', async () => {
  const { api, context, calls } = zoneScene();
  const rot = await runCommands([{ op: 'rotate_furniture', target: '소파', deg: 45 }], { api, context });
  assert.equal(rot.steps[0].label, '소파 시계 방향 45° 회전');
  assert.deepEqual(calls, [['rotate', 'sofa', 45]]);
  assert.equal(interpret({ op: 'rotate_furniture', target: '소파', deg: -30 }, context).label, '소파 반시계 방향 30° 회전');
  assert.equal(interpret({ op: 'rotate_furniture', target: '소파', deg: 0 }, context).ok, false);
  calls.length = 0;
  const add = await runCommands([{ op: 'add_furniture', kind: '가죽 식탁의자', room: '거실', count: 2 }], { api, context });
  assert.equal(add.steps[0].label, '거실에 가죽 식탁의자 2개 추가');
  assert.deepEqual(calls, [['add', 'chair', 'living'], ['add', 'chair', 'living']]);
  calls.length = 0;
  const rm = await runCommands([{ op: 'remove_furniture', target: '의자', all: true }], { api, context });
  assert.equal(rm.steps[0].label, '가죽 식탁의자 2개 빼기');
  assert.deepEqual(calls, [['remove', 'chair-1'], ['remove', 'chair-2']]);
});

test('답에 쓰는 가구 이름에서 세트 이름 접두사를 뗀다', () => {
  assert.equal(plainTitle('공용 - 화이트 거울 화장대'), '화이트 거울 화장대');
  assert.equal(plainTitle('화이트 오크 - 사각 러그'), '사각 러그');
  assert.equal(plainTitle('소파 279 × 117cm'), '소파');
});

// ---------------------------------------------------------------- 7. 오류 문구, 지시문, 가짜 모델
test('오류: 시간 초과와 연결 실패를 한국어로 알린다', () => {
  const abort = new Error('signal is aborted without reason'); abort.name = 'AbortError';
  assert.match(errorText(abort), /답이 늦어져 멈췄어요/);
  assert.match(errorText(new TypeError('Failed to fetch')), /AI 서버에 연결하지 못했어요/);
  assert.doesNotMatch(errorText(abort), /signal/);
});

test('지시문: 가구의 방은 내부 id 대신 방 목록의 이름으로 보여 주고, 새 동작을 알려 준다', () => {
  const { context } = zoneScene();
  const [system, user] = buildMessages('소파 옮겨줘', context);
  assert.match(user.content, /"room":"거실"/);
  assert.doesNotMatch(user.content, /"room":"lkh"/);
  for (const op of ['swap_furniture', 'query_rooms', 'query_furniture', 'query_area', 'query_price', 'query_duration']) assert.match(system.content, new RegExp(op));
});

test('가짜 모델: 목록에 없는 가구는 다른 가구로 대신 놓지 않고, 있는 가구는 목록에서 고른다', async () => {
  const { context } = zoneScene();
  const mock = createMockProvider();
  const vanity = await mock.propose('안방에 화장대 놔줘', context);
  assert.equal(vanity.commands[0].kind, '공용 - 화이트 거울 화장대');
  const shelf = await mock.propose('책장 하나 넣어줘', context);
  assert.deepEqual(shelf.commands, []);
  assert.match(shelf.reply, /책장/);
  const move = await mock.propose('식탁을 주방으로 옮겨줘', context);
  assert.deepEqual(move.commands[0].anchor, { type: 'room_center', room: '주방' });
});
