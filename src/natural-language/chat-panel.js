// Cortex AI 대화창 (떠 있는 토글 패널).
// 입력을 모델 연결부(provider)로 보내 명령을 받고, 명령 실행기(runner)로 적용한다.
// 프레임워크 없이 순수 DOM으로 만든다. 기본은 숨김 상태이고, open/close/toggle로 연다.
import { runCommands, confirmPreview, cancelPreview } from './command-runner.js';
import { normalizeCommand } from './command-format.js';
import { quickCommands, refineCommands } from './rules.js';
import { displayText } from '../display-text.js';

// 대기 중인 질문에 대한 짧은 답을 코드가 직접 읽는다(모델을 다시 부르지 않는다).
const tidy = (t) => String(t ?? '').trim().replace(/[.!?~\s]+$/g, '').replace(/\s+/g, ' ');
export const isYes = (t) => /^(응|어|네|예|넹|넵|ㅇㅇ|ㅇㅋ|ok|okay|오케이|좋아|좋아요|좋네|좋다|그래|그래요|이걸로|그걸로|이대로)( 해| 해줘| 해 줘| 해주세요| 해 주세요| 할게| 하자)?$/i.test(tidy(t)) || /^(적용|확정)/.test(tidy(t));
export const isNo = (t) => /^(아니|아니요|아뇨|ㄴㄴ|싫어|별로|별로야|별로네|됐어|그만|안 할래|안할래)$/.test(tidy(t)) || /^(취소|원래대로|되돌려)/.test(tidy(t));
const CANCEL = /^(취소|아니|아니요|아뇨|ㄴㄴ|됐어|그만)$/;
const ORDINALS = { 첫: 1, 한: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5 };
// "1", "2번", "두 번째", "긴 거" -> 후보 위치(0부터). 못 읽으면 -1.
export function parseChoice(text, candidates) {
  const t = tidy(text), n = candidates?.length ?? 0;
  let k = -1, m = t.match(/^(\d+)\s*(번째|번)?(\s|$)/);
  if (m) k = Number(m[1]) - 1;
  else if ((m = t.match(/^(첫|한|두|둘|세|셋|네|넷|다섯)\s*(번째|번|째)/))) k = ORDINALS[m[1]] - 1;
  else if (candidates?.every((c) => typeof c.length === 'number')) {
    const lens = candidates.map((c) => c.length);
    if (/^(제일 |더 )?긴/.test(t)) k = lens.indexOf(Math.max(...lens));
    else if (/^(제일 |더 )?짧은/.test(t)) k = lens.indexOf(Math.min(...lens));
  }
  return k >= 0 && k < n ? k : -1;
}
// 오류를 사용자에게 보여 줄 한국어 문장으로(12/14: 시간 초과가 "signal is aborted without reason"으로 보였다).
export function errorText(error) {
  const message = String(error?.message ?? error ?? '');
  if (error?.name === 'AbortError' || /abort/i.test(message)) return '답이 늦어져 멈췄어요. AI 서버가 바쁘거나 방금 켜져서 그럴 수 있어요. 잠시 뒤 다시 말씀해 주세요.';
  if (/failed to fetch|networkerror|load failed|HTTP 5\d\d|HTTP 404/i.test(message)) return 'AI 서버에 연결하지 못했어요. 잠시 뒤 다시 말씀해 주세요.';
  return `문제가 생겼어요: ${message}`;
}
// 고른 후보를 명령에 박는다. 벽은 id, 가구는 target으로 정확히 가리킨다.
function withChoice(command, picked) {
  const c = normalizeCommand(command);
  return c?.op === 'demolish_wall' ? { ...c, id: picked.id } : { ...c, target: picked.id };
}

// 패널 스타일은 한 번만 주입한다(공용 CSS 파일을 건드리지 않기 위해).
const STYLE_ID = 'cortex-ai-style';
function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.cortex-ai-panel{position:fixed;right:20px;bottom:20px;z-index:60;width:340px;max-width:calc(100vw - 32px);
  max-height:min(560px,70vh);display:flex;flex-direction:column;background:rgba(255,255,255,.7);color:#1d2a24;
  border:1px solid #d8ded6;border-radius:12px;box-shadow:0 12px 32px rgba(20,40,30,.18);
  font:14px/1.5 "Pretendard Variable",Pretendard,system-ui,sans-serif;overflow:hidden;transition:background-color .2s}
