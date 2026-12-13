# 휴대폰·태블릿 공간 체험 (터치 조작)

PC와 같은 공간 뷰어(5173)를 휴대폰·태블릿에서도 1인칭으로 걸어볼 수 있습니다. 별도 페이지가 아니라 같은 주소에서 입력 방식만 바뀌며, 모델·치수·문·마감·조명·화질 설정과 스튜디오(`?studio=1`)를 그대로 사용합니다.

## 실기기에서 열기

Mac과 휴대폰을 같은 Wi-Fi에 연결하고 저장소 루트에서 실행합니다.

```bash
npm run dev:mobile
```

터미널에 표시되는 `Network: http://<Mac의 IP>:5173/` 주소를 휴대폰 브라우저에서 엽니다. 기본 화면은 Studio이며 `?studio=1`도 동일합니다. 아래 단독 뷰어 조작은 `?studio=0`을 붙여 확인합니다. macOS가 node의 수신 연결 허용을 물으면 허용해야 합니다. `dev:mobile`은 개발 서버를 같은 네트워크의 다른 기기에 공개하므로 신뢰할 수 있는 네트워크에서만 사용합니다. 기존 `npm run dev`는 지금처럼 127.0.0.1에만 열립니다.

원격 서버에서 개발 서버를 실행하는 경우 SSH 포트 전달은 PC에만 적용되므로, 휴대폰이 접속할 수 있는 주소가 따로 필요합니다. `npm run build` 결과(`dist/`)를 정적 HTTP(S) 서버에 올려도 같은 터치 조작이 동작합니다.

PC에서 터치 조작을 미리 보려면 주소에 `?input=touch`를 붙입니다. 마우스로 방향키와 시선을 끌어 조작할 수 있습니다. `?input=mouse`는 터치 기기에서도 기존 마우스 잠금 방식을 사용합니다.

## 조작

**공간에 들어가기**를 손가락으로 누르면 터치 조작, 마우스로 누르면 기존 PC 조작(마우스 잠금)으로 시작합니다. 터치와 마우스를 함께 쓰는 노트북·태블릿에서는 시작 버튼을 누른 입력으로 정합니다. Pointer Lock을 지원하지 않는 브라우저도 터치 조작으로 시작합니다.

| 위치 | 동작 |
| --- | --- |
| 왼쪽 아래 방향키 | 위로 밀면 앞으로, 아래는 뒤로, 좌우는 옆으로 걷습니다. 미는 만큼 빨라지며 끝까지 밀면 PC의 W 키와 같은 1.20 m/s입니다. 가운데 12%는 무시해 손가락을 올려두기만 해서는 움직이지 않습니다. |
| 방향키 주변 | 왼쪽 아래 영역 어디든 엄지를 대면 방향키가 엄지 아래로 옮겨와 그 자리에서 시작합니다. 손을 떼면 즉시 멈추고 제자리로 돌아갑니다. |
| 그 밖의 화면 (오른손) | 끌어서 둘러봅니다. 오른쪽으로 밀면 오른쪽으로 돌고 아래로 밀면 아래를 봅니다. 화면 짧은 변만큼 밀면 약 138° 돕니다. 위아래 각도 제한은 PC와 같습니다. |
| 두 손 동시 | 왼손으로 걸으면서 오른손으로 방향을 바꿀 수 있습니다. |
| 오른쪽 아래 버튼 | 화면 가운데 점이 2.2m 안의 문을 향하면 "가운데 침실 문 열기"처럼 표시됩니다. 누르면 여닫힙니다. |
| 화면 탭 | 짧게 탭한 위치의 가까운 문을 여닫습니다. 끌기와 구분하기 위해 10px·0.35초 안의 터치만 탭으로 봅니다. |
| 오른쪽 위 | **둘러보기 종료**로 설정 패널에 돌아갑니다. 전체 화면 버튼은 지원하는 브라우저(Android Chrome, iPad Safari 등)에만 표시되며 iPhone Safari에는 없습니다. |

