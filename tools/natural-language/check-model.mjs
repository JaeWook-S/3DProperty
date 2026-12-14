// Cortex AI 모델 확인: 실제 LLM 서버(vLLM)에 문장을 보내 명령으로 바뀌고 해석까지 되는지 본다.
// 브라우저 없이 168C 확장형 평면을 문맥으로 쓰고, 편집은 하지 않는다(가짜 api).
//
// 사용: node tools/natural-language/check-model.mjs [서버 주소]
//   서버 주소 기본값 http://127.0.0.1:8001/v1 (start.sh나 SSH 터널로 8001을 연 상태)
//   모델 이름을 바꿨으면 NL_MODEL=<--served-model-name 값> 을 앞에 붙인다.
//
// 문장을 더하려면 아래 cases에 [묶음, 문장, 통과 조건]을 추가한다.
// 통과 조건은 (commands, result, reply) => boolean.
//   commands: 모델이 낸 명령 배열, result: runCommands 결과, reply: 모델의 답 문장
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const { createLocalProvider } = await import(new URL('src/natural-language/providers/model-local.js', root));
const { runCommands } = await import(new URL('src/natural-language/command-runner.js', root));
const { planSegments, planWindows } = await import(new URL('src/natural-language/command-format.js', root));
const { interiorWallSegments } = await import(new URL('src/interior/wall-plan.js', root));
const { FINISHES } = await import(new URL('src/interior/finish-catalog.js', root));
// 앱 대화창과 같은 순서: 짧은 질문은 문장 규칙이 바로 답하고, 모델 결과는 문장 규칙이 사용자의 말에 맞춘다.
const { quickCommands, refineCommands } = await import(new URL('src/natural-language/rules.js', root));
const finishId = (name) => FINISHES.find((f) => f.name === String(name ?? '').replace(/\s*\([^)]*\)\s*$/, ''))?.id ?? '';

