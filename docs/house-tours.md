# 홈과 집들이

CORTEX는 여러 집이 추가되고, 사용자가 우리 집을 직접 추가할 수 있는 서비스를 목표로 합니다. 지금은 아크로리버파크 112A 한 곳으로 데모합니다. 그래서 홈(`/`, `/?studio=1`)은 특정 단지 소개가 아니라 서비스의 첫 페이지이고, 세 가지 주 기능(**우리 집 · 새로운 집 찾기 · 집들이**)으로 이어집니다. 화면 규칙은 [디자인 기준](design.md)에 있습니다.

## 집들이란

다른 사람이 꾸민 **실제 집**을 실제 사진으로 구경하고, 마음에 드는 테마를 도면이 다른 **우리 집**에 가져오는 기능입니다.

1. 여러 집 15곳(아파트 · 빌라 · 오피스텔, 10평대–40평대)의 사진을 봅니다. 주거형태 · 평수 · 가족 구성처럼 우리 집과 조건이 비슷한 집을 먼저 찾을 수 있습니다.
2. 집마다 CORTEX가 그 분위기를 다시 만드는 방법(컨셉 배치 + 색감 + 조명)이 붙어 있습니다.
3. **우리 집에서 3D로 보기**로 그 테마를 우리 집 평면(112A 확장형/기본형)에 꾸며 1인칭으로 걸어 봅니다.
4. **우리 집에 적용하기** 전에 방 크기 때문에 바뀌거나 빠지는 가구와 이유를 보여주고, 적용한 뒤에는 되돌릴 수 있습니다.

## 홈

오늘의집 웹 홈의 구성을 따랐습니다(큰 대표 콘텐츠 + 옆 카드, 바로가기 줄, "더보기"가 달린 섹션). 첫 화면(1440×900 기준)에 세 기능이 모두 보입니다.

1. **대표 집들이**: 인기순 상위 4곳의 실제 사진을 넘겨 보는 큰 카드.
2. **우리 집** 카드: 우리 집(168C 확장형 고정, 주소에 평면이 없으면 뷰어도 이 평면으로 시작)의 3D 단면, 방·욕실 수와 거실 면적(꾸민 컨셉이 있으면 그 이름), **우리 집 열기** · **3D로 걷기**.
3. **새로운 집 찾기** 카드: 단지 검색. 등록된 단지면 동·층 선택으로 넘어가고, 없으면 맞는 단지가 없다고 알려줍니다.
4. **바로 가기**: 우리 집 · 새로운 집 찾기 · 집들이 · 3D로 걷기 · 가구 배치 · 컨셉 추천.
5. **최근 적용한 테마**: 우리 집에 적용했던 테마 최근 4개와 **다시 적용**(아래 참고). 적용한 적이 없으면 보이지 않습니다.
6. **우리 집과 비슷한 집들이**: 주거형태 · 평수 · 방 수가 비슷한 집, 비슷한 순.
7. **새로 올라온 집들이**: 최신순 4곳.
8. **이런 공간 찾고 있나요?** / **취향으로 고르기**: 집들이 사진에서 고른 공간(거실 · 침실 · 아이방 · 홈오피스 · 반려동물 · 수납·현관)과 스타일 타일. 같은 사진은 두 번 쓰지 않습니다. 누르면 그 태그로 거른 목록이 열립니다.
9. **새로운 집 찾기**: 등록된 단지 카드(ACRO 공식 사진, 주소, **동·층 골라 보기**, 지도).

화면에는 앞으로 생길 기능을 예고하는 문구나 데모·출처를 밝히는 작은 안내 글을 두지 않습니다. 출처와 가정은 이 문서와 [창밖 풍경](window-view.md)에 적습니다.

상단 헤더는 로고, 주 메뉴 세 개(현재 위치 강조), 검색창입니다. 검색창은 집들이(제목 · 소개 · 주거형태 · 평수 · 컨셉 · 색감 · 태그)와 단지를 함께 찾고, Enter로 첫 결과를 엽니다. 공유 주소: `?tours=all`(목록), `?tours=<집들이 ID>`(상세).

## 화면 구성

