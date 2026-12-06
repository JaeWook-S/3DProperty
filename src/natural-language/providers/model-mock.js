// 연습용 가짜 모델.
// 실제 LLM 없이 고정 규칙으로 한국어 지시를 명령(JSON)으로 바꾼다.
// 파이프라인(검사 -> 적용 -> 되돌리기)을 GPU/AI 없이 테스트하는 용도.
// 진짜 모델은 providers/model-local.js가 담당한다.

const WORDS = ['소파', '침대', '책상', '의자', '식탁', '옷장', '수납장', '티비', 'tv', '러그', '조명'];

function firstTarget(text, context) {
  const hit = WORDS.find((w) => text.includes(w));
  if (hit) return hit;
  // 대명사면 대상을 비워 코드가 직전 대상(lastTarget)으로 해석하게 한다(B2).
  if (/그거|그걸|그것|이거|이걸|저거|방금|아까/.test(text)) return null;
  return (context.furniture ?? [])[0]?.title ?? null;
}

const HELP = '가구를 옮기거나 돌리고, 추가하거나 제거하고, 벽/바닥 마감을 바꾸거나 미리 보고, 내부 벽을 허물거나 되돌릴 수 있어요. 예: "소파를 창가로", "침실 1과 침실 2 사이 벽 허물어줘".';

// 문장에 나온 방 이름을 나온 순서대로 고른다. 합쳐진 방("거실 · 주방 · 복도")은 부분 이름으로도 찾는다.
function roomsIn(text, context) {
  const hits = [];
  for (const r of context.rooms ?? []) {
    const names = [r.name, ...String(r.name ?? '').split(/[,\u00b7]/u).map((x) => x.trim())].filter(Boolean);
    const found = names.map((n) => ({ n, at: text.indexOf(n) })).filter((h) => h.at >= 0).sort((a, b) => b.n.length - a.n.length)[0];
    if (found) hits.push({ name: r.name, at: found.at, len: found.n.length });
  }
  // 짧은 이름이 긴 이름 안에 들어 있으면(침실 vs 침실 1) 긴 쪽만 남긴다.
  return hits.filter((h) => !hits.some((o) => o !== h && o.len > h.len && o.at <= h.at && o.at + o.len >= h.at + h.len))
    .sort((a, b) => a.at - b.at).map((h) => h.name);
}

// 문장에 나온 마감을 카탈로그에서 고른다. 그 면(벽/바닥)에 쓸 수 있는 것만 보고,
// 이름 낱말("강마루 · 내추럴 오크"의 강마루, 내추럴, 오크)이 문장에 가장 많이 나온 것을 고른다.
// 색 이름은 카탈로그 표기로 바꿔 찾는다(밝은 회색 -> 라이트 그레이).
const COLOR_WORDS = [['밝은', '라이트'], ['회색', '그레이'], ['흰색', '화이트'], ['하얀', '화이트'], ['초록', '그린'], ['녹색', '그린'], ['파란', '블루'], ['남색', '네이비'], ['나무', '오크']];
function finishIn(text, scope, context) {
  const usable = (context.finishes ?? []).filter((f) => !f.surfaces || f.surfaces.includes(scope));
  const said = `${text} ${COLOR_WORDS.reduce((t, [ko, label]) => t.replaceAll(ko, ` ${label} `), text)}`;
  let best = null;
  for (const f of usable) {
    const score = String(f.label).split(/[,\u00b7\s]+/u).filter((w) => w.length >= 2 && said.includes(w)).reduce((n, w) => n + w.length, 0);
    if (score > (best?.score ?? 0)) best = { label: f.label, score };
  }
  return { label: best?.label ?? null, examples: usable.slice(0, 3).map((f) => f.label) };
}