키보드를 연결한 태블릿에서는 터치 조작 중에도 WASD·E가 동작하고 Esc로 종료합니다. 다른 앱으로 전환하거나 시스템 제스처로 터치가 취소되면 방향키 입력을 즉시 해제합니다. 스튜디오의 **이곳에서 둘러보기**도 같은 조작을 사용하며, 걷는 동안 헤더를 숨기고 3D 화면을 전체로 넓힙니다.

## 구조와 기존 코드와의 경계

모바일 입력은 `src/mobile/`에만 둡니다. 이동 속도·충돌·문·렌더링은 PC와 같은 코드를 공유하므로 미터 스케일과 충돌 기준이 같습니다.

| 파일 | 역할 |
| --- | --- |
| `src/mobile/touch-input.js` | DOM 없는 계산: 방향키 입력과 dead zone, 시선 감도와 상하 제한, 탭 판정 |
| `src/mobile/touch-walk-controls.js` | `TouchWalkControls`. PointerLockControls와 같은 형태(`lock()`/`unlock()`, `isLocked`, `lock`·`unlock`·`change` 이벤트)로 터치 레이어·멀티터치·입력 방식 판별을 담당 |
| `src/mobile/touch-walk.css` | 터치 레이어, 터치 보행 중 화면 배치, 터치 기기용 패널 안내, 가로 휴대폰 패널. 터치 보행 상태나 터치 기기 조건에서만 적용 |
| `src/mobile/device-profile.js` | 터치 기기 판별(`isTouchDevice`), 집들이 GLB 세트(`tourAssetSet`: `mobile`/`full`, `?assets=`), 화질 기본값(`defaultQuality`, `initialQuality`: 터치 `light`, 노트북 `balanced`, `?quality=` 우선). 2026-12-13 |

기존 파일의 연결 지점은 다음과 같습니다.

- `src/walkthrough/main.js`: `TouchWalkControls` 생성, 시작 버튼과 스튜디오 방 이동에서 입력 방식 선택(`startWalking`), 이동 루프에 방향키 입력 합산(`movementVector`가 키보드와 합친 값도 보행 속도로 제한), 문 버튼 표시(`setAction`), 해제 시 두 조작 모두 해제(`release`). 테스트 상태에 `touchWalking`, `touchInput`, `yaw`, `pitch`를 추가했습니다.
  - iPhone Safari에는 Pointer Lock API(`document.exitPointerLock`)가 없습니다. 뷰어는 모델을 불러오기 전과 창 포커스를 잃을 때마다 `controls.unlock()`을 호출하는데, 이 호출이 예외를 내 로딩이 중단됐습니다. 이 브라우저에서는 `unlock()`을 아무 동작도 하지 않게 했습니다.
  - 불러오기에 실패하면 안내 문구 뒤에 실패 단계와 원인을 `(원인: …)`으로 표시합니다. 휴대폰에는 콘솔이 없어서 원인을 확인할 방법이 필요합니다.
- `src/walkthrough/studio.js`: 기기에 맞는 조작 안내 문구.
- `index.html`: 터치 기기에서 키보드 안내 대신 보이는 안내 한 줄.
- `package.json`: `dev:mobile` 스크립트.

## 검증

```bash
npm test
npx playwright test tests/mobile-walkthrough.browser.js
```