**목록**
- 위쪽에 우리 집 조건(`아파트 · 34평 · 방 3`)과 평면(확장형/기본형)을 보여줍니다. 평면은 미리보기와 적용에 쓰이고, 우리 집(168C 확장형)은 바꾸지 않습니다.
- 필터는 오늘의집처럼 회색 버튼과 드롭다운입니다(휴대폰은 아래쪽 시트): **주거형태 · 평수 · 가족 구성 · 스타일 · 공간 · 컬러**. 그룹마다 하나씩 고르고, 같은 그룹의 다른 태그를 고르면 바뀝니다. 고른 태그는 칩으로 보이고 `초기화`로 지웁니다.
- **우리 집과 비슷한 집**을 켜면 비슷한 집만 남습니다. 비슷함은 주거형태가 같으면 2점, 평수대가 같으면 2점(한 단계 차이 1점), 방 수가 같으면 1점으로 계산하고 3점 이상을 비슷하다고 봅니다. 카드에는 `같은 조건: 아파트 · 30평대 · 방 3`처럼 같은 점을 적고, 4점 이상이면 사진에 `우리 집과 비슷해요`를 붙입니다.
- 정렬은 **인기순**(기본) · **최신순** · **우리 집과 비슷한 순**입니다. 인기순은 집들이마다 둔 시작값에 이 브라우저의 조회 · 3D 미리보기 · 적용 횟수를 더해 계산합니다. 시작값은 데모용이며, 서버가 생기면 모든 사용자의 기록으로 바꿉니다.

**상세**
- 화면 폭 대표 사진, 제목, 사진 작가와 게시일, 정보 상자(주거형태 · 평수 · 방 · 가족 / 스타일 · 컬러 · 우리 집과 같은 점), 소개, 이 집의 포인트 3가지.
- **집 구경**: 그 집의 실제 사진과 공간별 설명.
- **이 테마를 우리 집에**: 이 분위기를 어떤 컨셉과 색감으로 우리 집 평면에 다시 꾸몄는지, 우리 집 거실 1인칭 렌더와 3D 단면, 색감, 우리 집 평면 배치와 방별 가구 목록. **우리 집에서 3D로 보기** · **바뀌는 가구 보기**.
- 오른쪽 카드(휴대폰은 요약 한 줄과 아래 고정 버튼): 평면 선택, 판정, 그대로 · 자리 맞춤 · 바뀜 · 제외 개수, 주요 변경과 이유, **우리 집에 적용하기**.

**우리 집에서 3D로 보기**
- 우리 집 평면을 불러와 테마의 배치 · 색감 · 조명으로 꾸민 뒤 거실 1인칭으로 들어갑니다. 헤더에서 방을 옮기고(테마가 붙인 방 이름으로), 그 자리에서 **우리 집에 적용**할 수 있습니다.
- **나가기**를 누르면 미리보기 전의 우리 집 배치, 적용한 컨셉, 바닥 마감, 조명으로 그대로 돌아갑니다.

**우리 집에 적용하기**
- 테마의 기본 배치(112A 확장형에 다 놓은 모습)와 우리 집 평면을 나란히 보여주고, 자리를 옮기는 가구, 바뀌는 가구, 가져갈 수 없는 가구를 방별 이유와 함께 표시합니다(예: `피아노 방 · 세로 3.08m → 2.59m — 라운지 체어: 방이 작아져 놓을 자리가 없어요`).
- 적용하면 고른 112A 평면을 열고 배치와 색감, 바닥 마감을 바꾼 뒤 알림을 띄웁니다. 우리 집은 168C 확장형 그대로이며 알림에도 그렇게 적습니다. 알림의 **되돌리기**는 적용 전 배치로, **걸어보기**는 거실 1인칭으로 이어집니다.

**최근 적용한 테마**
- 우리 집에 적용한 테마를 최근 것부터 12개까지 이 브라우저에 기억합니다(`src/walkthrough/my-home.js`, `cortex-theme-history`). 집들이에서 가져온 테마, 컨셉 보기와 걸으면서 바꾼 테마가 모두 들어가고, 3D 미리보기는 들어가지 않습니다.
- 같은 컨셉 · 평면 · 집들이는 한 줄로 모으고, 색감을 바꾸면 그 줄의 색감이 바뀌어 맨 위로 올라옵니다.
- 우리 집 사이드바(전체 보기)에 최근 3개와 `더 보기`, 홈에 최근 4개를 보여줍니다. 카드에는 우리 집 거실 렌더, 색감 세 가지, 집들이 이름이나 컨셉, 평면, 적용한 때가 있습니다. 지금 우리 집에 적용된 테마는 `적용 중`으로 표시합니다.
- **다시 적용**은 그 평면을 열어 기억한 컨셉과 색감으로 다시 꾸미고, 알림의 **되돌리기**로 다시 적용하기 전 배치로 돌아갑니다.

## 집들이 15곳

