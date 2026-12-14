// 문장 규칙: 모델(LLM 또는 가짜 모델) 앞뒤에서 사용자의 말을 직접 읽는다(2026-12-14).
//
// quickCommands: 짧은 질문과 되돌리기·다시 하기는 모델을 부르지 않고 바로 명령으로 바꾼다.
//   목록·넓이·가격 같은 답을 모델이 길게 쓰면 T4에서 20초를 넘겼고("어떤 방들이 있어?"),
//   "다시 해줘"는 모델이 알아듣지 못했다.
// refineCommands: 모델이 낸 명령을 사용자가 실제로 한 말에 맞춘다.
//   재질(타일, 벽지, 원목), 색, 방, 각도, 개수, 전부, 자리 바꾸기, 맞은편, 거리처럼 문장에 분명히
//   있는 것은 문장대로 고치고, 모델이 문장에 없는 좌표나 마감을 지어냈으면 적용하지 않고 묻는다.
// 둘 다 실제 모델로 51문장을 보내 본 결과(docs/natural-language-check.md)에서 나온 경우만 다룬다.
import { findRoom, normalizeCommand, resolveFinish, resolveTarget, plainTitle, josa } from './command-format.js';

const tidy = (t) => String(t ?? '').trim().replace(/[.!?~\s]+$/g, '').replace(/\s+/g, ' ');

// ---------------------------------------------------------------- 문장에서 방과 가구 찾기
const ROOM_WORDS = [['욕실', '화장실'], ['부엌', '주방'], ['키친', '주방'], ['리빙룸', '거실'], ['큰방', '안방'], ['베란다', '발코니']];
const roomText = (text) => ROOM_WORDS.reduce((t, [from, to]) => t.replaceAll(from, to), String(text ?? ''));
// 방을 부르는 이름들: 전체 이름, 합쳐진 방의 부분 이름, 번호를 뗀 이름, 층을 뗀 이름(복층의 "위층 안방" -> "안방").
function roomNames(room) {
  const name = String(room?.name ?? '');
  const base = [name, ...name.split(/[,·]/u).map((x) => x.trim())];
  const names = base.flatMap((n) => { const floorless = n.replace(/^(위층|아래층|\d+층)\s*/, ''); return [n, n.replace(/\s*\d+$/, ''), floorless, floorless.replace(/\s*\d+$/, '')]; });
  return [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 2))];
}
// 문장에 그 방을 부르는 이름이 있는지.
export const roomMentioned = (room, text) => Boolean(room) && roomNames(room).some((n) => roomText(text).includes(n));
// 문장에 나온 방 이름을 나온 순서대로. 합쳐진 방은 부분 이름(거실 · 주방 · 복도의 주방)으로,
// 번호 붙은 방은 번호 없이도(화장실 -> 화장실 1) 찾는다. 짧은 이름이 긴 이름 안에 있으면 긴 쪽만.
export function roomsIn(text, context) {
  const said = roomText(text);
  const hits = [];
  for (const r of context.rooms ?? []) {
    const names = roomNames(r);
    const found = names.map((n) => ({ n, at: said.indexOf(n) })).filter((h) => h.at >= 0).sort((a, b) => b.n.length - a.n.length)[0];
    if (found) hits.push({ name: r.name, at: found.at, len: found.n.length });
  }
  const kept = hits.filter((h) => !hits.some((o) => o !== h && o.len > h.len && o.at <= h.at && o.at + o.len >= h.at + h.len));
  // 같은 자리를 여러 방이 잡으면(화장실 -> 화장실 1, 화장실 2) 먼저 나온 방 하나만.
  const byAt = new Map();
  for (const h of kept) if (!byAt.has(h.at)) byAt.set(h.at, h);
  return [...byAt.values()].sort((a, b) => a.at - b.at).map((h) => h.name);
}

