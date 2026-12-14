// 명령 실행기.
// 해석된 명령을 실제 편집 기능(interior.api)으로 적용한다.
// 규칙: 여러 명령은 전부 먼저 검사하고, 다 통과할 때만 순서대로 적용한다.
// 적용 중 하나라도 실패하면 지금까지 한 것을 되돌린다(부분 적용 방지).
import { interpret, INFO_OPS, PREVIEW_OPS, normalizeCommand } from './command-format.js';

// 견적 금액을 사람이 읽을 문장으로. api.estimate()의 totals를 그대로 쓴다.
const manwon = (n) => `${Math.round((n || 0) / 10000).toLocaleString('ko-KR')}만`;
function describeEstimate(api) {
  let e;
  try { e = api.estimate?.(); } catch (error) { return `견적을 계산하지 못했어요: ${error.message}`; }
  const t = e?.totals;
  if (!t || !t.grand) return '지금은 바꾼 게 없어 추가 견적이 0원이에요.';
  const parts = [`공사 ${manwon(t.total)}원`, t.furniture ? `가구 ${manwon(t.furniture)}원` : null].filter(Boolean).join(', ');
  const days = e.days ? ` 예상 공사 기간 약 ${Math.ceil(e.days)}일.` : '';
  return `견적은 약 ${manwon(t.grand)}원이에요 (${parts}).${days}`;
}

// 공사 기간 답(견적의 예상 공사 일수).
function describeDuration(api) {
  let e;
  try { e = api.estimate?.(); } catch (error) { return `공사 기간을 계산하지 못했어요: ${error.message}`; }
  return e?.days ? `예상 공사 기간은 약 ${Math.ceil(e.days)}일이에요.` : '지금은 공사할 항목이 없어요. 가구만 바꾸면 공사 기간은 없어요.';
}

// 동작 하나가 편집 기록을 몇 개 남기는지(실패 시 그만큼 되돌린다).
function records(action) {
  if (action.op === 'move_furniture') return action.turn ? 2 : 1;
  if (action.op === 'swap_furniture') return 2;
  if (action.op === 'add_furniture') return action.count ?? 1;
  if (action.op === 'remove_furniture') return action.ids?.length ?? 1;
  return 1;
}

async function apply(action, api) {
  switch (action.op) {
    case 'move_furniture':
      // 창가 배치에서 긴 쪽을 창과 나란히 하려면 먼저 90도 돌린다.
      if (!action.turn) return api.moveFurniture(action.id, action.x, action.z);
      api.rotateFurniture(action.id);
      try { return api.moveFurniture(action.id, action.x, action.z); } catch (error) { try { api.undo(); } catch { /* 무시 */ } throw error; }
    // 임의 각도(시계 방향 양수)를 한 번에 돌린다. 편집 기록도 하나.
    case 'rotate_furniture': return api.rotateFurniture(action.id, action.deg);
    case 'swap_furniture':
      api.moveFurniture(action.a.id, action.b.x, action.b.z);
      try { return api.moveFurniture(action.b.id, action.a.x, action.a.z); } catch (error) { try { api.undo(); } catch { /* 무시 */ } throw error; }
    case 'add_furniture': {
      const count = action.count ?? 1;
      for (let i = 0; i < count; i++) {
        try { await api.addFurniture(action.kind, action.room ?? null); } catch (error) { for (let k = 0; k < i; k++) { try { api.undo(); } catch { /* 무시 */ } } throw error; }
      }
      return;
    }
    case 'remove_furniture':
      if (!action.ids) return api.removeFurniture(action.id);
      for (const [i, id] of action.ids.entries()) {
        try { api.removeFurniture(id); } catch (error) { for (let k = 0; k < i; k++) { try { api.undo(); } catch { /* 무시 */ } } throw error; }
      }
      return;
    case 'set_finish': return api.applyFinish(action.keys, action.finishId);
    case 'demolish_wall': return api.demolish(action.id);
    case 'undo': return api.undo();
    case 'redo': return api.redo();
    default: throw new Error(`적용할 수 없는 동작: ${action.op}`);
  }
}

