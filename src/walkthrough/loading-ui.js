// 3D 화면의 로딩 진행률과 조작 방법 안내(12/13, 네이버 부동산 VR 단지 투어를 참고해 Cortex 모양으로 새로 그림).
// 진행률은 실제로 끝난 단계(화면 코드 준비, 데이터 받기, 3D 만들기, 첫 화면)와 받은 바이트로만 올린다.
// 시간에 맞춰 숫자만 올리는 가짜 진행률은 쓰지 않는다. 숫자는 다음 값까지 짧게 세어 올라간다.
import { isTouchFirst } from '../mobile/touch-walk-controls.js';
import './loading-ui.css';

const framed = window.parent !== window;
const parentOrigin = framed ? new URL(document.referrer || location.href).origin : null;
let shown = 0, target = 0, frame = 0;

function paint() {
  frame = 0;
  shown = Math.min(target, shown + Math.max(1, Math.ceil((target - shown) / 5)));
  for (const node of document.querySelectorAll('[data-load-percent]')) node.textContent = `${shown}%`;
  if (shown < target) frame = requestAnimationFrame(paint);
}

/** 진행률(0~100)을 올린다. 줄어들지 않는다. 지도 앱 안이면 지도 앱의 로딩 틀에도 알린다. */
export function reportLoadProgress(percent) {
  const next = Math.max(target, Math.min(100, Math.round(percent)));
  if (next === target) return;
  target = next;
  if (framed) parent.postMessage({ type: 'cortex:viewer-progress', percent: target }, parentOrigin);
  if (!frame) frame = requestAnimationFrame(paint);
}

/** start에서 end 사이를 받은 바이트 비율로 채우는 three.js 로더 onProgress 함수. 전체 크기를 모르면 아무것도 하지 않는다. */
export const byteProgress = (start, end) => (event) => {
  if (event?.lengthComputable && event.total > 0) reportLoadProgress(start + (end - start) * Math.min(1, event.loaded / event.total));
};

const ICONS = {
  // 마우스: 눌리는 부분만 진하게
  left: '<path d="M12 3a7 7 0 0 0-7 7v1h7z" class="cg-on"/>',
  right: '<path d="M12 3a7 7 0 0 1 7 7v1h-7z" class="cg-on"/>',
  wheel: '<rect x="10.6" y="6" width="2.8" height="5" rx="1.4" class="cg-on"/>',
  // 터치: 손가락 자리
  one: '<circle cx="12" cy="12" r="3.2" class="cg-on"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3" class="cg-line"/>',
  pinch: '<circle cx="8" cy="16" r="2.6" class="cg-on"/><circle cx="16" cy="8" r="2.6" class="cg-on"/><path d="M5 19l-2 2M19 5l2-2" class="cg-line"/>',
  two: '<circle cx="9" cy="12" r="2.6" class="cg-on"/><circle cx="15" cy="12" r="2.6" class="cg-on"/><path d="M12 4v3M12 17v3" class="cg-line"/>',
};
const mouse = (part) => `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="7" class="cg-body"/>${ICONS[part]}<path d="M12 3v8M5 11h14" class="cg-line"/></svg>`;
const touch = (part) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[part]}</svg>`;

const MOUSE_ITEMS = [['left', '왼쪽 드래그', '회전'], ['wheel', '휠 스크롤', '확대, 축소'], ['right', '오른쪽 드래그', '이동']];
const TOUCH_ITEMS = [['one', '한 손가락으로 끌기', '회전'], ['pinch', '두 손가락 벌리기', '확대, 축소'], ['two', '두 손가락으로 끌기', '이동']];

/**
 * 3D 화면이 다 열린 뒤 오른쪽 아래에 조작 방법을 잠깐 띄운다. 화면이 보이는 동안 duration이 지나면 사라지고,
 * 닫기 버튼으로 바로 닫을 수 있다. 마우스를 올리고 있는 동안은 사라지지 않는다.
 */
export function showControlsGuide({ host = document.body, right = '24px', bottom = '24px', duration = 3000 } = {}) {
  document.querySelector('.controls-guide')?.remove();
  const touchFirst = isTouchFirst();
  const items = touchFirst ? TOUCH_ITEMS : MOUSE_ITEMS;
  const card = document.createElement('aside');
  card.className = 'controls-guide';
  card.setAttribute('role', 'note');
  card.setAttribute('aria-label', '3D 조작 방법');
  // 페이지 전체가 아니라 3D 칸(host) 안에 띄울 때는 그 칸 기준으로 자리를 잡는다.
  if (host !== document.body) card.classList.add('cg-in-host');
  card.style.setProperty('--cg-right', right);
  card.style.setProperty('--cg-bottom', bottom);
  card.innerHTML = `<div class="cg-head"><strong>3D 조작 방법</strong><button type="button" class="cg-close" aria-label="조작 방법 닫기">×</button></div>
    <ul>${items.map(([part, action, result]) => `<li>${touchFirst ? touch(part) : mouse(part)}<b>${action}</b><span>${result}</span></li>`).join('')}</ul>
    ${touchFirst ? '' : '<p>트랙패드는 두 손가락으로 끌어 회전, 오므리거나 벌려 확대합니다.</p>'}`;
  host.append(card);
  let timer = 0, hovering = false;
  // 숨은 iframe 안에서는 세지 않는다. 화면에 보일 때부터 duration을 센다.
  const arm = () => { clearTimeout(timer); if (!hovering && innerWidth > 0 && innerHeight > 0 && !document.hidden) timer = setTimeout(close, duration); };
  function close() {
    clearTimeout(timer); removeEventListener('resize', arm); document.removeEventListener('visibilitychange', arm);
    card.classList.add('cg-leaving'); setTimeout(() => card.remove(), 250);
  }
  card.querySelector('.cg-close').onclick = close;
  card.addEventListener('pointerenter', () => { hovering = true; clearTimeout(timer); });
  card.addEventListener('pointerleave', () => { hovering = false; arm(); });
  addEventListener('resize', arm);
  document.addEventListener('visibilitychange', arm);
  arm();
  return { close, element: card };
}