const FURNITURE_WORDS = ['소파', '침대', '책상', '의자', '식탁', '옷장', '수납장', '티비', 'TV', 'tv', '러그', '조명', '테이블', '책장', '선반', '화장대', '거울', '스툴', '협탁', '서랍장', '화분', '행거', '벤치', '스탠드', '램프', '장식장', '콘솔', '사이드보드', '피아노', '캣타워', '매트', '텐트', '체어'];
// 문장에 나온 가구 낱말(나온 순서). 지금 놓인 가구 이름의 낱말도 쓰고, 방 이름은 뺀다.
export function furnitureWordsIn(text, context) {
  const t = String(text ?? '');
  const words = new Set(FURNITURE_WORDS);
  for (const f of context.furniture ?? []) for (const w of plainTitle(f.title).split(/\s+/)) if (w.length >= 2) words.add(w);
  const roomWords = new Set((context.rooms ?? []).flatMap((r) => String(r.name ?? '').split(/[,·\s]+/u)).filter(Boolean));
  const hits = [...words].filter((w) => !roomWords.has(w)).map((w) => ({ w, at: t.indexOf(w) })).filter((h) => h.at >= 0);
  const kept = hits.filter((h) => !hits.some((o) => o !== h && o.w.length > h.w.length && o.at <= h.at && o.at + o.w.length >= h.at + h.w.length));
  return [...new Set(kept.sort((a, b) => a.at - b.at).map((h) => h.w))];
}

// ---------------------------------------------------------------- 1) 바로 답하는 문장
const UNDO = /^(방금\s*(거|것|꺼|한\s*거)\s*)?(되돌려|되돌리기|되돌려\s*놔|실행\s*취소|취소해|원래대로(\s*(돌려|해|되돌려|돌려\s*놔|돌려\s*놓아|바꿔))?|이전으로(\s*돌려)?)\s*(줘|주세요|줄래|봐|줘요)?$/;
const REDO = /^(다시\s*(해|하기|실행|실행해|적용|적용해)?|되돌린\s*거\s*다시(\s*해)?|redo|리두)\s*(줘|주세요|줄래|봐)?$/i;
// 편집을 시키는 말. 이런 문장은 질문으로 보지 않고 모델에 넘긴다.
const EDIT = /(옮겨|옮기|이동|밀어|놔|놓아|놓을|넣어|추가|빼|치워|제거|삭제|돌려|돌리|회전|바꿔|바꾸|칠해|깔아|붙여|허물|철거|없애|터\s*줘|뚫|미리\s*보|하면\s*어때)/;

export function quickCommands(text, context) {
  const t = tidy(text);
  if (!t) return null;
  if (UNDO.test(t)) return [{ op: 'undo' }];
  if (REDO.test(t)) return [{ op: 'redo' }];
  if (EDIT.test(t)) return null;
  if (/(어떤|무슨)\s*(방|공간)|방\s*(목록|이름|구성)|방들|방\s*(이\s*)?몇\s*개|공간\s*(목록|구성)/.test(t)) return [{ op: 'query_rooms' }];
  if (/몇\s*개/.test(t)) { const word = furnitureWordsIn(t, context)[0]; return [word ? { op: 'query_count', kind: word } : { op: 'query_count' }]; }
  if (/(가구\s*(뭐|무엇|목록|리스트|어떤|구성)|어떤\s*가구|(에|엔|에는)\s*(뭐|무엇|뭣)\s*(가\s*)?(있|놓)|놓인\s*(가구|거))/.test(t)) {
    const room = roomsIn(t, context)[0];
    return [room ? { op: 'query_furniture', room } : { op: 'query_furniture' }];
  }
  if (/(몇\s*평|평수|면적|넓이|크기가?\s*(얼마|몇|어떻게))/.test(t)) { const room = roomsIn(t, context)[0]; return [room ? { op: 'query_area', room } : { op: 'query_area' }]; }
  if (/(공사\s*기간|며칠|몇\s*일|기간|얼마나\s*걸)/.test(t)) return [{ op: 'query_duration' }];
  if (/(가격|얼마)/.test(t) && !/(견적|총|전체|공사|비용|합계)/.test(t)) {
    const word = furnitureWordsIn(t, context)[0];
    if (word) return [{ op: 'query_price', target: word }];
  }
  if (/(견적|비용|공사비|총액|얼마)/.test(t)) return [{ op: 'query_estimate' }];
  return null;
}

