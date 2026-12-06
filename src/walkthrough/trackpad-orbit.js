// 트랙패드 시점 조작(OrbitControls에 붙인다).
//   두 손가락 드래그            회전
//   Shift + 두 손가락 드래그    이동
//   두 손가락 핀치, Ctrl + 두 손가락 드래그   확대, 축소
// 마우스 휠(한 칸씩 끊기는 입력)은 지금처럼 확대, 축소로 둔다. 브라우저는 트랙패드와 마우스 휠을
// 구분해 주지 않으므로 입력 모양(옆 방향 값, 소수 값, 작은 값)으로 가르고, 한 번 트랙패드로 본
// 입력은 잠시 이어지는 동안 계속 트랙패드로 본다.

const SESSION_MS = 400;
const MAC_WHEEL_STEP = 4.000244140625;

export function installTrackpadOrbit(controls, { rotateSpeed = 1, panSpeed = 1 } = {}) {
  const element = controls.domElement;
  let trackpadUntil = 0;

  const looksLikeTrackpad = (event) => {
    if (event.deltaMode !== 0) return false;
    const x = Math.abs(event.deltaX), y = Math.abs(event.deltaY);
    if (y > 0 && y % MAC_WHEEL_STEP === 0) return false;
    if (Math.abs(event.wheelDeltaY) >= 120 && Math.abs(event.wheelDeltaY) % 120 === 0 && x === 0 && y >= 50) return false;
    return x > 0 || !Number.isInteger(y) || y < 50;
  };

  function onWheel(event) {
    if (controls.enabled === false || event.ctrlKey || event.metaKey) return; // 핀치와 Ctrl은 OrbitControls 확대, 축소
    const now = performance.now();
    if (looksLikeTrackpad(event)) trackpadUntil = now + SESSION_MS;
    else if (now > trackpadUntil) return; // 마우스 휠
    else trackpadUntil = now + SESSION_MS;
    event.preventDefault();
    event.stopImmediatePropagation();
    // 손가락이 움직인 방향으로 장면을 끄는 느낌이 되도록 스크롤 값의 반대 방향을 쓴다.
    const dx = -event.deltaX, dy = -event.deltaY;
    const height = element.clientHeight || 1;
    if (event.shiftKey) {
      if (controls.enablePan === false) return;
      controls._pan(dx * panSpeed, dy * panSpeed);
    } else {
      if (controls.enableRotate === false) return;
      controls._rotateLeft((2 * Math.PI * dx * rotateSpeed * controls.rotateSpeed) / height);
      controls._rotateUp((2 * Math.PI * dy * rotateSpeed * controls.rotateSpeed) / height);
    }
    controls.dispatchEvent({ type: 'start' });
    controls.update();
    controls.dispatchEvent({ type: 'end' });
  }

  // OrbitControls의 휠 처리보다 먼저 받도록 capture 단계에서 듣는다.
  element.addEventListener('wheel', onWheel, { passive: false, capture: true });
  return () => element.removeEventListener('wheel', onWheel, { capture: true });
}