| ID | 집 | 사진 | CORTEX 테마 |
| --- | --- | --- | --- |
| `mountain-white` | 아파트 · 33평 · 방 3 | Lisa Anna (Unsplash) | 패밀리 라운지 · 화이트 & 오크 · **전용 GLB 가구** |
| `olive-piano` | 아파트 · 24평 · 방 2 | Alex Tyson (Unsplash) | 피아노 북카페 하우스 · 그레이 & 올리브 · **전용 GLB 가구** |
| `stone-walnut` | 아파트 · 18평 · 방 1 | 용테리어 디자인 ([오늘의집](https://contents.ohou.se/projects/142083)) | 호텔식 미니멀 하우스 · 다크 스톤 & 월넛 · **전용 GLB 가구** |
| `pink-nursery` | 아파트 · 32평 · 방 3 | Lisa Anna | 키즈 플레이 하우스 · 크림 & 파스텔 · GLB 일부 |
| `river-view` | 아파트 · 45평 · 방 4 | Huy Nguyen | 패밀리 라운지 · 월넛 & 네이비 · GLB 일부 |
| `golden-dog` | 아파트 · 26평 · 방 2 | Caroline Badran | 반려동물과 사는 집 · 세이지 & 화이트 · GLB 일부 |
| `hotel-condo` | 아파트 · 28평 · 방 2 | Huy Nguyen | 호텔식 미니멀 하우스 · 그레이지 & 테라코타 · GLB 일부 |
| `mauve-gallery` | 아파트 · 19평 · 방 1 | Alex Tyson | 신혼 갤러리 라운지 · 그레이지 & 테라코타 · GLB 일부 |
| `pink-small` | 빌라 · 15평 · 원룸 | Bozica Uglesic | 신혼 갤러리 라운지 · 세이지 & 화이트 · GLB 일부 |
| `cat-gray` | 빌라 · 17평 · 원룸 | pure julia | 반려동물과 사는 집 · 그레이지 & 테라코타 · GLB 일부 |
| `oak-officetel` | 오피스텔 · 12평 · 원룸 | Aquilion Property | 재택 라이브러리 스튜디오 · 오트밀 & 라이트 오크 · GLB 일부 |
| `plant-jungle` | 빌라 · 18평 · 방 1 | Kate Darmody | 신혼 갤러리 라운지 · 세이지 & 화이트 · GLB 일부 |
| `gray-orange` | 아파트 · 21평 · 방 1 | Alexey Aladashvili | 호텔식 미니멀 하우스 · 아이보리 & 차콜 · GLB 일부 |
| `green-marble` | 아파트 · 23평 · 방 1 | Alexey Aladashvili | 재택 라이브러리 스튜디오 · 차콜 & 딥그린 · GLB 일부 |
| `terrazzo-red` | 빌라 · 25평 · 방 2 | Louis Hansel | 신혼 갤러리 라운지 · 그레이지 & 테라코타 · GLB 일부 |

2026-11-27에 위 3곳으로 줄였다가, 2026-11-29에 빠졌던 12곳을 되살렸습니다. 사진 속 가구를 GLB로 다시 만든 위 3곳은 `featured`로 표시해 집들이 목록 · 홈의 모든 정렬(인기순 · 최신순 · 비슷한 순, 태그로 거른 결과 포함)에서 맨 앞에 둡니다(`house-tours.js`의 `rank`). 나머지 12곳은 사진과 맞는 기존 GLB만 다시 쓰고(아래) 나머지는 공용 컨셉의 코드 가구입니다.

데이터는 `src/house-tours/tours.js`에 있습니다: 집 기록(`home`, 방이 따로 없는 원룸은 `rooms: 0`), 실제 사진과 공간(`photos`, 첫 장이 대표), 작가(`by`), 테마(`concept` · `palette` · `lighting`), 이야기와 태그. 주거형태 · 평수 태그는 집 기록에서 만들어 서로 어긋나지 않습니다.

### 사진과 집 정보

### 집들이 전용 가구 세트

세 집들이 모두 사진 속 가구를 IKEA 유사 제품으로 골라 GPT Astra로 만든 GLB를 씁니다. IKEA에 없는 `olive-piano`의 업라이트 피아노는 야마하 B20(공식 사양 153×58×116cm)을 보고 만들었습니다.

| 집들이 | GLB (`assets/house-tours/<ID>/`) | 바꾸는 코드 가구 |
| --- | --- | --- |
| `mountain-white` | `sofa` `rug` `short_table` `tv_shelves` `floor_stance` `wood_table` `bed` (기존 7개), `armchair` `black_chair` `monstera`, `oak_bed` `loft_bed` `black_bookcase` `oak_frame` `pendant_lamp` `small_table_lamp` (2026-11-27 추가), `small_*` 변형 (아래) | 4인 소파 · 원형 러그 · 원형 테이블 · TV장 · 플로어 조명 · 6인 식탁 · 화분 · 작은 러그 · 싱글 침대 · 로프트 침대 · 책장, 안방 킹 침대. 부클레 라운지 체어를 소파 옆에 더하고, 식탁 의자 6개는 `black_chair`(LISABO 블랙)로 둡니다. TV장 위 TV만 코드로 남아 있습니다. |
| `stone-walnut` | `orange_sofa` `black_coffee_table` `white_rug` `black_lamp` `walnut_sideboard` `dark_brown_circle_table` `metal_black_chair` `dark_brown_bed` `dark_brown_table`, `oak_brown_table` `black_wardrobe` `dark_desk` `wall_shelf` `three_picture_frames`, `small_*` 변형 (아래) | 로우 소파 · 러그 · 커피 테이블 · 낮은 수납장 · 플로어 조명 · 4인 식탁, 안방 킹 침대. 소파 끝에 원형 보조 테이블, 침대 옆에 협탁을 더합니다. 식탁(`oak_brown_table`)에 `metal_black_chair` 4개, 책상(`dark_desk`)에 같은 의자 1개를 둡니다. 게스트 침대 · 옷장 · 책상 · 화분도 GLB입니다. |
| `olive-piano` | `green_sofa` `grey_rug` `lounge_chair` `black_table` `wood_pendant` `black_upright_piano` `green_stool` (2026-11-29 추가), `small_wood_pendant` 변형 (아래) | 3인 소파 · 원형 러그 · 서가 벽면장(80cm 책장 3개) · 라운지 체어 2개 · 플로어 조명 2개 · 4인 식탁 · 싱글 침대 · 피아노 · 화분, 안방 킹 침대. 소파 앞에 블랙 커피 테이블을 더하고, 원형 식탁(`black_table`)에 블랙 의자 4개, 피아노 앞에 스툴을 둡니다. 커피 테이블 · 책장 · 플로어 조명 · 의자 · 침대 2개 · 화분 · 보조 테이블 · 협탁 · 액자는 다른 두 세트의 GLB를 그대로 씁니다(아래). |

**`small_*.glb` (기존 GLB를 고쳐 만든 것, 2026-11-27):** 새로 생성하지 않고 이미 있는 GLB의 크기나 색을 바꿔 만들었습니다. `tools/blender/make_small_variants.py`가 Blender(헤드리스)로 다시 만듭니다: `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/make_small_variants.py -- [이름 ...]`.

| 파일 | 원본 | 바꾼 것 | 쓰는 곳 |
| --- | --- | --- | --- |
| `mountain-white/small_rug.glb` | `rug.glb` | 평면 0.6배(1.02×1.44m), 4096 텍스처를 2048로 | 첫째 방 작은 러그 |
| `mountain-white/small_black_side_table.glb` | `dark_brown_circle_table.glb` | 지름 55→40cm, 블랙 스테인 | 소파·라운지 체어 옆 사이드 테이블(+코드 램프) |
| `mountain-white/small_white_nightstand.glb` | `dark_brown_table.glb` | 46×63→42×56cm, 화이트 스테인 | 침대 옆 협탁(+코드 램프) |
| `stone-walnut/small_dark_brown_bed.glb` | `dark_brown_bed.glb` | 폭 191→151cm. 기둥·레일·살은 두께를 유지하고 가운데만 늘림 | 게스트룸 침대 |
| `stone-walnut/small_black_pendant.glb` | `black_lamp.glb` | 갓만 남기고 2.6m 천장에 코드·캐노피로 매닮 | 식탁 펜던트 |
| `mountain-white/small_oak_bed.glb` | `oak_bed.glb` | 옆으로 빠져 있던 수납 서랍을 침대 밑으로 밀어 넣음 (1.65 → 1.05m) | 첫째 방 싱글 침대 |
| `stone-walnut/small_black_wardrobe.glb` | `black_wardrobe.glb` | 열려 있던 문 2개를 닫고(가운데는 원래 문 없는 선반 칸), 회색 라미네이트를 차콜로 | 서재·드레스룸 옷장 |
| `mountain-white/small_pendant_lamp.glb` | `pendant_lamp.glb` | 150cm 코드를 줄여 2.6m 천장에서 갓 아래가 1.6m | 식탁 펜던트 |
| `stone-walnut/small_black_frame.glb` | `mountain-white/oak_frame.glb` | 오크 테를 블랙 스테인으로 | 침대 위 액자 |
| `olive-piano/small_wood_pendant.glb` | `wood_pendant.glb` | 160cm 코드를 줄여 2.6m 천장에서 갓 아래가 1.6m (2026-11-29) | 원형 식탁 위 대나무 펜던트 |

그대로 다시 쓰는 GLB(새 파일 없음): `stone-walnut` 게스트룸 협탁 = `dark_brown_table.glb`, 책상 의자 = 식탁 의자와 같은 `metal_black_chair.glb`, 화분 = `mountain-white/monstera.glb`. `olive-piano`는 커피 테이블 = `stone-walnut/black_coffee_table.glb`, 책장 3개 = `mountain-white/black_bookcase.glb`, 플로어 조명 = `stone-walnut/black_lamp.glb`, 식탁 의자 = `mountain-white/black_chair.glb`, 싱글 침대 = `mountain-white/small_oak_bed.glb`, 안방 침대 = `stone-walnut/dark_brown_bed.glb`, 화분 = `mountain-white/monstera.glb`, 보조 테이블 · 협탁 · 액자 = `small_black_side_table` · `small_white_nightstand` · `small_black_frame`. 상품 카드에 그 집들이 이름이 보이도록 kind(`op*`)만 따로 둡니다. 같은 파일은 한 번만 내려받습니다.

- `src/concepts/tour-furniture-spec.js`: 세트별 크기(`TOUR_FURNITURE_SPECS`)와 컨셉을 바꾸는 규칙(`replace` · `tweak` · `add` · `dropKeep` · `props`). `props`는 컨셉 스타일링 소품(사이드 테이블+램프, 협탁+램프, 펜던트, 액자, 벽 선반)을 세트 GLB로 바꿉니다. 램프는 `small_table_lamp.glb` 하나를 모든 테이블 위에 둡니다. 액자는 걸린 자리(`over`: 소파·침대·수납장)별로 고를 수 있어 stone-walnut은 소파 위에 `three_picture_frames`, 침대 위에 검은 액자를 겁니다. 작은 액자는 계획된 폭을 채우도록 2~3개 나란히 겁니다. 스타일링 그룹은 정적 배치 병합(`static-batches.js`)에서 빠져 있어, 다른 집들이로 바꿔도 이전 소품이 남지 않습니다. `conceptForTour(concept, tourId)`는 그 집들이일 때만 전용 세트를 돌려주고, 공용 컨셉과 다른 집들이는 그대로 둡니다.
- 식탁 · 책상과 의자는 따로 놓이는 가구입니다. 배치 계획은 의자를 포함한 세트 하나(`mwDiningSet` · `swDiningSet` · `swDeskSet` · `opDiningSet` · `opPianoSet`)로 자리를 잡고, 실제 배치에서는 `TOUR_PIECES`대로 식탁(`mwDiningTable` · `swDiningTable` · `swDesk` · `opDiningTable`)과 의자(`mwChair` · `swChair` · `opChair`)를 각각의 가구로 놓습니다. 피아노(`opPiano`)와 스툴(`opStool`)도 같은 방식이라 스툴이 건반 아래로 들어가도 겹침 경고가 나지 않습니다. 그래서 P · + 카드는 의자를 보면 의자, 식탁을 보면 식탁 상품만 보여 주고, 의자만 옮기거나 돌리거나 뺄 수 있습니다. 의자는 식탁 · 책상 아래로 들어가도 겹침 경고가 나지 않습니다(`layout.js`의 `chair` · `table`). 코드 가구 세트(`dining6` · `dining4` · `dining2` · `deskSet` · `deskWide` · `deskPro` · `kidsTable` · `dresser` · `loftBed`의 의자)도 `furniture-spec.js`의 `PIECES`로 같은 방식으로 나뉩니다.
- mountain-white 로프트 침대(`loft_bed.glb`)는 코드 벙커 침대와 달리 긴 변이 가로(2.07m)라서 `tweak`으로 동쪽을 보게 돌려, 뒷면을 둘째 방 서쪽 벽에 붙이고 북서쪽 모서리(문 반대편)에 벽에서 2cm 띄워 놓습니다(기본형은 서쪽 벽이 4.5cm 기울어 6cm). 하부 책상의 무릎 공간에는 `TOUR_PIECES.mwLoftBed`로 블랙 의자(`mwChair`) 하나를 따로 놓습니다.
- **되살린 12곳의 GLB 재사용 (`REUSED`):** 사진에 같은 종류 · 비슷한 색의 가구가 보이면 위 세 세트의 GLB를 그 집들이 전용 kind로 다시 씁니다(예: `pink-small`의 `psSofa` = `mwSofa`의 GLB). 이름은 그 집들이 팔레트(`세이지 화이트 · 패브릭 소파`)로, 상품 카드는 원래 가구의 상품(`reuses` → `furniture-products.js`의 `productKind`)으로 보여 줍니다. 스타일링 소품(보조 테이블 · 협탁 · 액자)도 같은 GLB를 쓰고 이름만 그 팔레트로 바꿉니다. 들어가지 않는 GLB는 원래 코드 가구(후보 · 평면 변형 · 선택 여부 유지)로 돌아가서, 어느 평면에서도 가구 수가 줄지 않습니다(단위 테스트가 비교). 모델의 킹 침대는 그대로 둡니다.

  | 집들이 | GLB로 바꾼 가구 | 소품 |
  | --- | --- | --- |
  | `pink-nursery` | 화분(몬스테라) · 작은 러그(베이지) · 라운지 체어(부클레) | 화이트 협탁 · 오크 액자 |
  | `river-view` | 4인 소파 → 패브릭 소파 · 화분 · 플로어 조명(물푸레/화이트) · 책장(블랙) | 다크 브라운 보조 테이블 · 협탁 · 블랙 액자 |
  | `golden-dog` | 화분 · 원형 테이블 → 오크 타원 테이블 | 블랙 보조 테이블+화이트 램프 · 화이트 협탁 · 오크 액자 |
  | `hotel-condo` | 로우 소파 → 패브릭 소파 · 게스트 침대(다크 브라운) · 플로어 조명 · 화분 | 다크 브라운 협탁 · 블랙 액자 |
  | `mauve-gallery` | 소파 · 블랙 커피 테이블 · 그레이 러그 · 화분 · 책장(블랙) | 블랙 액자 |
  | `pink-small` | 소파 · 오크 타원 테이블 · 베이지 러그 · 플로어 조명 · 화분 | 화이트 협탁 · 오크 액자 |
  | `cat-gray` | 화분 | 화이트 협탁 · 오크 액자 |
  | `oak-officetel` | 싱글 침대 · 베이지 러그 · 소파 · 오크 타원 테이블 · 플로어 조명 · 화분 | 화이트 협탁 · 오크 액자 |
  | `plant-jungle` | 화분 · 그레이 러그 · 블랙 플로어 조명 · 책장(블랙) | 다크 브라운 협탁 · 블랙 액자 |
  | `gray-orange` | 소파 · 화이트 장모 러그 · 화분 · 블랙 플로어 조명 · 월넛 수납장 · 책상과 의자 | 다크 브라운 보조 테이블 · 협탁 · 블랙 액자 |
  | `green-marble` | 서가 벽면장 → 블랙 책장 3개 · 책장 · 블랙 플로어 조명 · 화분 | 블랙 보조 테이블 · 다크 브라운 협탁 · 블랙 액자 |
  | `terrazzo-red` | 화분 · 4인 식탁 → 블랙 원형 식탁과 의자(확장형, 기본형은 코드 식탁) | 블랙 액자 |

  우리 집 **인테리어 → 가구** 목록에는 같은 GLB를 쓰는 kind를 하나만 보여 줍니다(`tour-furniture.js`의 `tourCatalogKind`: 그 GLB를 처음 쓰는 kind, 예: 몬스테라는 `mwPlant` 하나). 집들이마다의 kind(`opPlant`, `psSofa` 등)는 그대로 남아 각 집들이 배치 · 이름 · 저장에 쓰입니다.
  사진과 색 · 모양이 맞는 GLB가 없는 가구(아기 침대 · 텐트 · 캣타워 · 화장대 · 넓은 책상, 패턴 타일이나 오렌지 테이블 같은 포인트 가구, 흰 돔 · 종이 펜던트 등)는 코드 가구로 둡니다.
- olive-piano는 사진처럼 소파 바로 앞(약 33cm)에 커피 테이블을 두고, 거실 라운지 체어만 `tweak`의 `opLoungeChair:Living front`(방별 보정)로 서가에서 95cm 떼어 테이블 건너편에서 소파를 보게 합니다. 피아노 방의 라운지 체어는 공용 컨셉 자리(서쪽 벽) 그대로입니다.
- `src/concepts/tour-furniture.js`: GLB를 읽어 바닥 중심으로 맞춥니다(원본 크기 · PBR 재질 유지). 예전 내보내기는 조립 루트나 부품 접두사(`SOFA_`, `TVR_`, `STBL_`, `TVC_`, `TPL_`, `RDT_`, `BED_`)로 가구만 고르고, 새 GLB는 파일 전체를 씁니다. 모든 세트를 시작할 때 한 번 읽고, 실패하면 파일명과 원인을 표시합니다.
- 벽 · 바닥은 팔레트가 바꿉니다. `white-oak`(하얀 벽 · 라이트 오크 마루), `stone-walnut`(짙은 스톤 그레이 벽 · 월넛 마루), `gray-olive`(쿨 그레이 벽 · 라이트 오크 마루). olive-piano 사진의 벽은 무늬 없는 밝은 쿨 그레이인데 기존 벽지에 맞는 색이 없어(그레이지는 웜톤, 더스티 블루는 파란 기) 인테리어 마감에 `실크 · 쿨 그레이`(`wp-silk-cool-gray`, `#bfc3c6`)를 새로 만들고 같은 색을 팔레트 벽 색으로 씁니다. 실내 낮 조명이 따뜻해서 화면에서는 사진보다 조금 따뜻하게 보이므로, 같은 밝기의 회색 중 살짝 푸른 쪽을 골랐습니다. 월넛 마루는 보기 설정의 **마감 → 월넛**(오크 결을 어둡게 칠한 것)이며, 적용을 되돌리면 원래 벽 · 마감으로 돌아갑니다. 인테리어 탭의 마감(페인트 · 타일)은 사용자가 직접 바꾸는 별도 기능이라 집들이 적용이 건드리지 않습니다.
- 확장형은 세트 가구를 모두 배치합니다. 기본형 주방은 세 세트의 식탁(olive-piano는 지름 105cm 원형)이 들어가지 않아 제외 사유를 표시하며, 코드 식탁으로 몰래 바꾸지 않습니다. olive-piano의 책상 세트는 공용 컨셉에서도 두 평면 모두 자리가 없어 빠지므로 코드 가구가 남지 않습니다.
- GLB를 다시 만들면 크기가 바뀐 만큼 spec의 `w` · `d` · `h`를 고치고(단위 테스트가 0.2mm까지 비교), 미리보기를 다시 렌더합니다: `node tools/house-tours/render-tours.mjs mountain-white stone-walnut olive-piano`. 검증: `node --test tests/tour-furniture.test.js`, `PLAYWRIGHT_CHANNEL=chrome npx playwright test tests/tour-furniture.browser.js`.
- GLB 원본 크기: `white_rug` 54MB(85만 삼각형), `orange_sofa` 17MB, `black_lamp` 22MB, `green_sofa` 29MB, `grey_rug` 24MB처럼 형상이 무거운 파일이 있어 첫 로딩이 그만큼 늘어납니다. 필요하면 Blender에서 Decimate로 줄일 수 있습니다.

- `mountain-white` · `olive-piano` 사진은 [Unsplash 라이선스](https://unsplash.com/license) 사진입니다. 상업적 사용이 가능하고 허락이 필요 없습니다. Unsplash 이미지 주소로 불러오고, 상세에 작가를 링크로 표시합니다. 한 집들이의 사진은 한 작가가 같은 집에서 찍은 묶음(같은 업로드)에서 골랐습니다. 대부분 부동산 촬영입니다.
- **예외:** `stone-walnut`은 수업 시연용으로 오늘의집 집들이 글(용테리어 디자인)의 사진을 씁니다. 저작권은 올린 사용자와 오늘의집에 있습니다. 레포에 복사하지 않고 오늘의집 이미지 주소(`image.ohousecdn.com`)에서 불러오며, 상세에 `사진 용테리어 디자인 · 오늘의집`과 원글 링크를 표시합니다(`tour.source`, 사진의 `src` · `page`). 공개 사이트에 배포하기 전에는 허락을 받거나 사진을 바꿔야 합니다.
- 평수 · 방 수 · 가족 구성은 사진에 맞춰 정한 **시연용 예시**입니다(화면에는 적지 않습니다). `stone-walnut`의 18평 · 방 1 · 1인 가구는 원글에 적힌 값입니다. 사용자가 집들이를 올리는 기능이 생기면 그 기록으로 바뀝니다.
- 우리 집 조건(`MY_HOME`)은 112A를 공급 112㎡(약 34평), 방 3으로 읽은 값입니다. 단지 공식 평면 자료로 확인해야 합니다.

## 테마를 우리 집에 맞추는 방식

컨셉 배치는 좌표가 아니라 방 경계 기준 규칙이라, 테마를 기준 평면(112A 확장형)과 우리 집 평면에 각각 계획한 뒤 가구마다 비교합니다(`src/house-tours/fit.js`). 스튜디오가 실제로 적용할 때와 같은 플래너와 경고 기준을 씁니다.

| 결과 | 뜻 |
| --- | --- |
| 그대로 | 같은 가구가 같은 자리에 놓여요. |
| 자리 맞춤 | 같은 규칙으로 놓지만 방 크기가 달라 자리만 옮겨요. |
| 바뀜 | 방이 작아 더 작은 가구로 바꾸거나(4인 → 3인 소파), 넓어서 컨셉 원래 가구로 돌아가요(2인 → 4인 식탁). |
| 제외 | 겹침 · 방 경계 · 문 개방 범위 · 60cm 여유를 지키는 자리가 없어 가져가지 못해요. 소품이면 판정에 영향을 주지 않아요. |

## 테마 미리보기 이미지

상세의 **이 테마를 우리 집에** 이미지는 CORTEX 3D 모델 렌더링입니다(`assets/house-tours/<ID>/<평면>-living.webp`, `<평면>-overview.webp`). 우리 집 평면을 바꾸면 그 평면의 렌더로 바뀝니다. 홈 **우리 집** 카드는 `assets/house-tours/_home/<평면>.webp`, 집들이가 쓰지 않는 컨셉(키즈 플레이 · 신혼 갤러리 · 재택 스튜디오 · 반려동물 · 홈트)의 **최근 적용한 테마** 카드는 `assets/house-tours/_concepts/<컨셉>-<평면>.webp`입니다. 테마나 시점, 창밖을 바꾸면 개발 서버를 켠 상태에서 다시 만듭니다.

```bash
node tools/house-tours/render-tours.mjs              # 15곳 × 두 평면, 컨셉, 우리 집 이미지
node tools/house-tours/render-tours.mjs olive-piano  # 하나만
node tools/house-tours/render-tours.mjs concepts     # 집들이가 쓰지 않는 컨셉만
node tools/house-tours/render-tours.mjs homes        # 우리 집 이미지만
```

렌더는 1.35m 높이에서 수평으로 찍습니다. 테마에는 스타일링 소품(액자 · 커튼 · 조명 · 선반, `src/concepts/dressing.js`)과 색감별 벽 색이 함께 들어가고, 창밖은 조명을 따르는 실제 사진입니다(낮·해질녘 한강과 도심, 밤 한강 야경, [창밖 풍경](window-view.md)). 시점은 `window.__tours.look(방, [x, z, 보는 x, 보는 z, 낮춤])`으로 미리 확인할 수 있습니다.

## 연결한 코드

- `src/house-tours/`: 데이터(`tours.js`), 맞춤 계산(`fit.js`), 홈(`home.js`, `home.css`), 집들이 화면(`house-tours.js`, `house-tours.css`), 최근 적용한 테마 카드(`theme-history.js`), 공통 DOM·아이콘·사진(`ui.js`), 디자인 토큰·헤더·스튜디오 색(`theme.css`).
- `src/concepts/`: 컨셉 8개, 스타일링 소품, 컨셉 패널의 적용 · 스냅숏 · 복원 API(집들이가 사용). 적용과 색감 변경은 최근 적용한 테마에 기록됩니다.
- `src/walkthrough/studio.js`: 상단 메뉴, 로고로 홈 돌아가기, `loadVariant` · `goHome` 훅, 한국어 단계 표시. `src/walkthrough/my-home.js`: 우리 집(168C 확장형 고정)과 최근 적용한 테마 기록. `src/walkthrough/main.js`: 렌더용 수평 시점. `src/walkthrough/location.js`: 조명을 따르는 창밖 사진.
- `index.html`, `src/walkthrough/style.css`: Pretendard(jsDelivr) 글꼴, 페이지 제목.
- 테스트: `tests/house-tours.test.js`(사진 · 집 기록 · 태그 · 비슷한 집 · 맞춤 계산 · 이유 문장 · 테마 기록), `tests/house-tours.browser.js`(홈 · 헤더 · 검색, 목록 · 드롭다운 · 비슷한 집 · 세 가지 정렬, 상세 · 적용 시트, 우리 집 3D 미리보기 후 원래 배치 복원, 적용 · 되돌리기, 최근 적용한 테마 · 다시 적용, 휴대폰). 홈에서 사이드바를 숨기므로 기존 브라우저 테스트의 `#select-building` 클릭은 `#hero-building`(홈 단지 카드의 **동·층 골라 보기**)으로 바꿨고, 단지 사진은 `#location-hero img.official-photo`로 찾습니다.