// ---------------------------------------------------------------- 2) 모델 결과를 문장에 맞추기
// 재질 낱말과 카탈로그 마감 id. 문장에 재질이 있으면 그 재질 안에서 고른다(12/14: "타일"을 강마루로 바꿨다).
const MATERIALS = [
  { name: '타일', words: /타일/, ids: /^tl-/ },
  { name: '벽지', words: /벽지|실크|합지/, ids: /^wp-/ },
  { name: '대리석', words: /대리석|마블/, ids: /marble|calacatta/ },
  { name: '페인트', words: /페인트|도장/, ids: /^pa-(?!micro)/ },
  { name: '원목', words: /원목/, ids: /^fl-walnut/ },
  { name: '장판', words: /장판/, ids: /^fl-vinyl/ },
  { name: '마루', words: /마루|나무|우드|목재/, ids: /^fl-|herringbone-oak/ },
  { name: '마이크로시멘트', words: /마이크로\s*시멘트|시멘트/, ids: /micro/ },
];
// 색 이름은 카탈로그 표기로 바꿔 비교한다(흰색 -> 화이트).
const COLOR_WORDS = [['밝은', '라이트'], ['회색', '그레이'], ['흰색', '화이트'], ['하얀', '화이트'], ['흰', '화이트'], ['초록', '그린'], ['녹색', '그린'], ['파란', '블루'], ['파랑', '블루'],
  ['남색', '네이비'], ['검은', '블랙'], ['검정', '블랙'], ['분홍', '핑크'], ['갈색', '브라운'], ['어두운', '다크'], ['진한', '다크']];
const BRIGHT = /(밝|환하|환한|화사|하얗|깨끗)/, DARK = /(어둡|어두운|진하|무게감|시크)/;
const WHOLE_TEXT = /집\s*전체|전체\s*(벽|바닥|다)|모든\s*(방|벽|바닥|공간)|온\s*집|집\s*안\s*(전부|전체)/;

function finishScore(label, said) {
  return String(label).split(/[,·\s()]+/u).filter((w) => w.length >= 2 && said.includes(w)).reduce((n, w) => n + w.length, 0);
}