// commands: 명령(JSON) 하나 또는 배열. context: 현재 집 상태. api: interior.api.
// 반환:
//   성공    {applied:true, steps:[{op,label}]}
//   조회    {applied:true, info:[문장], steps:[]}
//   미리보기 {applied:true, preview:{keys, finishId, label}, steps:[]}   (기록 없음, 적용은 confirmPreview)
//   실패    {applied:false, reason, ambiguous?, command?, index?}   index는 commands 안에서 막힌 명령의 위치
export async function runCommands(commands, { api, context }) {
  const list = Array.isArray(commands) ? commands : [commands];
  if (!list.length) return { applied: false, reason: '실행할 명령이 없어요.' };

  // 0) 조회 명령(견적·개수)은 편집하지 않고 답만 돌려준다.
  const norm = list.map((c) => normalizeCommand(c));
  if (norm.some((c) => c && INFO_OPS.has(c.op))) {
    if (!norm.every((c) => c && INFO_OPS.has(c.op))) return { applied: false, reason: '조회와 편집은 따로 말씀해 주세요.' };
    const info = [];
    for (const cmd of norm) {
      const r = interpret(cmd, context);
      if (!r.ok) return { applied: false, reason: r.error };
      info.push(r.action.op === 'query_estimate' ? describeEstimate(api) : r.action.op === 'query_duration' ? describeDuration(api) : r.action.text);
    }
    return { applied: true, info, steps: [] };
  }

  // 0-1) 미리보기는 기록 없이 화면에만 보여 준다. 편집과 섞이면 순서가 꼬이므로 하나만 받는다.
  if (norm.some((c) => c && PREVIEW_OPS.has(c.op))) {
    if (norm.length !== 1) return { applied: false, reason: '미리보기는 한 번에 하나만 보여드릴 수 있어요.' };
    const r = interpret(norm[0], context);
    if (!r.ok) return { applied: false, reason: r.error, ambiguous: r.ambiguous ?? null, command: list[0], index: 0 };
    try { api.preview(r.action.keys, r.action.finishId); } catch (error) { return { applied: false, reason: `미리보기를 띄우지 못했어요: ${error.message}` }; }
    return { applied: true, preview: { keys: r.action.keys, finishId: r.action.finishId, label: r.label.replace(/ 미리보기$/, '') }, steps: [] };
  }

  // 1) 전부 먼저 검사한다. 하나라도 안 되면 아무것도 적용하지 않는다.
  const actions = [];
  for (const [index, cmd] of list.entries()) {
    const r = interpret(cmd, context);
    if (!r.ok) return { applied: false, reason: r.error, ambiguous: r.ambiguous ?? null, command: cmd, index };
    actions.push(r);
  }

  // 2) 다 통과했으면 순서대로 적용한다. 중간에 실패하면 되돌린다.
  const done = [];
  try {
    for (const a of actions) { await apply(a.action, api); done.push(a); }
  } catch (error) {
    const count = done.reduce((n, d) => n + records(d.action), 0);
    for (let i = 0; i < count; i++) { try { api.undo(); } catch { /* 되돌리기 실패는 무시 */ } }
    return { applied: false, reason: `적용 중 문제가 생겨 되돌렸어요: ${error.message}`, steps: done.map((d) => ({ op: d.action.op, label: d.label })) };
  }
  // 마지막으로 다룬 가구 id(대명사·대상 생략 해석용). 다음 턴의 context.lastTarget로 넘긴다.
  const last = [...actions].reverse().find((a) => ['move_furniture', 'rotate_furniture', 'remove_furniture', 'swap_furniture'].includes(a.action.op))?.action;
  const targetId = last?.id ?? last?.a?.id ?? null;
  return { applied: true, steps: actions.map((a) => ({ op: a.action.op, label: a.label })), targetId };
}

// 미리보기 확정: 임시 표시를 지우고 실제로 적용한다(되돌리기 기록이 남는다).
export function confirmPreview(preview, api) {
  try { api.clearPreview?.(); } catch { /* 이미 지워졌으면 무시 */ }
  api.applyFinish(preview.keys, preview.finishId);
  return { applied: true, steps: [{ op: 'set_finish', label: preview.label }] };
}

// 미리보기 취소: 임시 표시만 지운다. 편집 기록은 건드리지 않는다.
export function cancelPreview(api) {
  try { api.clearPreview?.(); } catch { /* 무시 */ }
}