- 단위 검사 19개(기존 11 + 터치 계산 8): 방향과 dead zone, 아날로그 세기, 끝까지 민 방향키가 1.20 m/s이고 키보드와 겹쳐도 더 빨라지지 않는지, 시선 회전량·상하 제한, 탭 판정.
- 브라우저 검사 5개, Chromium 터치 에뮬레이션에 CDP로 실제 터치 이벤트를 보냈습니다.
  - iPhone Safari 조건(Pointer Lock API 제거): 뷰어 로딩, 터치 이동, 포커스 해제·종료·평면 전환, 스튜디오 방 둘러보기가 예외 없이 동작함. 수정 전 코드에서는 iPhone 15 Pro와 같은 `exitPointerLock is not a function` 오류로 실패하는 것을 확인했습니다.
  - 휴대폰 세로 390×844: 방향키 전진과 손 뗀 뒤 정지, 방향키 옮겨 시작, 터치 취소 시 해제, 시선 회전량과 상하 제한, 두 손가락 동시 조작, 탭과 끌기 구분, 문 버튼과 문 탭으로 여닫기, 종료 후 패널 복귀.
  - 휴대폰 가로 844×390: 패널의 시작 버튼이 스크롤 없이 보이고, 방향키·문 버튼·상단 버튼·방 이름이 서로 겹치거나 화면 밖으로 나가지 않음.
  - 태블릿 1180×820 스튜디오: 방 둘러보기 시 전체 화면 터치 조작, 종료 후 스튜디오 화면 복귀.
  - PC: 마우스 클릭은 기존 마우스 잠금 경로를 사용하고 터치 레이어가 나타나지 않음. `?input=touch`에서 마우스로 방향키·시선 조작.
- 실제 iPhone·Android 기기, Safari, 실기기 FPS는 아직 확인하지 않았습니다. 소프트웨어 WebGL(SwiftShader) 결과는 실기기 성능을 뜻하지 않습니다.

## iPad에서 노트북과 같은 기능 (2026-12-13)

키보드 · 마우스 없이 터치만 쓰는 iPad(Safari, 가로 1180×820 · 세로 820×1180)에서도 노트북 기능을 모두 쓸 수 있게 했습니다. 노트북 화면과 조작은 바뀌지 않습니다. 터치 기기 판별은 `src/mobile/device-profile.js`의 `(hover: none) and (pointer: coarse)`이며, `src/concepts/concepts.css`의 터치 규칙과 같은 조건입니다. 키보드 · 트랙패드를 연결한 iPad는 이 조건에 맞지 않아 노트북처럼 동작합니다.

| 노트북 | iPad (터치) | 코드 |
| --- | --- | --- |
| 걷는 중 가구를 보고 **P** → 상품 카드(가격 · 판매처 · 판매 사이트) | 가구를 바라보면 십자선 아래에 **가구 정보 보기** 버튼이 나타나고, 누르면 같은 카드가 열립니다. 터치 레이어 안의 버튼이라 화면 탭(문 여닫기)과 겹치지 않습니다. 카드의 **닫고 둘러보기 계속**으로 다시 걷습니다. | `furniture-info.js`(`openTarget`, `onHint`), `touch-walk-controls.js`(`setInfo`, `.touch-info`) |
| 개요 · 꾸미기 3D에서 가구에 마우스를 올리면 **+** 상품 태그 | 가구를 **탭**하면 + 태그가 나타나고, +를 탭하면 상품 카드와 판매 사이트 링크가 열립니다. 짧고 움직임 없는 한 손가락 탭(10px · 0.35초)만 태그를 띄우고, 끌기(궤도 회전)와 두 손가락 핀치는 그대로입니다. | `furniture-hover.js` |
| 가벽을 **Shift**를 누른 채 그리면 15° 단위 자유 각도 | 가벽 세우기 옵션의 **자유 각도 (15° 단위)** 체크박스 | `interior-studio.js` |
| 가구 선택 후 **방향키** 5cm, **Shift+방향키** 1cm | 가구 선택 카드의 **← ↑ ↓ →** 버튼(5cm)과 **1cm** 스위치 | `interior-studio.js`(`nudgeButtons`) |
| 키 안내(P, M, Esc, 숫자 · C) | 터치 기기에서는 키 이름을 숨깁니다. 키 이름은 `<kbd>`이고 `concepts.css`의 터치 규칙이 숨깁니다. | `concepts.css`, `minimap.js`, `furniture-info.js` |
| 3D와 2D 평면을 나란히 | 세로 820px에서는 사이드바 옆에 3D(위)와 평면(아래)을 쌓아 3D 뷰가 약 314px → 570px 폭이 됩니다(개요 · 꾸미기 · 인테리어). 가로 iPad(1180px), 휴대폰(650px 이하), 노트북 배치는 그대로입니다. | `studio.css`, `interior.css` |
| 인테리어 가구 탭에서 휠 확대 | 가구 위에 첫 손가락을 대고 두 번째 손가락으로 핀치해도 확대됩니다. 가구 끌기가 OrbitControls 전체를 끄던 것을 회전 · 팬만 잠그게 바꿔, 두 번째 손가락이 오면 끌기를 끝내고 핀치로 넘깁니다. | `interior-studio.js` |