function refineFinish(command, t, context) {
  const scope = command.scope === 'floor' ? 'floor' : 'wall';
  const cmd = { ...command };
  // 방: 문장에 "전체"가 있으면 집 전체, 문장에 방이 있으면 그 방, 없으면 모델이 붙인 방을 뺀다(지금 보는 곳 또는 집 전체).
  // 모델이 고른 방이 문장에 나오면 그대로, 아니면 문장의 방으로, 문장에 방이 없으면 뺀다.
  if (WHOLE_TEXT.test(t)) cmd.room = '전체';
  else {
    const chosen = cmd.room ? findRoom(cmd.room, context) : null;
    const sameAsSaid = chosen && (roomMentioned(chosen, t) || (chosen.source && (context.rooms ?? []).some((r) => r.source === chosen.source && roomMentioned(r, t))));
    if (!sameAsSaid) {
      const said = roomsIn(t, context)[0];
      if (said) cmd.room = said; else delete cmd.room;
    }
  }
  const usable = (context.finishes ?? []).filter((f) => !f.surfaces || f.surfaces.includes(scope));
  if (!usable.length) return { command: cmd };
  // "벽은 마이크로시멘트로 바꾸고 바닥은 헤링본으로": 재질과 색은 이 면(벽/바닥)을 말한 부분에서만 읽는다(12/14).
  const clauses = t.split(/(?:바꾸고|하고|그리고|이고|,|및)/).map((c) => c.trim()).filter(Boolean);
  const mine = clauses.length > 1 ? clauses.filter((c) => (scope === 'wall' ? /벽(?!지)|벽지/ : /바닥/).test(c)) : [];
  const t2 = mine.length === 1 ? mine[0] : t;
  const said = `${t2} ${COLOR_WORDS.reduce((s, [ko, label]) => s.replaceAll(ko, ` ${label} `), t2)}`;
  const where = scope === 'wall' ? '벽' : '바닥';
  const current = resolveFinish(cmd.finish, context);
  const material = MATERIALS.find((m) => m.words.test(t2));
  const best = (list) => list.reduce((a, f) => { const s = finishScore(f.label, said); return s > a.score ? { f, score: s } : a; }, { f: list[0], score: -1 });
  if (material) {
    const pool = usable.filter((f) => material.ids.test(f.id));
    if (!pool.length) return { ask: `${josa(material.name, '은', '는')} ${where}에 쓸 수 없어요. ${where}에는 예를 들어 ${usable.slice(0, 3).map((f) => f.label).join(', ')} 등을 쓸 수 있어요.` };
    if (current.error || !material.ids.test(current.finishId)) { cmd.finish = best(pool).f.label; return { command: cmd }; }
  }
  const chosenScore = current.error ? 0 : finishScore(current.label, said);
  const top = best(usable);
  if (!material && top.score <= 0) {
    const pick = BRIGHT.test(t2) ? usable.filter((f) => /화이트|아이보리|크림|라이트|오트밀/.test(f.label)) : DARK.test(t2) ? usable.filter((f) => /차콜|다크|블랙|네이비|월넛|딥/.test(f.label)) : [];
    const examples = (pick.length ? pick : usable).slice(0, 3).map((f) => f.label);
    return { ask: `어떤 마감으로 바꿀까요? ${where}에는 예를 들어 ${examples.join(', ')} 등을 쓸 수 있어요.` };
  }
  if (!material && top.score > chosenScore) cmd.finish = top.f.label;
  return { command: cmd };
}

const KOREAN_NUMBERS = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
const DIRECTIONS = [[/왼/, 'left'], [/오른/, 'right'], [/앞/, 'front'], [/뒤/, 'back']];
const directionIn = (t) => DIRECTIONS.find(([re]) => re.test(t))?.[1] ?? null;
// "1미터", "50cm", "조금" -> 미터. 말이 없으면 null.
function distanceIn(t) {
  const m = t.match(/(\d+(?:\.\d+)?)\s*(m|미터|cm|센티|센치)/i);
  if (m) return Number(m[1]) / (/c|센/i.test(m[2]) ? 100 : 1);
  return /(조금|살짝|약간)/.test(t) ? 0.3 : null;
}

