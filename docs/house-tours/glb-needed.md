# 집들이 가구의 GLB (이케아 제품 기준)

집들이 테마에 놓이는 가구는 모두 GLB 모델입니다(2026-12-07). 아래 두 표는 이케아 제품을 보고 새로 만든 GLB와 그 제품입니다. 코드로 만든 간단한 가구는 집들이에 더 이상 놓이지 않고, 집들이가 아닌 일반 컨셉에서만 씁니다.

- 제품 주소·크기·가격은 2026-12-07에 이케아 사이트에서 확인한 값입니다. 가격은 달라질 수 있습니다.
- 이케아 한국(`ikea.com/kr`)에서 파는 제품만 골랐습니다. 반려동물 가구 두 가지(`catTower`, `petBed`)는 이케아 한국이 팔지 않아 미국 이케아 페이지를 적고 "한국 미판매"라고 표시했습니다.
- 상품 카드(`public/furniture-products.yaml`)에 같은 제품을 넣어 두었습니다.
- 새로 놓일 가구에 GLB가 없으면 `tests/tour-layouts.test.js`가 그 kind를 알려 줍니다. 그때는 이 문서에 1번 표처럼 한 줄을 다시 적고 GLB를 받아 넣습니다.

## 1. '창밖이 액자가 되는 집' 사진의 가구 (2026-12-07 완료)

사진에 있는 가구 중 기존 GLB가 없던 세 가지입니다. 임시로 놓던 코드 가구를 지우고 GLB로 바꿨습니다(`set: 'mountain-white'`). 원형 식탁은 블랙 의자 GLB(`mwChair`) 4개와 함께 세트(`mwRoundDiningSet`)로 놓이고, 되살린 집들이(아기 방은 핑크, 호텔 같은 침실, 하얀 가구에 핑크 한 스푼)는 이 세트의 자기 사본을 씁니다.