const op = (commands) => commands[0]?.op;
const cases = [
  ['허물기', '침실 1과 침실 2 사이 벽 허물어줘', (c, r) => op(c) === 'demolish_wall' && (r.applied || r.ambiguous?.length === 2)],
  ['허물기', '거실이랑 침실 3 사이 벽 철거해줘', (c, r) => op(c) === 'demolish_wall' && (r.applied || r.ambiguous?.length === 2)],
  ['허물기', '주방 팬트리 벽 중에 긴 거 허물어줘', (c, r) => op(c) === 'demolish_wall' && c[0].pick === 'long' && r.applied],
  ['미리보기', '거실 벽을 마이크로시멘트로 하면 어때?', (c, r) => op(c) === 'preview_finish' && r.preview?.finishId === 'pa-micro'],
  ['미리보기', '안방 바닥 헤링본으로 미리 보여줘', (c, r) => op(c) === 'preview_finish' && ['tl-herringbone-sage', 'fl-herringbone-oak'].includes(r.preview?.finishId)],
  ['마감', '거실 벽을 마이크로시멘트로 바꿔줘', (c, r) => op(c) === 'set_finish' && r.applied && /마이크로시멘트/.test(r.steps?.[0]?.label ?? '')],
  ['창가', '소파를 창가로 옮겨줘', (c, r) => op(c) === 'move_furniture' && c[0].anchor?.type === 'window' && r.applied],
  ['창가', '식탁 창문 쪽으로 붙여줘', (c, r) => op(c) === 'move_furniture' && c[0].anchor?.type === 'window' && r.applied],
  ['이동', '소파를 거실 중앙으로 옮겨줘', (c, r) => op(c) === 'move_furniture' && c[0].anchor?.type === 'room_center' && r.applied],
  ['이동', '소파를 식탁 옆으로 옮겨줘', (c, r) => op(c) === 'move_furniture' && c[0].anchor?.type === 'beside' && r.applied],
  ['회전', '소파 90도 돌려줘', (c, r) => op(c) === 'rotate_furniture' && r.applied],
  ['질문', '견적 얼마야?', (c) => op(c) === 'query_estimate'],
  ['질문', '소파 몇 개 있어?', (c) => op(c) === 'query_count'],
  ['되돌리기', '방금 거 되돌려', (c) => op(c) === 'undo'],
  ['대화', '안녕', (c, r, reply) => !c.length && Boolean(reply)],
  ['대화', '오늘 날씨 어때?', (c, r, reply) => !c.length && Boolean(reply)],
  // 2026-12-14: 실제 모델로 51문장을 보내 본 뒤 고친 경우(docs/natural-language-check.md).
  ['질문', '어떤 방들이 있어?', (c, r) => op(c) === 'query_rooms' && /공간은/.test(r.info?.[0] ?? '')],
  ['질문', '지금 가구 뭐 있어?', (c, r) => op(c) === 'query_furniture' && /소파/.test(r.info?.[0] ?? '')],
  ['질문', '거실 몇 평이야?', (c, r) => op(c) === 'query_area' && /평/.test(r.info?.[0] ?? '')],
  ['질문', '소파 가격 얼마야?', (c) => op(c) === 'query_price'],
  ['질문', '공사 기간 얼마나 걸려?', (c, r) => op(c) === 'query_duration' && /공사/.test(r.info?.[0] ?? '')],
  ['되돌리기', '다시 해줘', (c) => op(c) === 'redo'],
  ['되돌리기', '원래대로 돌려줘', (c) => op(c) === 'undo'],
  ['이동', '식탁을 주방으로 옮겨줘', (c, r) => op(c) === 'move_furniture' && c[0].anchor?.type === 'room_center' && r.applied],
  ['이동', '소파를 1미터 오른쪽으로 옮겨줘', (c, r) => c[0]?.anchor?.type === 'direction' && c[0].anchor.dist === 1 && r.applied],
  ['이동', '소파랑 식탁 자리 바꿔줘', (c, r) => op(c) === 'swap_furniture' && r.applied],
  ['회전', '소파 45도 돌려줘', (c, r) => op(c) === 'rotate_furniture' && c[0].deg === 45 && r.applied],
  ['회전', '소파 왼쪽으로 30도 돌려줘', (c, r) => op(c) === 'rotate_furniture' && c[0].deg === -30 && r.applied],
  ['추가', '거실에 의자 두 개 놔줘', (c, r) => op(c) === 'add_furniture' && c[0].count === 2 && r.applied],
  ['마감', '집 전체 바닥 타일로 바꿔줘', (c, r) => op(c) === 'set_finish' && /^tl-/.test(finishId(c[0].finish)) && r.applied && /집 전체/.test(r.steps?.[0]?.label ?? '')],
  ['마감', '거실 벽지 흰색으로 바꿔줘', (c, r) => op(c) === 'set_finish' && /^wp-/.test(finishId(c[0].finish)) && r.applied],
  ['마감', '화장실 바닥 바꿔줘', (c, r, reply) => !c.length && /마감/.test(reply)],
  ['여러 동작', '소파 창가로 옮기고 90도 돌려줘', (c, r) => c.length === 2 && r.applied],
  // "거실과 주방 사이 벽"은 이 평면에서 거실, 주방, 복도가 한 방이라 앱과 결과가 달라 check-app-chat.mjs에서 본다.
];