**LAN 주소의 해시 검사:** iPad는 `http://<Mac IP>:5173`으로 열기 때문에 보안 컨텍스트가 아니어서 `crypto.subtle`이 없습니다(127.0.0.1에는 있음). 그래서 베이크 조명(UV 해시), CC0 카탈로그 가구, 생성 가구 GLB의 SHA-256 검사가 실패해 조명이 대체 조명으로 바뀌고 등록 가구가 보이지 않았습니다. 이제 `src/walkthrough/sha256.js`의 `sha256Hex`가 `crypto.subtle`이 있으면 그것을, 없으면 같은 결과의 순수 JS SHA-256(FIPS 180-4, 새 의존성 없음)을 씁니다.

견적서 인쇄(`#ix-print`가 미리보기 iframe의 `print()` 호출)와 CSV 내려받기(blob 링크의 `download`)는 터치 에뮬레이션에서 탭으로 동작함을 확인했습니다. 다만 iPadOS Safari가 iframe의 `print()`로 견적서만 인쇄하는지(페이지 전체가 아니라), CSV를 파일 앱에 저장하는 화면이 뜨는지는 **실제 iPad에서만** 확인할 수 있습니다.

## iPad 속도

터치 기기는 두 가지를 다르게 시작합니다. 노트북은 지금과 같습니다.

- **집들이 GLB:** 텍스처를 512px · JPEG로 줄인 `<이름>.mobile.glb`를 불러옵니다(메시는 원본과 같아 치수 동일). 만드는 법과 형식 선택 이유는 [홈과 집들이](house-tours.md)의 "iPad · 휴대폰용 모바일 GLB 세트"에 있습니다.
- **화질 기본값 `가벼움`:** 픽셀 비율 1, 주변광 차폐(AO) 끔. 주소의 `?quality=`나 사용자가 **화면 품질**에서 고른 값이 우선하며, 고르면 주소에 남아 새로고침해도 유지됩니다. 지도 웹(`apps/web`의 `buildViewerUrl`)은 뷰어 주소에 늘 `quality=balanced`를 썼는데, 이제 같은 기기 판별로 터치 기기에는 `light`, 노트북에는 지금처럼 `balanced`를 씁니다.
- 시험용 주소: `?assets=mobile` / `?assets=full`(집들이 GLB 세트), `?quality=light|balanced|high|ultra`.

측정: Chrome(Playwright, SwiftShader), 개발 서버, 캐시 끔, 1180×820, 기본 평면(168C 확장형)에서 `window.__concepts.apply('hotel-minimal','greige-terracotta',{tour:'hotel-condo'})`를 부른 때부터 `applied.tour === 'hotel-condo'`까지. 네트워크는 CDP로 100 Mbps · 지연 5ms를 에뮬레이션했습니다. GPU 메모리는 텍스처마다 가로 × 세로 × 4바이트(RGBA8) × 4/3(밉맵)로 어림했습니다(JPEG도 GPU에서는 같은 RGBA8입니다).

| | 변경 전 (노트북 · iPad 같음) | 변경 후 iPad | 변경 후 노트북 |
| --- | --- | --- | --- |
| GLB 파일 | 18개 · 69.9MB | 18개 · 25.9MB | 18개 · 69.9MB |
| 내장 텍스처 | 247장 PNG · 47.6MB · 최대 1024px | 246장 JPEG + 1장 PNG · 3.6MB · 최대 512px | 변경 전과 같음 |
| 텍스처 GPU 메모리(어림) | 약 795MB | 약 254MB | 약 795MB |
| 100 Mbps에서 내려받기만(계산) | 5.6초 | 2.1초 | 5.6초 |
| 적용 완료까지(측정) | 6.2초 | 2.5초 | 6.2초 |
| 화질 | 균형(픽셀 비율 ≤1.25, 걷기 AO) | 가벼움(픽셀 비율 1, AO 끔) | 균형 |
| 첫 화면(개발 서버, 집들이 적용 전) | 389 요청 · 24.8MB | 391 요청 · 24.9MB | 391 요청 · 24.9MB |