.cortex-ai-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #e8ece7;background:rgba(244,247,242,.7);transition:background-color .2s}
/* 12/6 회의: 대화창이 3D 화면을 가려 평소에는 반투명으로 두고, 마우스를 올리거나 입력하는 동안에만 불투명하게 한다. */
.cortex-ai-panel:hover,.cortex-ai-panel:focus-within{background:#fff}
.cortex-ai-panel:hover .cortex-ai-head,.cortex-ai-panel:focus-within .cortex-ai-head{background:#f4f7f2}
.cortex-ai-head strong{font-size:14px;letter-spacing:.3px}
.cortex-ai-head .cortex-ai-beta{font-size:11px;color:#6c7b72;border:1px solid #cfd8cf;border-radius:999px;padding:1px 7px}
.cortex-ai-clear{margin-left:auto;border:0;background:transparent;font-size:12px;color:#6c7b72;cursor:pointer;padding:3px 7px;border-radius:6px}
.cortex-ai-clear:hover{background:#e6ebe4;color:#1d2a24}
.cortex-ai-close{border:0;background:transparent;font-size:18px;line-height:1;color:#6c7b72;cursor:pointer;padding:2px 6px;border-radius:6px}
.cortex-ai-close:hover{background:#e6ebe4;color:#1d2a24}
.nl-log{list-style:none;margin:0;padding:12px 14px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px}
.nl-msg{padding:8px 11px;border-radius:10px;max-width:85%;white-space:pre-wrap;word-break:break-word}
.nl-user{align-self:flex-end;background:#315744;color:#fff;border-bottom-right-radius:3px}
.nl-ai{align-self:flex-start;background:#eef1ec;color:#1d2a24;border-bottom-left-radius:3px}
.nl-empty{color:#8a978e;text-align:center;font-size:13px;margin:auto 0}
.nl-help{margin:auto 0;padding:4px 2px;list-style:none}
.nl-help-title{font-size:13px;color:#6c7b72;text-align:center;margin:0 0 12px}
.nl-help-group{margin-bottom:10px}
.nl-help-label{font-size:11px;color:#8a978e;margin:0 0 5px}
.nl-chips{display:flex;flex-wrap:wrap;gap:6px}
.nl-chip{border:1px solid #cfd8cf;background:#f4f7f2;color:#2f5241;border-radius:999px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer;text-align:left}
.nl-chip:hover{background:#e6ebe4}
.nl-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #e8ece7;background:transparent}
.nl-input{flex:1;min-width:0;border:1px solid #cfd8cf;border-radius:8px;padding:9px 11px;font:inherit;color:inherit}
.nl-input:focus{outline:2px solid #9fb8a9;outline-offset:-1px}
.nl-send{border:0;background:#315744;color:#fff;border-radius:8px;padding:9px 14px;font:inherit;cursor:pointer}
.nl-send:disabled{opacity:.6;cursor:default}
.nl-actions{display:flex;gap:6px;align-self:flex-start;list-style:none}
.nl-action{flex:none;white-space:nowrap;border:1px solid #315744;background:#fff;color:#315744;border-radius:8px;padding:5px 14px;font:inherit;font-size:13px;cursor:pointer}
.nl-action.nl-primary{background:#315744;color:#fff}
.cortex-ai-launcher{position:fixed;right:20px;bottom:20px;z-index:59;border:0;border-radius:999px;padding:12px 20px;
  background:#315744;color:#fff;font:600 14px/1 "Pretendard Variable",Pretendard,system-ui,sans-serif;letter-spacing:.3px;
  box-shadow:0 8px 24px rgba(20,40,30,.22);cursor:pointer}
.cortex-ai-launcher:hover{background:#264536}
`;
  document.head.append(style);
}

// 대화 기록을 브라우저(localStorage)에 남긴다. DB 없이 이 브라우저에서만 유지된다.
// storageKey로 집(평면)별로 따로 저장할 수 있다.
function loadHistory(key) {
  try { const raw = localStorage.getItem(key); const arr = raw ? JSON.parse(raw) : null; return Array.isArray(arr) ? arr : []; }
  catch { return []; }
}
function saveHistory(key, msgs) {
  try { localStorage.setItem(key, JSON.stringify(msgs.slice(-100))); } catch { /* 저장 실패는 무시 */ }
}

// onAfterSend: 한 번의 요청 처리가 끝날 때마다 부른다(화면이 편집 결과를 다시 그리게).
export function createChatPanel({ mount, provider, api, getContext, onRequestClose, onAfterSend, storageKey = 'cortex-ai-chat' }) {
  ensureStyle();
  const panel = document.createElement('aside');
  panel.className = 'cortex-ai-panel';
  panel.setAttribute('aria-label', 'Cortex AI 편집 도우미');
  panel.hidden = true;
  panel.innerHTML = `
    <header class="cortex-ai-head">
      <strong>Cortex AI</strong><span class="cortex-ai-beta">Beta</span>
      <button class="cortex-ai-clear" type="button" aria-label="대화 지우기" title="대화 지우기">지우기</button>
      <button class="cortex-ai-close" type="button" aria-label="닫기">×</button>
    </header>
    <ul class="nl-log" aria-live="polite"></ul>
    <form class="nl-form">
      <input class="nl-input" type="text" autocomplete="off" placeholder="바꾸고 싶은 걸 말해 보세요" aria-label="편집 요청">
      <button class="nl-send" type="submit">보내기</button>
    </form>`;

  const log = panel.querySelector('.nl-log');
  const input = panel.querySelector('.nl-input');
  const form = panel.querySelector('.nl-form');
  // AI에 할 수 있는 말 예시. 칩을 누르면 바로 실행된다.
  const EXAMPLES = [
    { label: '옮기기', items: ['소파를 거실 중앙으로', '소파를 식탁 옆으로', '소파를 창가로'] },
    { label: '돌리기', items: ['소파를 90도 돌려줘'] },
    { label: '놓기 빼기', items: ['거실에 의자 놔줘', '의자 빼줘'] },
    { label: '마감 바꾸기', items: ['거실 벽을 세이지 그린으로', '거실 바닥을 오크로 미리 보여줘'] },
    { label: '벽 허물기', items: ['침실 1과 침실 2 사이 벽 허물어줘'] },
    { label: '견적 개수', items: ['견적 얼마야?', '소파 몇 개야?'] },
    { label: '되돌리기', items: ['방금 거 되돌려', '다시 실행해줘'] },
  ];

  const msgs = loadHistory(storageKey);   // [{who, text}]
  const renderMsg = (m) => {
    const li = document.createElement('li');
    li.className = `nl-msg nl-${m.who}`;
    li.textContent = m.who === 'user' ? m.text : displayText(m.text);
    log.append(li);
  };
  // 대화가 없을 때 보여주는 예시 목록(칩 클릭 시 바로 실행).
  const showHelp = () => {
    const li = document.createElement('li');
    li.className = 'nl-help';
    const title = document.createElement('p');
    title.className = 'nl-help-title';
    title.textContent = '이렇게 말해보세요 (눌러도 돼요)';
    li.append(title);
    for (const group of EXAMPLES) {
      const box = document.createElement('div');
      box.className = 'nl-help-group';
      const label = document.createElement('p');
      label.className = 'nl-help-label';
      label.textContent = group.label;
      const chips = document.createElement('div');
      chips.className = 'nl-chips';
      for (const text of group.items) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'nl-chip';
        chip.textContent = text;
        chip.addEventListener('click', () => send(text));
        chips.append(chip);
      }
      box.append(label, chips);
      li.append(box);
    }
    log.replaceChildren(li);
  };

  // 저장된 대화 복원(없으면 예시 목록).
  if (msgs.length) { log.replaceChildren(); msgs.forEach(renderMsg); log.scrollTop = log.scrollHeight; }
  else showHelp();

  const clearActions = () => log.querySelectorAll('.nl-actions').forEach((n) => n.remove());
  // 답 아래에 버튼을 붙인다(미리보기 적용/취소). 기록에는 남기지 않고, 다음 말을 하면 사라진다.
  const showActions = (buttons) => {
    const li = document.createElement('li');
    li.className = 'nl-actions';
    for (const [i, b] of buttons.entries()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nl-action${i === 0 ? ' nl-primary' : ''}`;
      btn.textContent = displayText(b.label);
      btn.addEventListener('click', () => send(b.say));
      li.append(btn);
    }
    log.append(li);
    log.scrollTop = log.scrollHeight;
  };
  const say = (who, text) => {
    if (log.querySelector('.nl-help')) log.replaceChildren();   // 예시 목록 제거
    clearActions();
    msgs.push({ who, text });
    saveHistory(storageKey, msgs);
    renderMsg({ who, text });
    log.scrollTop = log.scrollHeight;
  };
  panel.querySelector('.cortex-ai-clear').addEventListener('click', () => {
    msgs.length = 0; saveHistory(storageKey, msgs); showHelp();
    if (pending?.kind === 'preview') cancelPreview(api);
    pending = null;
  });

  // 직전에 다룬 가구(대명사·대상 생략 해석용). 이 브라우저 세션 동안만 기억한다(B2 대화 맥락).
  let lastTarget = null;
  // 대답을 기다리는 질문. 다음 말 한 번에만 쓴다.
  //   {kind:'preview', preview, mode}                 미리보기 적용/취소
  //   {kind:'choice', commands, index, candidates, mode}  후보 번호 고르기
  let pending = null;

  function report(result, { commands, context, mode }) {
    if (result.info) { say('ai', result.info.join('\n')); return; }
    if (result.preview) {
      pending = { kind: 'preview', preview: result.preview, mode };
      say('ai', `${result.preview.label}(으)로 미리 보여드리고 있어요. 적용할까요?`);
      showActions([{ label: '적용', say: '적용' }, { label: '취소', say: '취소' }]);
      return;
    }
    if (result.applied) {
      // 다음 턴에 "그거/돌려줘"로 이어 말할 수 있게 직전 대상을 갱신한다.
      if (result.targetId) { const it = (context.furniture ?? []).find((f) => f.id === result.targetId); if (it) lastTarget = { id: it.id, title: it.title }; }
      say('ai', `적용했어요: ${result.steps.map((s) => s.label ?? s.op).join(', ')}`);
      return;
    }
    if (result.ambiguous?.length) {
      pending = { kind: 'choice', commands: Array.isArray(commands) ? commands : [commands], index: result.index ?? 0, candidates: result.ambiguous, mode };
      say('ai', `${result.reason}\n${result.ambiguous.map((a, i) => `${i + 1}) ${a.title}`).join('\n')}`);
      return;
    }
    say('ai', result.reason ?? '적용하지 못했어요.');
  }

  // 대기 중인 질문에 대한 답이면 처리하고 true. 아니면 false(새 요청으로 넘긴다).
  async function answerPending(text) {
    const p = pending;
    pending = null;
    if (p?.kind === 'preview') {
      if (isYes(text)) { const r = confirmPreview(p.preview, api); say('ai', `적용했어요: ${r.steps[0].label}`); return true; }
      cancelPreview(api);
      if (isNo(text)) { say('ai', '미리보기를 지웠어요. 마감은 그대로예요.'); return true; }
      return false;   // 다른 요청: 미리보기는 지우고 새로 처리
    }
    if (p?.kind === 'choice') {
      const k = parseChoice(text, p.candidates);
      if (k < 0) return false;
      const commands = p.commands.map((c, i) => (i === p.index ? withChoice(c, p.candidates[k]) : c));
      const context = { ...getContext(), lastTarget };
      report(await runCommands(commands, { api, context }), { commands, context, mode: p.mode });
      return true;
    }
    return false;
  }

  async function send(text) {
    text = String(text || '').trim();
    if (!text || input.disabled) return;
    say('user', text);
    input.value = '';
    input.disabled = true;
    try {
      const waiting = pending;
      if (waiting && await answerPending(text)) return;
      // 짧은 "취소", "아니"는 편집 명령으로 넘기지 않는다(넘기면 직전 편집이 말없이 되돌려진다).
      if (CANCEL.test(tidy(text))) {
        say('ai', waiting ? '알겠어요. 아무것도 바꾸지 않았어요.' : '지금 취소할 미리보기나 질문이 없어요. 방금 바꾼 걸 되돌리려면 "되돌려"라고 말해 주세요.');
        return;
      }
      const context = { ...getContext(), lastTarget };
      // 짧은 질문과 되돌리기·다시 하기는 문장 규칙이 바로 답하고, 나머지는 모델에 묻는다.
      // 모델의 답은 문장 규칙이 사용자의 말에 맞춰 고치거나, 근거가 없으면 적용하지 않고 묻는다(rules.js).
      const quick = quickCommands(text, context);
      const { commands: proposed, reply, mode } = quick ? { commands: quick, reply: '', mode: 'rules' } : await provider.propose(text, context);
      const refined = refineCommands(proposed, text, context);
      if (refined.reply) { say('ai', refined.reply); return; }
      const commands = refined.commands;
      if (!commands.length) {
        // 편집 명령이 아니면(인사·질문·모호) 어시스턴트 답변을 보여준다.
        say('ai', reply || '무슨 뜻인지 잘 모르겠어요. 다시 말해 줄래요?');
        return;
      }
      report(await runCommands(commands, { api, context }), { commands, context, mode });
    } catch (error) {
      say('ai', errorText(error));
    } finally {
      input.disabled = false;
      input.focus();
      onAfterSend?.();
    }
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); send(input.value); });

  // 화면에 들어가며 자동으로 열 때는 입력칸에 초점을 주지 않는다(휴대폰 키보드가 뜨지 않게).
  const open = ({ focus = true } = {}) => { panel.hidden = false; if (focus) input.focus(); };
  // 닫으면 띄워 둔 미리보기도 지운다(적용하지 않은 마감이 화면에 남지 않게).
  const close = () => { panel.hidden = true; if (pending?.kind === 'preview') cancelPreview(api); pending = null; clearActions(); };
  const toggle = () => { panel.hidden ? open() : close(); };
  panel.querySelector('.cortex-ai-close').addEventListener('click', onRequestClose ?? close);

  (mount ?? document.body).append(panel);
  return { panel, say, open, close, toggle, isOpen: () => !panel.hidden, destroy: () => panel.remove() };
}