// 168C 확장형 평면과 소파, 식탁 2개를 문맥으로 쓴다.
const model = JSON.parse(readFileSync(new URL('assets/models/acro-river-park/168c/archisketch-metric-v1/expanded/model-info.json', root), 'utf8'));
const info = { rooms: model.rooms.map((r) => ({ ...r, name_ko: r.name })), openings: model.openings };
const rooms = info.rooms.map((r) => ({
  id: r.id, name: r.name, kind: r.kind, bounds: r.bounds_m,
  center: r.bounds_m ? [(r.bounds_m[0] + r.bounds_m[2]) / 2, (r.bounds_m[1] + r.bounds_m[3]) / 2] : null,
}));
const living = rooms.find((r) => r.kind === 'living');
const context = {
  furniture: [
    { id: 'sofa', kind: 'sofa', title: '소파', x: living.center[0], z: living.center[1], angle: 0, room: living.id },
    { id: 'table', kind: 'dining', title: '식탁', x: living.center[0] - 2, z: living.center[1], angle: 0, room: living.id },
  ],
  faces: rooms.flatMap((r) => [
    { key: `${r.id}-wall`, kind: 'wall', roomId: r.id, label: `${r.name} 벽` },
    { key: `${r.id}-floor`, kind: 'floor', roomId: r.id, label: `${r.name} 바닥` },
  ]),
  rooms,
  kinds: [
    { kind: 'sofa', title: '소파', width: 2.8, depth: 1.2 },
    { kind: 'dining', title: '식탁', width: 1.6, depth: 0.9 },
    { kind: 'chair', title: '의자', width: 0.5, depth: 0.5 },
  ],
  finishes: FINISHES.map((f) => ({ id: f.id, label: f.name, surfaces: f.surfaces })),
  segments: planSegments(interiorWallSegments(info)),
  windows: planWindows(info),
};
// 편집은 하지 않는 가짜 api. 해석과 실행 흐름만 본다.
const api = new Proxy(
  { estimate: () => ({ totals: { grand: 7120000, total: 5500000, furniture: 1620000 }, days: 6 }) },
  { get: (target, key) => target[key] ?? (() => {}) },
);

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:8001/v1';
const provider = createLocalProvider({ baseUrl, model: process.env.NL_MODEL || undefined, timeoutMs: 60000 });
console.log(`서버 ${baseUrl}, 문장 ${cases.length}개`);

let pass = 0;
const times = [];
for (const [group, text, check] of cases) {
  const started = Date.now();
  let commands = [], reply = '', raw = '', result = {};
  try {
    const quick = quickCommands(text, context);
    ({ commands, reply, raw } = quick ? { commands: quick, reply: '', raw: '(문장 규칙)' } : await provider.propose(text, context));
    const refined = refineCommands(commands, text, context);
    commands = refined.commands;
    if (refined.reply) reply = refined.reply;
    result = commands.length ? await runCommands(commands, { api, context }) : {};
  } catch (error) {
    // 서버 오류나 시간 초과는 그 문장만 실패로 적고 다음 문장으로 넘어간다.
    console.log(`FAIL [${group}] ${text}  (${Date.now() - started}ms)\n     오류: ${error.message}${error.cause ? ` (${error.cause.message ?? error.cause})` : ''}`);
    continue;
  }
  const ms = Date.now() - started;
  times.push(ms);
  const ok = Boolean(check(commands, result, reply));
  pass += ok;
  const extra = [
    reply ? `답="${reply}"` : '',
    result.reason ? `이유="${result.reason}"` : '',
    result.preview ? `미리보기="${result.preview.label}" (${result.preview.finishId})` : '',
    result.steps?.length ? `적용=${result.steps.map((s) => s.label).join(', ')}` : '',
    result.info?.length ? `답="${result.info.join(' ')}"` : '',
  ].filter(Boolean).join(' ');
  console.log(`${ok ? 'PASS' : 'FAIL'} [${group}] ${text}  (${ms}ms)\n     명령 ${JSON.stringify(commands)} ${extra}`);
  if (!ok && raw) console.log(`     모델 원문: ${raw}`);
}
times.sort((a, b) => a - b);
const median = times.length ? times[Math.floor(times.length / 2)] : 0;
console.log(`\n${pass}/${cases.length} 통과, 응답 중앙값 ${(median / 1000).toFixed(1)}초`);
process.exitCode = pass === cases.length ? 0 : 1;