function refineOne(command, t, context) {
  const cmd = { ...command };
  switch (cmd.op) {
    case 'set_finish':
    case 'preview_finish':
      return refineFinish(cmd, t, context);
    case 'rotate_furniture': {
      const num = t.match(/(-?\d+(?:\.\d+)?)\s*도/);
      const ccw = /(반시계|시계\s*반대|왼쪽|좌측|왼)/.test(t);
      if (num) cmd.deg = (ccw ? -1 : 1) * Math.abs(Number(num[1]));
      else if (/(반대로|거꾸로|뒤로\s*돌|뒤돌)/.test(t)) cmd.deg = 180;
      else if (ccw) cmd.deg = -Math.abs(Number(cmd.deg) || 90);
      return { command: cmd };
    }
    case 'add_furniture': {
      const m = t.match(/(\d+|하나|한|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*(개|대|채|장)/);
      const n = m ? Number(m[1]) || KOREAN_NUMBERS[m[1]] : 1;
      if (n > 5) return { ask: '한 번에 5개까지 놓을 수 있어요. 개수를 줄여 다시 말씀해 주세요.' };
      if (n > 1) cmd.count = n;
      // 모델이 방을 빠뜨리면(12/14 "거실에 의자 두 개 놔줘") 문장의 방을 쓴다.
      if (!cmd.room) { const room = roomsIn(t, context)[0]; if (room) cmd.room = room; }
      // "소파를 테이블 맞은편에 놔줘": 이미 있는 가구에 자리를 말하면 새로 놓지 않고 옮긴다(12/14: 새 소파를 놓았다).
      const place = t.match(/(맞은편|건너편|옆|창가|창문|가운데|중앙)/);
      const exists = cmd.kind && !resolveTarget(cmd.kind, context).error?.includes('찾지 못');
      if (place && exists && !/(하나|한\s*개|새로|추가|더\s*놔|하나\s*더)/.test(t) && n === 1) {
        const others = furnitureWordsIn(t, context).filter((w) => !String(cmd.kind).includes(w) && !w.includes(String(cmd.kind)));
        const anchor = /맞은편|건너편/.test(place[1]) ? (others[0] ? { type: 'opposite', ref: others[0] } : null)
          : /창/.test(place[1]) ? { type: 'window' }
          : /가운데|중앙/.test(place[1]) ? { type: 'room_center', ...(roomsIn(t, context)[0] ? { room: roomsIn(t, context)[0] } : {}) }
          : others[0] ? { type: 'beside', ref: others[0] } : null;
        if (anchor) return { command: { op: 'move_furniture', target: cmd.kind, anchor } };
      }
      return { command: cmd };
    }
    case 'remove_furniture':
      if (/(다|모두|전부|싹)\s*(\S+\s*)?(빼|치워|없애|제거|삭제)|모든\s*\S+/.test(t)) cmd.all = true;
      return { command: cmd };
    case 'move_furniture': {
      const dir = directionIn(t), dist = distanceIn(t);
      if (cmd.anchor?.type === 'direction' && dist != null) return { command: { ...cmd, anchor: { ...cmd.anchor, dist } } };
      if (!cmd.to || cmd.anchor) return { command: cmd };
      // 모델이 좌표를 지어냈다(12/14: 식탁을 주방으로 -> (15, 5)). 문장의 방향이나 방으로 바꾼다.
      if (dir) return { command: { op: 'move_furniture', target: cmd.target, anchor: { type: 'direction', dir, dist: dist ?? 0.5 } } };
      const room = roomsIn(t, context)[0];
      if (room && /(으로|로|에)\s*(옮|이동|보내|가져|놔|둬)/.test(t)) return { command: { op: 'move_furniture', target: cmd.target, anchor: { type: 'room_center', room } } };
      if (!/\d/.test(t)) return { ask: '어디로 옮길까요? 예를 들어 "거실 가운데로", "창가로", "식탁 옆으로", "왼쪽으로 50cm"처럼 말씀해 주세요.' };
      return { command: cmd };
    }
    default:
      return { command: cmd };
  }
}

// 반환: {commands} 또는 {commands: [], reply}(적용하지 않고 물을 때).
export function refineCommands(commands, text, context) {
  const t = tidy(text);
  const list = (Array.isArray(commands) ? commands : commands ? [commands] : []).map(normalizeCommand).filter((c) => c && typeof c === 'object');
  // "소파랑 식탁 자리 바꿔줘": 두 가구를 맞바꾼다(12/14: 모델은 소파를 지어낸 좌표로 옮겼다).
  if (/(자리|위치)\s*(를\s*)?(서로\s*)?(바꿔|바꾸|교체|맞바꿔)/.test(t)) {
    const [a, b] = furnitureWordsIn(t, context);
    if (a && b) return { commands: [{ op: 'swap_furniture', target: a, with: b }] };
  }
  const out = [];
  for (const c of list) {
    const r = refineOne(c, t, context);
    if (r.ask) return { commands: [], reply: r.ask };
    out.push(r.command);
  }
  return { commands: out };
}