| GLB 파일 (`assets/house-tours/mountain-white/`) | kind | 가구 | 크기 (가로×깊이×높이 m) | 이케아 제품 |
| --- | --- | --- | --- | --- |
| `round_oak_table.glb` | `mwRoundTable` | 원형 원목 식탁 | 1.05 × 1.05 × 0.74 | [LISABO 리사보 테이블, 물푸레무늬목, 105 cm](https://www.ikea.com/kr/ko/p/lisabo-table-ash-veneer-60416497/) |
| `black_console.glb` | `mwConsole` | 블랙 선반 콘솔 | 1.00 × 0.36 × 0.93 | [VITTSJÖ 빗셰 선반유닛, 블랙브라운/유리, 100x93 cm](https://www.ikea.com/kr/ko/p/vittsjoe-shelving-unit-black-brown-glass-20305806/) |
| `window_chair.glb` | `mwWindowChair` | 창가 옐로 벨벳 암체어 | 0.71 × 0.66 × 0.73 | [HERRÅKRA 헤로크라 암체어, 디세뢰드 다크옐로](https://www.ikea.com/kr/ko/p/herrakra-armchair-diseroed-dark-yellow-10535544/) |

## 2. GLB로 바꾼 기본 가구 (2026-12-07 완료)

집들이에 남아 있던 기본 가구 22개는 받은 GLB로 모두 바꿨습니다. 파일은 `assets/house-tours/common/`에 있고, 어느 집들이에서든 같은 kind(`cm…`, `tour-furniture-spec.js`의 `COMMON_GLB`)를 함께 씁니다. 크기는 GLB의 실제 크기(제품 치수)로 등록했습니다. 집들이가 아닌 일반 컨셉은 기존 코드 가구를 그대로 씁니다.

| GLB 파일 | 가구 | 기본 가구 → GLB kind | 크기 (가로×깊이×높이 m) | 이케아 제품 |
| --- | --- | --- | --- | --- |
| `loveseat.glb` | 2인 소파 | `loveseat` → `cmLoveseat` | 1.47 × 0.79 × 0.77 | [SALTMYRAN 살트뮈란 2인용소파, 외레뤼드 그레이베이지](https://www.ikea.com/kr/ko/p/saltmyran-2-seat-sofa-oereryd-grey-beige-40618528/) |
| `sofalow.glb` | 모듈 로우 소파 | `sofaLow` → `cmSofaLow` | 1.98 × 0.99 × 0.83 | [SÖDERHAMN 쇠데르함 3인용소파, 비아르프 베이지/브라운](https://www.ikea.com/kr/ko/p/soederhamn-3-seat-sofa-viarp-beige-brown-s29305699/) |
| `playmat_185x78x3.glb` | 놀이 매트 | `playMat` → `cmPlayMat` | 1.85 × 0.78 × 0.03 | [PLUFSIG 플루프시그 접이식놀이매트, 블루/그린, 78x185 cm](https://www.ikea.com/kr/ko/p/plufsig-folding-gym-mat-blue-green-50620880/) |
| `toyshelf.glb` | 교구장 | `toyShelf` → `cmToyShelf` | 0.99 × 0.44 × 0.56 | [TROFAST 트로파스트 수납콤비네이션+수납함, 화이트/화이트, 99x44x56 cm](https://www.ikea.com/kr/ko/p/trofast-storage-combination-with-boxes-white-white-s59584528/) |
| `teepee.glb` | 놀이 텐트 | `teepee` → `cmTeepee` | 1.20 × 1.20 × 1.64 | [HÖVLIG 회블리그 놀이텐트, 레드브라운](https://www.ikea.com/kr/ko/p/hoevlig-childrens-tent-red-brown-30641708/) |
| `playtable_77x55x48.glb` | 유아 테이블 | `playTable` → `cmPlayTable` | 0.77 × 0.55 × 0.48 | [MAMMUT 맘무트 어린이테이블, 실내외겸용 화이트, 77x55 cm](https://www.ikea.com/kr/ko/p/mammut-childrens-table-in-outdoor-white-70365176/) |
| `kid_chair_blue.glb` | 유아 의자 (블루) | `kidsChairBlue` → `cmKidsChairBlue` | 0.39 × 0.36 × 0.67 | [MAMMUT 맘무트 어린이의자, 실내외겸용/라이트블루](https://www.ikea.com/kr/ko/p/mammut-childrens-chair-in-outdoor-light-blue-60581982/) |
| `kid_chair_pink.glb` | 유아 의자 (핑크) | `kidsChairPink` → `cmKidsChairPink` | 0.39 × 0.36 × 0.67 | [MAMMUT 맘무트 어린이의자, 실내외겸용, 화이트](https://www.ikea.com/kr/ko/p/mammut-childrens-chair-in-outdoor-white-90365364/) |
| `crib.glb` | 아기 침대 | `crib` → `cmCrib` | 0.66 × 1.24 × 0.80 | [GULLIVER 굴리베르 유아용침대, 화이트, 60x120 cm](https://www.ikea.com/kr/ko/p/gulliver-cot-white-30371952/) |
| `dining_table_140x78x74.glb` | 4인 식탁 | `diningTable4` → `cmDiningTable4` | 1.40 × 0.78 × 0.74 | [LISABO 리사보 테이블, 물푸레무늬목, 140x78 cm](https://www.ikea.com/kr/ko/p/lisabo-table-ash-veneer-80365717/) |
| `round_table_80cm.glb` | 2인 원형 식탁 | `roundTable2` → `cmRoundTable2` | 0.80 × 0.80 × 0.75 | [GRÖTÅN 그뢰톤 테이블, 소나무/브라운스테인, 80 cm](https://www.ikea.com/kr/ko/p/groetan-table-pine-brown-stained-30617567/) |
| `side_chair.glb` | 다이닝 의자 | `sideChair` → `cmSideChair` | 0.46 × 0.51 × 0.80 | [LISABO 리사보 의자, 물푸레나무](https://www.ikea.com/kr/ko/p/lisabo-chair-ash-80457236/) |
| `study_desk.glb` | 책상 | `studyDesk` → `cmStudyDesk` | 1.05 × 0.50 × 0.75 | [MICKE 미케 책상, 화이트, 105x50 cm](https://www.ikea.com/kr/ko/p/micke-desk-white-80354276/) |
| `desk_double.glb` | 2인 책상 | `deskDouble` → `cmDeskDouble` | 2.00 × 0.60 × 0.73 | [LAGKAPTEN 락캅텐 / ALEX 알렉스 책상, 화이트, 200x60 cm](https://www.ikea.com/kr/ko/p/lagkapten-alex-desk-white-s69521696/) |
| `desk_dual.glb` | 재택 데스크 | `deskDual` → `cmDeskDual` | 1.60 × 0.80 × 0.75 | [TROTTEN 트로텐 책상, 화이트, 160x80 cm](https://www.ikea.com/kr/ko/p/trotten-desk-white-s59621922/) |
| `office_chair.glb` | 사무용 의자 | `officeChair` → `cmOfficeChair` | 0.67 × 0.67 × 0.90 | [LOBERGET 로베리에트 / MALSKÄR 말셰르 회전의자, 화이트](https://www.ikea.com/kr/ko/p/loberget-malskaer-swivel-chair-white-s59445467/) |
| `vanity_dresser.glb` | 화장대 | `vanityDresser` → `cmVanityDresser` | 1.00 × 0.50 × 1.59 | [HEMNES 헴네스 거울화장대, 화이트, 100x50 cm](https://www.ikea.com/kr/ko/p/hemnes-dressing-table-white-10355670/) |
| `vanity_stool.glb` | 화장대 스툴 | `vanityStool` → `cmVanityStool` | 0.42 × 0.48 × 0.45 | [KYRRE 쉬레 스툴, 자작나무](https://www.ikea.com/kr/ko/p/kyrre-stool-birch-80420040/) |
| `floor_mirror.glb` | 전신 거울 | `floorMirror` → `cmFloorMirror` | 0.48 × 0.53 × 1.60 | [KNAPPER 크나페르 전신거울, 화이트, 48x160 cm](https://www.ikea.com/kr/ko/p/knapper-standing-mirror-white-80396243/) |
| `rug_small.glb` | 작은 러그 | `rugSmall` → `cmRugSmall` | 1.50 × 0.80 × 0.013 | [LOHALS 로할스 평직러그, 내추럴, 80x150 cm](https://www.ikea.com/kr/ko/p/lohals-rug-flatwoven-natural-00307482/) |
| `cat_tower.glb` | 캣타워 | `catTower` → `cmCatTower` | 0.36 × 0.42 × 0.53 | [UTSÅDD cat house on legs, rattan](https://www.ikea.com/us/en/p/utsadd-cat-house-on-legs-rattan-90570883/) |
| `petbed.glb` | 반려동물 쿠션 | `petBed` → `cmPetBed` | 0.65 × 0.65 × 0.15 | [UTSÅDD pet bed, light gray, M](https://www.ikea.com/us/en/p/utsadd-pet-bed-light-gray-50570583/) |

- 식탁·책상·화장대·유아 테이블은 의자와 한 세트로 자리를 잡습니다(`cmDining4`, `cmDining2`, `cmDeskSet`, `cmDeskWide`, `cmDeskPro`, `cmKidsTable`, `cmDresser`, 의자 위치는 `TOUR_PIECES`).
- 아기 침대 · 놀이 매트 · 작은 러그 GLB는 긴 쪽이 기본 가구와 90° 달라서, 바꿀 때 방향을 90° 돌려 같은 자리를 차지하게 합니다(`QUARTER_TURNED`). 놀이 매트는 한 장이 185 × 78 cm라 '아기 방은 핑크' 거실에 두 장을 나란히 놓았습니다.
- `catTower`는 이케아에 캣타워가 없어 다리 달린 캣하우스(높이 53 cm)입니다. `cat_tower.glb`(삼각형 151만 개, 43MB) · `petbed.glb`(94만 개, 41MB) · `rug_small.glb`(55만 개, 43MB)는 형상이 무거워 그 가구가 있는 집들이의 첫 로딩이 길어집니다.
- 공용 GLB를 다시 만들면 `TOUR_FURNITURE_SPECS`의 `w`·`d`·`h`를 새 크기로 고칩니다(단위 테스트가 0.2 mm까지 비교). 새 공용 GLB를 추가할 때는 `TOUR_FURNITURE_SPECS`(`set: 'common'`, `baseKind`) · `TOUR_MODELS` · `COMMON_GLB` · 상품 카드(`public/furniture-products.yaml`)에 한 줄씩 넣습니다.