첫 화면에서 늘어난 2개는 새 모듈 `device-profile.js` · `sha256.js`이고, 모바일 GLB 사본을 가리키는 요청은 노트북 · iPad 모두 첫 화면에 없습니다(iPad는 집들이를 적용할 때 사본마다 주소 모듈 1개 + 파일을 받습니다).

실제 iPad의 디코딩 · GPU 업로드 시간과 FPS는 측정하지 않았습니다(이 환경에는 소프트웨어 WebGL만 있습니다). 남은 25.9MB는 대부분 형상이라 더 줄이려면 형상 압축(예: meshopt)이 다음 단계입니다.

## iPad 검증

```bash
npm test
npx playwright test tests/tablet-touch.browser.js tests/tablet-assets.browser.js tests/sha256-insecure.browser.js
```

- `tests/sha256.test.js`: FIPS 180-2 벡터(빈 문자열, abc, 448 · 896비트, a 백만 개), 0~200바이트 전 길이를 node:crypto와 비교, 뷰(offset) 처리, `crypto.subtle`이 없을 때 카탈로그 · 생성 가구 해시 검사.
- `tests/sha256-insecure.browser.js`: `crypto.subtle`을 지운 페이지에서 베이크 조명이 `ready`가 되고 CC0 가구 4개가 모두 검사를 통과.
- `tests/device-profile.test.js`, `tests/tour-mobile-glb.test.js`, `tests/optimize-glb.test.js`: 기기 판별 · 화질 기본값 · 지도 웹 주소, 모바일 사본 68개의 메시 · 재질 동일성과 텍스처 형식 · 크기, 세트 가구 크기.
- `tests/tablet-assets.browser.js`(iPad · 노트북 에뮬레이션): 터치 기기는 `.mobile.glb`만, 노트북은 원본만 받고 모바일 사본을 가리키는 요청이 하나도 없음, 화질 기본값과 올리기, `?assets=` · `?quality=` 우선.
- `tests/tablet-touch.browser.js`(Chromium `hasTouch`, CDP 터치): 가구 정보 버튼, 키 안내 숨김, 탭 태그와 카드 · 판매 링크, 끌기 궤도 회전, 2D 평면 터치 끌기, 자유 각도 가벽, 미세 이동, 가구 위 핀치 확대와 터치 · 마우스 가구 끌기, 견적 인쇄 · CSV, 세로 820×1180 배치(개요 · 꾸미기 · 인테리어)와 가로 배치 유지, 노트북 키 안내 유지.
- WebKit(Safari 엔진)과 실제 iPad에서는 확인하지 못했습니다. 위 테스트는 모두 Chromium 터치 에뮬레이션입니다.

## 한계와 다음 단계

- 모바일 GPU에서 끊기면 **시점 · 화질 설정 → 화면 품질 → 가벼움**을 선택합니다. 2026-12-13부터 터치 기기는 처음부터 가벼움으로 시작합니다(노트북은 그대로 균형).
- 자이로·VR, 시선 감도 설정 화면은 없습니다. 감도는 `touch-input.js`의 `LOOK_RADIANS_PER_SHORT_SIDE`입니다.
- 패널 화면에서 두 손가락으로 페이지를 확대한 채 시작하면 터치 컨트롤 위치가 어긋날 수 있습니다. 원래 크기로 되돌린 뒤 시작합니다.
- 서비스 앱(`apps/web`)의 "공간 이동은 PC에서 지원" 안내와 해당 검사는 이번 범위에서 바꾸지 않았습니다.