export function createMockProvider() {
  return {
    name: 'mock',
    // 반환: {commands:[...], reply, mode:'mock', raw}
    async propose(utterance, context) {
      const text = String(utterance || '');
      const commands = [];

      // 인사·도움말엔 어시스턴트처럼 대답(실제 편집은 아래 규칙 매칭).
      if (/^\s*(안녕|하이|헬로|반가|ㅎㅇ|hi|hello|hey)/i.test(text)) {
        return { commands: [], reply: `안녕하세요! ${HELP} 무엇을 바꿔드릴까요?`, mode: 'mock', raw: text };
      }
      if (/(뭐.*할 수|무엇.*할 수|할 수 있|기능|도움|사용법|어떻게 (써|쓰|해)|help)/i.test(text)) {
        return { commands: [], reply: HELP, mode: 'mock', raw: text };
      }

      if (/되돌려|되돌리기|취소/.test(text)) {
        commands.push({ op: 'undo' });
      } else if (/다시( 해| 적용)?|리두/.test(text)) {
        commands.push({ op: 'redo' });
      } else if (/견적|비용|가격|얼마|금액/.test(text)) {
        commands.push({ op: 'query_estimate' });
      } else if (/몇\s*개|개수/.test(text)) {
        commands.push({ op: 'query_count', kind: WORDS.find((w) => text.includes(w)) ?? null });
      } else if (/허물|철거/.test(text)) {
        const pick = /긴/.test(text) ? 'long' : /짧은/.test(text) ? 'short' : /문 없는/.test(text) ? 'no_door' : /문 있는/.test(text) ? 'door' : undefined;
        commands.push({ op: 'demolish_wall', rooms: roomsIn(text, context), ...(pick ? { pick } : {}) });
      } else if (/(돌려|회전)/.test(text)) {
        commands.push({ op: 'rotate_furniture', target: firstTarget(text, context), deg: 90 });
      } else if (/(빼|제거|치워|삭제)/.test(text)) {
        commands.push({ op: 'remove_furniture', target: firstTarget(text, context) });
      } else if (/(놔|놓아|추가|넣어)/.test(text)) {
        const room = roomsIn(text, context)[0];
        commands.push({ op: 'add_furniture', kind: firstTarget(text, context), ...(room ? { room } : {}) });
      } else if (/(벽|바닥)/.test(text) && (/(색|마감|바꿔|벽지|타일|미리|어때|대 ?봐)/.test(text) || finishIn(text, /바닥/.test(text) ? 'floor' : 'wall', context).label)) {
        const scope = /바닥/.test(text) ? 'floor' : 'wall';
        const { label: finish, examples } = finishIn(text, scope, context);
        if (!finish) return { commands: [], reply: `어떤 마감으로 바꿀지 알려주세요. ${scope === 'wall' ? '벽' : '바닥'}에는 예를 들어 ${examples.join(', ')} 등을 쓸 수 있어요.`, mode: 'mock', raw: text };
        const room = roomsIn(text, context)[0];
        commands.push({ op: /미리|어때|대 ?봐/.test(text) ? 'preview_finish' : 'set_finish', scope, finish, ...(room ? { room } : {}) });
      } else if (/(옮겨|이동|로 가|쪽으로|중앙|가운데|옆|창가|창문)/.test(text)) {
        const target = firstTarget(text, context);
        const room = roomsIn(text, context)[0];
        if (/창가|창문/.test(text)) {
          commands.push({ op: 'move_furniture', target, anchor: { type: 'window', ...(room ? { room } : {}) } });
        } else if (/중앙|가운데/.test(text)) {
          commands.push({ op: 'move_furniture', target, anchor: { type: 'room_center', ...(room ? { room } : {}) } });
        } else if (/옆/.test(text)) {
          const ref = WORDS.filter((w) => text.includes(w)).find((w) => w !== target) ?? null;
          commands.push({ op: 'move_furniture', target, anchor: { type: 'beside', ref } });
        } else {
          const dir = /왼/.test(text) ? 'left' : /오른/.test(text) ? 'right' : /앞/.test(text) ? 'front' : /뒤/.test(text) ? 'back' : 'right';
          commands.push({ op: 'move_furniture', target, anchor: { type: 'direction', dir } });
        }
      }

      // 아무 규칙도 안 맞으면 어시스턴트답게 되묻는다.
      const reply = commands.length ? '' : `무슨 말인지 잘 모르겠어요. ${HELP}`;
      return { commands, reply, mode: 'mock', raw: text };
    },
  };
}
