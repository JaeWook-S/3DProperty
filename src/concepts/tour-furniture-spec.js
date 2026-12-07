// Furniture sets made for one 집들이: the GLBs in assets/house-tours/<tour>/ and how they
// replace the kit pieces of that tour's concept. A set only applies to its own tour, so the
// shared concepts (and every other 집들이 that uses them) keep the kit furniture.
//
// Bounds are the supplied GLBs in meters after removing any photography floor (w = local X,
// d = local Z, front = +Z). The TV footprint includes the TV on the console. A *Set kind is a
// table or desk with its chairs: the planner lays it out as one footprint (chairs included) and
// staging places its pieces (TOUR_PIECES) as separate items.
const L = 'Living front', K = 'Kitchen', W = 'Bedroom west', C = 'Bedroom center', M = 'Master bedroom';

export const TOUR_FURNITURE_SPECS = {
  // 창밖이 액자가 되는 집 (mountain-white)
  mwSofa: { set: 'mountain-white', title: '화이트 오크 - 패브릭 소파', label: '소파', w: 2.33, d: 1.03, h: 0.8635, seats: 3, baseKind: 'sofa3' },
  mwRug: { set: 'mountain-white', title: '화이트 오크 - 사각 러그', label: '', w: 1.7, d: 2.4, h: 0.01, flat: true, baseKind: 'rugRect' },
  mwCoffeeTable: { set: 'mountain-white', title: '화이트 오크 - 타원 테이블', label: '테이블', w: 1.1, d: 0.68, h: 0.35, baseKind: 'coffeeRound' },
  mwTvConsole: { set: 'mountain-white', title: '화이트 오크 - TV장과 TV', label: 'TV', w: 1.788, d: 0.42, h: 1.407, baseKind: 'tvConsole' },
  mwFloorLamp: { set: 'mountain-white', title: '화이트 오크 - 플로어 조명', label: '조명', w: 0.6446, d: 0.4947, h: 1.2015, decor: true, baseKind: 'floorLamp' },
  mwDiningSet: { set: 'mountain-white', title: '화이트 오크 - 원목 식탁과 블랙 의자', label: '식탁', w: 2.2, d: 1.39, h: 0.8, dining: 6, baseKind: 'dining6' },
  mwDiningTable: { set: 'mountain-white', title: '화이트 오크 - 원목 식탁', label: '식탁', w: 2.2, d: 1.0, h: 0.74, table: true },
  mwChair: { set: 'mountain-white', title: '화이트 오크 - 블랙 다이닝 의자', label: '의자', w: 0.46, d: 0.51, h: 0.8, chair: true },
  mwBed: { set: 'mountain-white', title: '화이트 오크 - 패브릭 침대', label: '침대', w: 1.94, d: 2.1, h: 1, sleeps: 2, baseKind: 'queenBed' },
  mwArmchair: { set: 'mountain-white', title: '화이트 오크 - 부클레 라운지 체어', label: '체어', w: 0.7, d: 0.79, h: 0.71, seats: 1, baseKind: 'armchair' },
  mwPlant: { set: 'mountain-white', title: '화이트 오크 - 몬스테라 화분', label: '화분', w: 0.6991, d: 0.3506, h: 0.9001, decor: true, baseKind: 'plant' },
  // Made from GLBs above by tools/blender/make_small_variants.py (small_*.glb).
  mwSmallRug: { set: 'mountain-white', title: '화이트 오크 - 작은 러그', label: '', w: 1.02, d: 1.44, h: 0.01, flat: true, baseKind: 'rugSmall' },
  mwSingleBed: { set: 'mountain-white', title: '화이트 오크 - 오크 수납 싱글 침대', label: '싱글', w: 1.05, d: 2.09, h: 1.0, sleeps: 1, baseKind: 'singleBed' },
  mwLoftBed: { set: 'mountain-white', title: '화이트 오크 - 로프트 침대와 하부 책상', label: '벙커', w: 2.07, d: 1.04, h: 1.82, sleeps: 1, desks: 1, table: true, baseKind: 'loftBed' },
  mwBookcase: { set: 'mountain-white', title: '화이트 오크 - 블랙 오크 책장', label: '책장', w: 0.8, d: 0.28, h: 2.02, storage: true, baseKind: 'bookshelf' },
  // Made from IKEA products for the photos' pieces (2026-12-07; docs/house-tours/glb-needed.md):
  // the LISABO round table, the VITTSJÖ shelf console and the HERRÅKRA armchair.
  mwRoundTable: { set: 'mountain-white', title: '화이트 오크 - 원형 원목 식탁', label: '식탁', w: 1.05, d: 1.05, h: 0.74, table: true },
  mwRoundDiningSet: { set: 'mountain-white', title: '화이트 오크 - 원형 식탁과 블랙 의자', label: '식탁', w: 1.05, d: 1.83, h: 0.8, dining: 4, baseKind: 'dining4' },
  mwConsole: { set: 'mountain-white', title: '화이트 오크 - 블랙 선반 콘솔', label: '콘솔', w: 1.0, d: 0.36, h: 0.93, storage: true, baseKind: 'sideboard' },
  mwWindowChair: { set: 'mountain-white', title: '화이트 오크 - 옐로 벨벳 암체어', label: '체어', w: 0.71, d: 0.66, h: 0.73, seats: 1, baseKind: 'armchair' },
  // 호텔 같은 고급스러움, 1인 가구의 13평 (stone-walnut)
  swSofa: { set: 'stone-walnut', title: '다크 스톤 - 코냑 가죽 소파', label: '소파', w: 2.04, d: 0.89, h: 0.788, seats: 3, baseKind: 'sofaLow' },
  swRug: { set: 'stone-walnut', title: '다크 스톤 - 화이트 장모 러그', label: '', w: 1.33, d: 1.95, h: 0.029, flat: true, baseKind: 'rugRect' },
  swCoffeeTable: { set: 'stone-walnut', title: '다크 스톤 - 블랙 커피 테이블', label: '테이블', w: 1.18, d: 0.78, h: 0.45, baseKind: 'coffeeRect' },
  swSideTable: { set: 'stone-walnut', title: '다크 스톤 - 원형 보조 테이블', label: '보조', w: 0.55, d: 0.55, h: 0.48, baseKind: 'coffeeRound' },
  swSideboard: { set: 'stone-walnut', title: '다크 스톤 - 월넛 수납장', label: '수납장', w: 1.764, d: 0.482, h: 0.661, storage: true, baseKind: 'sideboard' },
  swFloorLamp: { set: 'stone-walnut', title: '다크 스톤 - 블랙 플로어 조명', label: '조명', w: 0.69, d: 0.44, h: 1.63, decor: true, baseKind: 'floorLamp' },
  swDiningSet: { set: 'stone-walnut', title: '다크 스톤 - 월넛 식탁과 메탈 의자', label: '식탁', w: 1.4, d: 1.85, h: 0.8591, dining: 4, baseKind: 'dining4' },
  swDiningTable: { set: 'stone-walnut', title: '다크 스톤 - 월넛 식탁', label: '식탁', w: 1.4, d: 0.85, h: 0.75, table: true },
  swChair: { set: 'stone-walnut', title: '다크 스톤 - 블랙 메탈 의자', label: '의자', w: 0.56, d: 0.61, h: 0.8591, chair: true },
  swBed: { set: 'stone-walnut', title: '다크 스톤 - 다크 브라운 침대', label: '침대', w: 1.91, d: 2.07, h: 1.12, sleeps: 2, baseKind: 'queenBed' },
  swNightstand: { set: 'stone-walnut', title: '다크 스톤 - 다크 브라운 협탁', label: '협탁', w: 0.46, d: 0.36, h: 0.63 },
  swWardrobe: { set: 'stone-walnut', title: '다크 스톤 - 차콜 옷장', label: '옷장', w: 2.5076, d: 0.6121, h: 2.012, storage: true, baseKind: 'wardrobe2' },
  swGuestBed: { set: 'stone-walnut', title: '다크 스톤 - 다크 브라운 침대 (게스트룸)', label: '침대', w: 1.51, d: 2.07, h: 1.12, sleeps: 2, baseKind: 'queenBed' },
  swDeskSet: { set: 'stone-walnut', title: '다크 스톤 - 다크 우드 책상과 메탈 의자', label: '책상', w: 1.05, d: 0.985, h: 0.8591, desks: 1, baseKind: 'deskSet' },
  swDesk: { set: 'stone-walnut', title: '다크 스톤 - 다크 우드 책상', label: '책상', w: 1.05, d: 0.5, h: 0.75, table: true },
  swLoungeChair: { set: 'stone-walnut', title: '다크 스톤 - 블랙 가죽 라운지 체어', label: '체어', w: 0.68, d: 0.82, h: 1, seats: 1, baseKind: 'armchair', reuses: 'opLoungeChair', only168c: true },
  swPlant: { set: 'stone-walnut', title: '다크 스톤 - 몬스테라 화분', label: '화분', w: 0.6991, d: 0.3506, h: 0.9001, decor: true, baseKind: 'plant' },
  // 올리브 소파 옆 업라이트 피아노, 음악이 흐르는 24평 (olive-piano). New GLBs for the sofa,
  // rug, lounge chair, round table, piano and stool; the rest reuses the other sets' GLBs.
  opSofa: { set: 'olive-piano', title: '그레이 올리브 - 올리브 패브릭 소파', label: '소파', w: 1.82, d: 0.83, h: 0.7974, seats: 3, baseKind: 'sofa3' },
  opRug: { set: 'olive-piano', title: '그레이 올리브 - 그레이 평직 러그', label: '', w: 1.33, d: 1.95, h: 0.006, flat: true, baseKind: 'rugRect' },
  opCoffeeTable: { set: 'olive-piano', title: '그레이 올리브 - 블랙 커피 테이블', label: '테이블', w: 1.18, d: 0.78, h: 0.45, baseKind: 'coffeeRect' },
  opBookcase: { set: 'olive-piano', title: '그레이 올리브 - 블랙 오크 책장', label: '책장', w: 0.8, d: 0.28, h: 2.02, storage: true, baseKind: 'bookshelf' },
  opLoungeChair: { set: 'olive-piano', title: '그레이 올리브 - 블랙 가죽 라운지 체어', label: '체어', w: 0.68, d: 0.82, h: 1.0, seats: 1, baseKind: 'armchair' },
  opFloorLamp: { set: 'olive-piano', title: '그레이 올리브 - 블랙 플로어 조명', label: '조명', w: 0.69, d: 0.44, h: 1.63, decor: true, baseKind: 'floorLamp' },
  opDiningSet: { set: 'olive-piano', title: '그레이 올리브 - 블랙 원형 식탁과 의자', label: '식탁', w: 1.05, d: 1.83, h: 0.8, dining: 4, baseKind: 'dining4' },
  opDiningTable: { set: 'olive-piano', title: '그레이 올리브 - 블랙 원형 식탁', label: '식탁', w: 1.05, d: 1.05, h: 0.74, table: true },
  opChair: { set: 'olive-piano', title: '그레이 올리브 - 블랙 다이닝 의자', label: '의자', w: 0.46, d: 0.51, h: 0.8, chair: true },
  opSingleBed: { set: 'olive-piano', title: '그레이 올리브 - 오크 수납 싱글 침대', label: '싱글', w: 1.05, d: 2.09, h: 1.0, sleeps: 1, baseKind: 'singleBed' },
  opPianoSet: { set: 'olive-piano', title: '그레이 올리브 - 블랙 업라이트 피아노와 스툴', label: '피아노', w: 1.53, d: 1.15, h: 1.16, baseKind: 'piano' },
  // The stool slides under the keyboard like a chair under a table.
  opPiano: { set: 'olive-piano', title: '그레이 올리브 - 블랙 업라이트 피아노', label: '피아노', w: 1.53, d: 0.58, h: 1.16, table: true },
  opStool: { set: 'olive-piano', title: '그레이 올리브 - 그린 원목 스툴', label: '스툴', w: 0.42, d: 0.48, h: 0.45, chair: true },
  opBed: { set: 'olive-piano', title: '그레이 올리브 - 다크 브라운 침대', label: '침대', w: 1.91, d: 2.07, h: 1.12, sleeps: 2, baseKind: 'queenBed' },
  opPlant: { set: 'olive-piano', title: '그레이 올리브 - 몬스테라 화분', label: '화분', w: 0.6991, d: 0.3506, h: 0.9001, decor: true, baseKind: 'plant' },
  // 공용 GLB (assets/house-tours/common, 2026-12-07): made from IKEA products for the kit pieces
  // the 집들이 still placed as code furniture (docs/house-tours/glb-needed.md). Every 집들이
  // shares these kinds; COMMON_GLB below swaps the kit kind for them in a 집들이's concept and
  // the plain concepts keep the kit. Sizes are the GLBs' own (the products' sizes).
  cmLoveseat: { set: 'common', title: '공용 - 그레이 2인 소파', label: '소파', w: 1.47, d: 0.79, h: 0.77, seats: 2, baseKind: 'loveseat' },
  cmSofaLow: { set: 'common', title: '공용 - 라이트 그레이 3인 소파', label: '소파', w: 1.9807, d: 0.9901, h: 0.83, seats: 3, baseKind: 'sofaLow' },
  cmPlayMat: { set: 'common', title: '공용 - 접이식 놀이 매트', label: '매트', w: 0.78, d: 1.85, h: 0.03, flat: true, play: true, baseKind: 'playMat' },
  cmToyShelf: { set: 'common', title: '공용 - 화이트 교구장', label: '교구장', w: 0.99, d: 0.44, h: 0.56, storage: true, play: true, baseKind: 'toyShelf' },
  cmTeepee: { set: 'common', title: '공용 - 놀이 텐트', label: '텐트', w: 1.2, d: 1.2, h: 1.64, play: true, baseKind: 'teepee' },
  cmCrib: { set: 'common', title: '공용 - 화이트 아기 침대', label: '아기침대', w: 1.24, d: 0.66, h: 0.8, infant: 1, baseKind: 'crib' },
  cmCatTower: { set: 'common', title: '공용 - 라탄 캣하우스', label: '캣하우스', w: 0.3588, d: 0.4191, h: 0.5302, pet: true, baseKind: 'catTower' },
  cmPetBed: { set: 'common', title: '공용 - 도넛 반려동물 쿠션', label: '쿠션', w: 0.6509, d: 0.6509, h: 0.1492, pet: true, baseKind: 'petBed' },
  cmFloorMirror: { set: 'common', title: '공용 - 화이트 전신 거울', label: '거울', w: 0.48, d: 0.53, h: 1.6, baseKind: 'floorMirror' },
  cmRugSmall: { set: 'common', title: '공용 - 황마 러그', label: '', w: 0.8, d: 1.5, h: 0.013, flat: true, baseKind: 'rugSmall' },
  // Tables and desks with their chairs: one plan kind each (TOUR_PIECES), staged piece by piece.
  cmDining4: { set: 'common', title: '공용 - 애쉬 4인 식탁과 의자', label: '식탁', w: 1.4, d: 1.56, h: 0.8, dining: 4, baseKind: 'dining4' },
  cmDining2: { set: 'common', title: '공용 - 원형 2인 식탁과 의자', label: '식탁', w: 1.58, d: 0.8, h: 0.8, dining: 2, baseKind: 'dining2' },
  cmDeskSet: { set: 'common', title: '공용 - 화이트 책상과 의자', label: '책상', w: 1.05, d: 0.95, h: 0.9, desks: 1, baseKind: 'deskSet' },
  cmDeskWide: { set: 'common', title: '공용 - 화이트 2인 책상과 의자', label: '책상', w: 2.0, d: 1.17, h: 0.9, desks: 2, baseKind: 'deskWide' },
  cmDeskPro: { set: 'common', title: '공용 - 화이트 재택 데스크와 의자', label: '책상', w: 1.6, d: 1.22, h: 0.9, desks: 1, baseKind: 'deskPro' },
  cmKidsTable: { set: 'common', title: '공용 - 유아 테이블과 의자', label: '유아책상', w: 0.77, d: 1.11, h: 0.67, play: true, baseKind: 'kidsTable' },
  cmDresser: { set: 'common', title: '공용 - 화이트 거울 화장대와 스툴', label: '화장대', w: 1.0, d: 0.83, h: 1.59, baseKind: 'dresser' },
  cmDiningTable4: { set: 'common', title: '공용 - 애쉬 4인 식탁', label: '식탁', w: 1.4, d: 0.78, h: 0.74, table: true, baseKind: 'diningTable4' },
  cmRoundTable2: { set: 'common', title: '공용 - 원형 2인 식탁', label: '식탁', w: 0.8, d: 0.8, h: 0.75, table: true, baseKind: 'roundTable2' },
  cmSideChair: { set: 'common', title: '공용 - 애쉬 다이닝 의자', label: '의자', w: 0.46, d: 0.51, h: 0.8, chair: true, baseKind: 'sideChair' },
  cmStudyDesk: { set: 'common', title: '공용 - 화이트 책상', label: '책상', w: 1.05, d: 0.5, h: 0.75, table: true, baseKind: 'studyDesk' },
  cmDeskDouble: { set: 'common', title: '공용 - 화이트 2인 책상', label: '책상', w: 2.0, d: 0.6, h: 0.73, table: true, baseKind: 'deskDouble' },
  cmDeskDual: { set: 'common', title: '공용 - 화이트 재택 데스크', label: '책상', w: 1.6, d: 0.8, h: 0.75, table: true, baseKind: 'deskDual' },
  cmOfficeChair: { set: 'common', title: '공용 - 화이트 회전 의자', label: '의자', w: 0.67, d: 0.67, h: 0.9, chair: true, baseKind: 'officeChair' },
  cmPlayTable: { set: 'common', title: '공용 - 화이트 유아 테이블', label: '유아책상', w: 0.77, d: 0.55, h: 0.48, table: true, baseKind: 'playTable' },
  cmKidsChairBlue: { set: 'common', title: '공용 - 블루 유아 의자', label: '의자', w: 0.39, d: 0.36, h: 0.67, chair: true, baseKind: 'kidsChairBlue' },
  cmKidsChairPink: { set: 'common', title: '공용 - 핑크 유아 의자', label: '의자', w: 0.39, d: 0.36, h: 0.67, chair: true, baseKind: 'kidsChairPink' },
  cmVanityDresser: { set: 'common', title: '공용 - 화이트 거울 화장대', label: '화장대', w: 1.0, d: 0.5, h: 1.59, table: true, baseKind: 'vanityDresser' },
  cmVanityStool: { set: 'common', title: '공용 - 자작나무 스툴', label: '스툴', w: 0.42, d: 0.48, h: 0.45, chair: true, baseKind: 'vanityStool' },
};

// [kind, x, z, facing] for each piece of a *Set kind: its footprint center from the set's
// center (set front = +Z) and its turn within the set. Chairs face their table.
export const TOUR_PIECES = {
  mwDiningSet: [['mwDiningTable', 0, 0, 0], ...[-0.72, 0, 0.72].flatMap((x) => [['mwChair', x, -0.44, 0], ['mwChair', x, 0.44, Math.PI]])],
  swDiningSet: [['swDiningTable', 0, 0, 0], ...[-0.35, 0.35].flatMap((x) => [['swChair', x, -0.62, 0], ['swChair', x, 0.62, Math.PI]])],
  swDeskSet: [['swDesk', 0, -0.2425, 0], ['swChair', 0, 0.1875, Math.PI]],
  // The loft bed stays its own piece (like the kit loftBed): one chair in the knee space of its
  // lower desk (between the cubby at local x -0.49 and the end support at 0.45), tucked 11 cm
  // under the top and still inside the bed's footprint.
  mwLoftBed: [['mwLoftBed', 0, 0, 0], ['mwChair', -0.02, 0.26, Math.PI]],
  // The round oak table with two of the set's black chairs on each side (as olive-piano's round set).
  mwRoundDiningSet: [['mwRoundTable', 0, 0, 0], ...[-0.27, 0.27].flatMap((x) => [['mwChair', x, -0.66, 0], ['mwChair', x, 0.66, Math.PI]])],
  // Two chairs on each side of the 105 cm round table, seats tucked under its edge.
  opDiningSet: [['opDiningTable', 0, 0, 0], ...[-0.27, 0.27].flatMap((x) => [['opChair', x, -0.66, 0], ['opChair', x, 0.66, Math.PI]])],
  // The piano's back on the wall, the stool in front of the keyboard.
  opPianoSet: [['opPiano', 0, -0.285, 0], ['opStool', 0, 0.325, Math.PI]],
  // 공용 GLB sets, laid out like the kit sets they replace (chairs tucked 10 to 25 cm under).
  cmDining4: [['cmDiningTable4', 0, 0, 0], ...[-0.35, 0.35].flatMap((x) => [['cmSideChair', x, -0.525, 0], ['cmSideChair', x, 0.525, Math.PI]])],
  // The two chairs sit at the sides of the round table, as in the kit set.
  cmDining2: [['cmRoundTable2', 0, 0, 0], ['cmSideChair', -0.535, 0, Math.PI / 2], ['cmSideChair', 0.535, 0, -Math.PI / 2]],
  cmDeskSet: [['cmStudyDesk', 0, -0.225, 0], ['cmOfficeChair', 0, 0.14, Math.PI]],
  // Both chairs in the knee space between the desk's two drawer units.
  cmDeskWide: [['cmDeskDouble', 0, -0.285, 0], ['cmOfficeChair', -0.34, 0.25, Math.PI], ['cmOfficeChair', 0.34, 0.25, Math.PI]],
  cmDeskPro: [['cmDeskDual', 0, -0.21, 0], ['cmOfficeChair', 0, 0.275, Math.PI]],
  cmKidsTable: [['cmPlayTable', 0, 0, 0], ['cmKidsChairBlue', 0, 0.375, Math.PI], ['cmKidsChairPink', 0, -0.375, 0]],
  cmDresser: [['cmVanityDresser', 0, -0.165, 0], ['cmVanityStool', 0, 0.175, Math.PI]],
};

// Kit kind -> the shared GLB kind every 집들이 places instead (plan kinds first, then the pieces
// a concept may name on their own). The kit pieces stay for the plain concepts.
export const COMMON_GLB = {
  loveseat: 'cmLoveseat', sofaLow: 'cmSofaLow', playMat: 'cmPlayMat', toyShelf: 'cmToyShelf', teepee: 'cmTeepee', crib: 'cmCrib',
  catTower: 'cmCatTower', petBed: 'cmPetBed', floorMirror: 'cmFloorMirror', rugSmall: 'cmRugSmall',
  dining4: 'cmDining4', dining2: 'cmDining2', deskSet: 'cmDeskSet', deskWide: 'cmDeskWide', deskPro: 'cmDeskPro', kidsTable: 'cmKidsTable', dresser: 'cmDresser',
  diningTable4: 'cmDiningTable4', roundTable2: 'cmRoundTable2', sideChair: 'cmSideChair', studyDesk: 'cmStudyDesk', deskDouble: 'cmDeskDouble', deskDual: 'cmDeskDual',
  officeChair: 'cmOfficeChair', playTable: 'cmPlayTable', kidsChairBlue: 'cmKidsChairBlue', kidsChairPink: 'cmKidsChairPink', vanityDresser: 'cmVanityDresser', vanityStool: 'cmVanityStool',
};
// These GLBs run their long side along their depth where the kit piece runs it along its
// width (or the other way round): a quarter turn of the facing keeps the planned footprint.
const QUARTER_TURNED = new Set(['crib', 'playMat', 'rugSmall']);
const QUARTER = { south: 'east', east: 'south', north: 'west', west: 'north' };
// Extra spec fields for a swapped piece. The play table set is 17 cm wider and 21 cm deeper
// than the kit set: in a child's room it may stand nearer than 60 cm to the tent and shelves.
const COMMON_TWEAK = { cmKidsTable: { allowClose: true } };
/**
 * A spec with kit kinds swapped for the shared GLBs: the piece, its candidates and its plan
 * overrides. An option without a kind or facing of its own inherits them from `parent`.
 */
function shared(spec, parent = null) {
  if (!spec) return spec;
  const kit = spec.kind ?? parent?.kit, face = spec.face ?? parent?.face;
  const turned = face && QUARTER_TURNED.has(kit) ? QUARTER[face] : face;
  const out = { ...spec };
  if (spec.kind && COMMON_GLB[spec.kind]) Object.assign(out, { kind: COMMON_GLB[spec.kind] }, parent ? {} : COMMON_TWEAK[COMMON_GLB[spec.kind]]);
  if (turned && (spec.face || turned !== (parent?.turned ?? turned))) out.face = turned;
  const self = { kit, face, turned };
  if (spec.candidates) out.candidates = spec.candidates.map((candidate) => shared(candidate, self));
  if (spec.variants) out.variants = Object.fromEntries(Object.entries(spec.variants).map(([plan, override]) => [plan, shared(override, self)]));
  return out;
}

// How each set adapts its concept. `replace` swaps kit kinds for set kinds (with extra spec
// fields per set kind in `tweak`; a `kind:room` key adds fields for that room's piece only),
// `add` inserts set pieces before the item at `before` (an index from
// the end when negative), and `dropKeep` stops keeping model furniture the set replaces.
// `props` swaps styling props (src/concepts/dressing.js) for set models: the GLB stands where
// the kit prop would, and lamp props keep a kit lamp on top.
// `look`: the model's own joinery in a 집들이's colours, so two 집들이 on the same plan do not
// share doors and kitchen (src/concepts/model-tints.js LOOK_TINTS): `wood` doors, skirting and built-ins
// (168C), `frame` window and door frames (on 112A all white joinery, doors included), `kitchen`
// cabinet fronts, `kitchenTall` tall units and fridge housing, `counter` worktops and island top.
// A colour multiplies the model's texture; { color, plain: true } paints over it.
//
// 우리 집 (168C 확장형) is laid out by hand, room by room, in that plan's own metres (`plans`):
// its living room is a 5.5 × 5.6 m floor (window east at x 21.28, TV wall north at z 5.03,
// balcony door south at z 10.64, open to the dining space west) and the 112A rules leave most
// of it empty. A hand-set group stands closer than the planner's 60 cm on purpose.
export const HOME = '168c-expanded-archisketch';
const at = (kind, room, face, x, z, extra = {}) => ({ kind, room, face, x: ['at', x], z: ['at', z], allowClose: true, ...extra });
// 안방 of 우리 집 (4.8 × 4.5 m): the bed with its head on the solid north wall, a rug under its
// foot, a chair in the window corner, a low chest or vanity on the wall beside the door.
// `more`: what else the 집들이 keeps there (crib, pet bed).
const suite = ({ bed, rug = null, chair = null, chest = null, more = [] }) => {
  const size = (kind) => TOUR_FURNITURE_SPECS[kind], foot = 0.34 + size(bed).d;
  return [
    rug && at(rug, M, 'east', 16.9, foot - 0.35 + size(rug).w / 2),
    at(bed, M, 'south', 16.9, 0.34 + size(bed).d / 2),
    chair && at(chair, M, 'south', 18.8, 0.5 + size(chair).d / 2),
    chest && at(chest, M, 'north', 17.6, 4.79 - size(chest).d / 2),
    ...more,
  ].filter(Boolean);
};
// 침실 1 of 우리 집 (3.7 × 4.4 m: door in the north-east corner, window south, solid west wall),
// by what the 집들이 uses the room for.
const sizeOf = (kind) => TOUR_FURNITURE_SPECS[kind];
const room1 = {
  // A guest room: the bed with its head on the west wall, a rug at its foot, a chair by the
  // window, a desk or chest on the wall beside the door.
  guest: ({ bed, rug = null, chair = null, chest = null }) => [
    rug && at(rug, W, 'south', 2.9, 8.6),
    at(bed, W, 'east', 0.51 + sizeOf(bed).d / 2, 8.6),
    chair && at(chair, W, 'north', 3.45, 10.2),
    chest && at(chest, W, 'south', 1.6, 6.52 + sizeOf(chest).d / 2),
  ].filter(Boolean),
  // A child's or single room: the bed along the west wall (head north), the desk under the
  // window, a rug in the middle, a bookcase on the east wall.
  single: ({ bed, desk = null, rug = null, shelf = null }) => [
    rug && at(rug, W, 'south', 2.6, 8.6),
    at(bed, W, 'south', 0.51 + sizeOf(bed).w / 2, 6.52 + sizeOf(bed).d / 2),
    desk && at(desk, W, 'north', 2.3, 10.86 - sizeOf(desk).d / 2),
    shelf && at(shelf, W, 'west', 4.17 - sizeOf(shelf).d / 2, 8.3),
  ].filter(Boolean),
  // A study for two: the long desk on the west wall, bookcases on the wall beside the door, a
  // reading chair by the window.
  study: ({ desk, shelves = [], chair = null, rug = null }) => [
    rug && at(rug, W, 'south', 3.0, 8.7),
    at(desk, W, 'east', 0.51 + sizeOf(desk).d / 2, 8.7),
    ...shelves.map((kind, i) => at(kind, W, 'south', 1.0 + i * 0.84, 6.52 + sizeOf(kind).d / 2)),
    chair && at(chair, W, 'north', 3.45, 10.2),
  ].filter(Boolean),
  // A dressing room: the wardrobe on the west wall, the vanity across it, a rug between, a mirror by the door.
  dressing: ({ wardrobe, dresser, rug = null, mirror = null }) => [
    rug && at(rug, W, 'south', 2.4, 8.5),
    at(wardrobe, W, 'east', 0.51 + sizeOf(wardrobe).d / 2, 8.3),
    at(dresser, W, 'west', 4.17 - sizeOf(dresser).d / 2, 9.2),
    mirror && at(mirror, W, 'south', 1.9, 6.52 + sizeOf(mirror).d / 2),
  ].filter(Boolean),
  // A play room: the tent in the window corner, the toy shelf beside the door, the little table on the rug's edge.
  play: ({ rug, tent, shelf, table }) => [
    at(rug, W, 'south', 2.3, 8.6),
    at(tent, W, 'east', 1.15, 10.15),
    at(shelf, W, 'south', 1.3, 6.52 + sizeOf(shelf).d / 2),
    at(table, W, 'south', 3.3, 8.4),
  ],
};

const SETS = {
  'mountain-white': {
    concept: 'family-lounge',
    look: { wood: { color: '#f1efe9', plain: true }, kitchen: '#f4f2ee', kitchenTall: '#e3e0d9' },
    view168c: 'w',
    replace: { sofa4: 'mwSofa', rugRound: 'mwRug', coffeeRound: 'mwCoffeeTable', tvConsole: 'mwTvConsole', floorLamp: 'mwFloorLamp', dining6: 'mwDiningSet', plant: 'mwPlant', rugSmall: 'mwSmallRug',
      singleBed: 'mwSingleBed', loftBed: 'mwLoftBed', bookshelf: 'mwBookcase' },
    tweak: { mwCoffeeTable: { face: 'west' }, mwFloorLamp: { allowClose: true }, mwPlant: { allowClose: true }, mwSmallRug: { face: 'south' }, mwBookcase: { allowClose: true },
      // The GLB runs 2.07 m along its width, unlike the kit loft bed (long side along its depth):
      // facing east puts its back flat on the west wall, in the north-west corner clear of the
      // door, 2 cm off both walls (the editor keeps 1.5 cm). The basic plan's west wall leans
      // 4.5 cm, so there it keeps 6 cm at the foot.
      mwLoftBed: { face: 'east', x: ['min', 0.02], z: ['min', 0.02], candidates: [{ x: ['min', 0.06] }] } },
    props: { sideLamp: 'mwSideTable', nightLamp: 'mwNightstand', pendant: 'mwPendant', art: 'mwFrame' },
    // The photos: no TV. A low white sofa looks out of the window over a round oak table on a
    // shag rug, a white armchair beside the table, a black shelf console on the side wall, a
    // lamp and one chair by the window, and a round table for four in the dining space.
    layout: {
      [L]: [
        // Set from the window wall, so the sofa sits a table's length from the glass on any plan
        // and backs onto the dining space only where the room is shallow.
        { kind: 'mwRug', room: L, face: 'south', x: ['mid', 0], z: ['max', 0.35], candidates: [{ z: ['mid', 0] }] },
        { kind: 'mwSofa', room: L, face: 'south', x: ['mid', 0], z: ['max', 2.13] },
        { kind: 'mwCoffeeTable', room: L, face: 'south', x: ['mid', 0], z: ['max', 1.0], allowClose: true },
        { kind: 'mwArmchair', room: L, face: 'west', x: ['max', 0.25], z: ['max', 0.95], allowClose: true, candidates: [{ face: 'east', x: ['min', 0.6] }] },
        { kind: 'mwConsole', room: L, face: 'east', x: ['min', 0.04], z: ['max', 1.1], allowClose: true, candidates: [{ face: 'west', x: ['max', 0.04], z: ['max', 1.9] }] },
        { kind: 'mwWindowChair', room: L, face: 'north', x: ['min', 0.35], z: ['max', 0.2], allowClose: true, candidates: [{ x: ['max', 0.35] }] },
        // The lamp stands at the sofa's end on the side wall (a balcony door may take the whole
        // window wall), the plant in the corner behind the sofa.
        { kind: 'mwFloorLamp', room: L, face: 'south', optional: true, allowClose: true, x: ['max', 0.12], z: ['max', 2.3], candidates: [{ x: ['min', 0.12], z: ['max', 2.3] }, { x: ['max', 0.12], z: ['max', 0.12] }] },
        { kind: 'mwPlant', room: L, face: 'south', optional: true, allowClose: true, x: ['min', 0.1], z: ['min', 0.25], candidates: [{ x: ['max', 0.1], z: ['min', 0.25] }, { x: ['mid', 0], z: ['min', 0.1] }] },
      ],
      // In a shallow room the sofa's back is the edge of the dining space: the chairs may stand near it.
      [K]: [{ kind: 'mwRoundDiningSet', room: K, face: 'south', x: ['at', 7.92], z: ['at', 2.32], allowClose: true }],
    },
    // 우리 집: the sofa looks straight out of the big east window over the oak table and the
    // shag rug, a white armchair on each side; the brown chair and the plant make a seat in the
    // window corner, the black shelf console stands on the long wall, and the oak table for six
    // fills the dining space.
    plans: { [HOME]: {
      [L]: [
        at('mwRug', L, 'south', 18.75, 7.54),
        at('mwSofa', L, 'east', 17.55, 7.54),
        at('mwCoffeeTable', L, 'east', 18.83, 7.54),
        at('mwArmchair', L, 'south', 18.9, 6.15),
        at('mwArmchair', L, 'north', 18.9, 8.93),
        at('mwWindowChair', L, 'west', 20.45, 9.9),
        at('mwConsole', L, 'south', 16.95, 5.25),
        at('mwFloorLamp', L, 'south', 19.85, 5.5, { optional: true }),
        at('mwPlant', L, 'west', 21.05, 10.25, { optional: true }),
      ],
      [K]: [at('mwDiningSet', K, 'east', 14.85, 7.1)],
      [M]: suite({ bed: 'mwBed', rug: 'mwSmallRug', chair: 'mwArmchair', chest: 'cmDresser' }),
      [W]: room1.single({ bed: 'mwSingleBed', desk: 'cmDeskSet', rug: 'mwSmallRug', shelf: 'mwBookcase' }),
    } },
    add: [
      { before: -1, item: { kind: 'mwBed', room: M, face: 'east', x: ['min', 0.06], z: ['mid', 0] } },
    ],
    dropKeep: ['king'],
  },
  'stone-walnut': {
    concept: 'hotel-minimal',
    look: { wood: '#8a6248', frame: '#3b3a39', kitchen: '#5a5a5c', counter: '#77736f' },
    view168c: 'sw',
    light168c: 'day',
    replace: { rugRect: 'swRug', sofaLow: 'swSofa', coffeeRect: 'swCoffeeTable', sideboard: 'swSideboard', floorLamp: 'swFloorLamp', dining4: 'swDiningSet',
      queenBed: 'swGuestBed', deskSet: 'swDeskSet', plant: 'swPlant', wardrobe2: 'swWardrobe' },
    tweak: {
      swFloorLamp: { allowClose: true },
      swPlant: { allowClose: true },
    },
    // The photos: a cognac leather sofa on the side wall, a white shag rug and a black low table
    // close in front of it, a low walnut cabinet on the TV wall across, and nothing else.
    layout: {
      [L]: [
        { kind: 'swRug', room: L, face: 'south', x: ['max', 1.2], z: ['mid', 0] },
        { kind: 'swSofa', room: L, face: 'west', x: ['max', 0.04], z: ['mid', 0] },
        { kind: 'swCoffeeTable', room: L, face: 'west', x: ['max', 1.5], z: ['mid', 0], allowClose: true },
        { kind: 'swSideboard', room: L, face: 'east', x: ['min', 0.04], z: ['mid', 0] },
      ],
    },
    // 우리 집: the cognac sofa on the long wall under the three-panel print, the white rug and
    // the black table in front, two black leather lounge chairs facing it like a hotel lobby,
    // the walnut cabinet on the wall by the balcony door.
    plans: { [HOME]: {
      [L]: [
        at('swRug', L, 'east', 18.6, 6.78),
        at('swSofa', L, 'south', 18.6, 5.52),
        at('swCoffeeTable', L, 'south', 18.6, 6.78),
        at('swLoungeChair', L, 'north', 17.95, 8.1),
        at('swLoungeChair', L, 'north', 19.25, 8.1),
        at('swSideboard', L, 'north', 20.37, 10.36),
        at('swFloorLamp', L, 'south', 20.1, 5.32, { optional: true }),
        at('swPlant', L, 'west', 21.05, 9.75, { optional: true }),
      ],
      [K]: [at('swDiningSet', K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: 'swBed', rug: 'swRug', chair: 'swLoungeChair', chest: 'swSideboard' }),
      [W]: room1.guest({ bed: 'swGuestBed', rug: 'swRug', chair: 'swLoungeChair', chest: 'swDeskSet' }),
    } },
    // The photo's three-panel print hangs over the sofa; black frames over the beds.
    props: { pendant: 'swPendant', nightLamp: 'swNightstand', sideLamp: 'swSideTable', 'art:sofa': 'swTriptych', art: 'swFrame', wallShelf: 'swShelf' },
    add: [
      // The guest bed gets the same nightstand (dark_brown_table.glb) before the plant takes the corner.
      { after: 'swGuestBed', item: { kind: 'swNightstand', room: 'Bedroom west', face: 'east', x: ['min', 0.08], z: ['mid', 0], allowClose: true, candidates: [{ z: ['max', 0.06] }] } },
      { before: -1, item: { kind: 'swBed', room: M, face: 'east', x: ['min', 0.06], z: ['mid', 0] } },
      { before: -1, item: { kind: 'swNightstand', room: M, face: 'east', x: ['min', 0.08], z: ['mid', 1.24], allowClose: true, candidates: [{ z: ['mid', -1.24] }] } },
    ],
    dropKeep: ['king'],
  },
  'olive-piano': {
    concept: 'music-library',
    look: { wood: { color: '#eeede8', plain: true } },
    view168c: 'sw',
    // Both armchairs (living room and piano room) become the black leather lounge chair, and
    // both floor lamps the black lamp.
    replace: { rugRound: 'opRug', sofa3: 'opSofa', bookshelfWide: 'opBookcase', armchair: 'opLoungeChair', floorLamp: 'opFloorLamp', dining4: 'opDiningSet',
      singleBed: 'opSingleBed', plant: 'opPlant', piano: 'opPianoSet' },
    tweak: {
      opFloorLamp: { allowClose: true },
      opPlant: { allowClose: true },
    },
    props: { sideLamp: 'opSideTable', nightLamp: 'opNightstand', pendant: 'opPendant', art: 'opFrame' },
    // The photos: an olive sofa on the wall with the upright piano right beside it at the
    // window end, a long black table on a grey rug in front of the sofa, and a black lounge
    // chair and a plant by the window across. Sofa, table and rug are set from the window wall
    // so the piano stays between the sofa and the window on any plan; where that wall is too
    // short for both (112A 기본형), the piano takes the wall across, still by the window. The
    // bookcases moved to 침실 2, a reading room.
    rooms: { [L]: '피아노 거실', [C]: '독서 방' },
    layout: {
      [L]: [
        { kind: 'opRug', room: L, face: 'south', x: ['max', 1.0], z: ['max', 1.915], candidates: [{ z: ['mid', 0] }] },
        { kind: 'opSofa', room: L, face: 'west', x: ['max', 0.04], z: ['max', 1.98], allowClose: true },
        { kind: 'opPianoSet', room: L, face: 'west', x: ['max', 0.04], z: ['max', 0.25], allowClose: true, candidates: [{ face: 'east', x: ['min', 0.04], z: ['max', 0.25] }] },
        { kind: 'opCoffeeTable', room: L, face: 'west', x: ['max', 1.2], z: ['max', 2.3], allowClose: true, candidates: [{ z: ['mid', 0] }] },
        { kind: 'opLoungeChair', room: L, face: 'east', x: ['min', 0.35], z: ['max', 0.35], allowClose: true, candidates: [{ z: ['min', 0.4] }] },
        { kind: 'opPlant', room: L, face: 'south', optional: true, allowClose: true, x: ['min', 1.3], z: ['max', 0.1], candidates: [{ x: ['min', 0.1], z: ['min', 0.1] }, { x: ['mid', 0], z: ['max', 0.1] }] },
      ],
      [K]: [{ kind: 'opDiningSet', room: K, face: 'south', x: ['at', 7.92], z: ['at', 2.35] }],
      [C]: [
        { kind: 'opBookcase', room: C, face: 'east', x: ['min', 0.04], z: ['max', 0.3], allowClose: true },
        { kind: 'opBookcase', room: C, face: 'east', x: ['min', 0.04], z: ['max', 1.12], allowClose: true },
        { kind: 'opLoungeChair', room: C, face: 'west', x: ['max', 0.25], z: ['max', 0.45], allowClose: true },
        { kind: 'opFloorLamp', room: C, face: 'south', optional: true, allowClose: true, x: ['max', 0.1], z: ['min', 0.1], candidates: [{ x: ['min', 0.1], z: ['min', 0.1] }, { x: ['max', 0.1], z: ['max', 0.1] }] },
      ],
    },
    // 우리 집: the olive sofa and the upright piano side by side on the long wall, the piano at
    // the window end with a plant beside it; the black table on the grey rug, two black lounge
    // chairs across it, and the bookcases on the wall by the balcony door.
    plans: { [HOME]: {
      [L]: [
        at('opRug', L, 'east', 18.0, 6.75),
        at('opSofa', L, 'south', 18.0, 5.49),
        at('opPianoSet', L, 'south', 19.83, 5.65),
        at('opCoffeeTable', L, 'south', 18.0, 6.72),
        at('opLoungeChair', L, 'north', 17.35, 8.05),
        at('opLoungeChair', L, 'north', 18.65, 8.05),
        at('opBookcase', L, 'north', 19.95, 10.46),
        at('opBookcase', L, 'north', 20.8, 10.46),
        at('opFloorLamp', L, 'west', 21.0, 9.75, { optional: true }),
        at('opPlant', L, 'west', 21.05, 5.42, { optional: true }),
      ],
      [K]: [at('opDiningSet', K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: 'opBed', rug: 'opRug', chair: 'opLoungeChair' }),
      [W]: room1.single({ bed: 'opSingleBed', desk: 'cmDeskSet', rug: 'opRug', shelf: 'opBookcase' }),
    } },
    add: [
      { before: -1, item: { kind: 'opBed', room: M, face: 'east', x: ['min', 0.06], z: ['mid', 0] } },
    ],
    dropKeep: ['king'],
  },
};

// 집들이 back in the gallery (2026-11-29) whose photos show pieces the GLBs above already cover.
// Each reuses those GLBs as kinds of its own (titled with its palette, sold as the product of the
// GLB it reuses: `reuses`). The rest stays the shared concept's kit furniture and the model king
// bed stays. A reused GLB that does not fit falls back to the kit item it replaced: unlike the
// three sets above, the item keeps its candidates, plan variants and optional flag.
// `replace` maps kit kinds to the GLB kinds they reuse; `props` names styling parts directly.
// Layout helpers (112A frame: window south, sofa wall east, TV wall west, dining north).
// `near`: the piece may stand closer than 60 cm to its neighbours. `spots`: a lamp or plant
// that takes the first free corner of the list.
const near = { allowClose: true };
const SW = { x: ['min', 0.1], z: ['max', 0.1] }, SE = { x: ['max', 0.1], z: ['max', 0.1] }, NW = { x: ['min', 0.1], z: ['min', 0.1] }, NE = { x: ['max', 0.1], z: ['min', 0.1] };
const CORNERS = [SW, SE, NW, NE, { x: ['mid', 0], z: ['max', 0.1] }, { x: ['mid', 0], z: ['min', 0.1] }];
// The preferred corners first, then the room's other corners and wall middles.
const spots = (kind, room, [first, ...rest]) => ({ kind, room, face: 'south', optional: true, allowClose: true, ...first,
  candidates: [...rest, ...CORNERS.filter((spot) => spot !== first && !rest.includes(spot))] });
const piece = (kind, room, face, x, z, extra = {}) => ({ kind, room, face, x, z, ...extra });
// The dining table's spot is the plan's (src/concepts/coordinate-plan.js); these numbers are 112A's.
const table = (kind) => ({ kind, room: K, face: 'south', x: ['at', 7.92], z: ['at', 2.35] });
const REUSED = {
  // White and oak furniture, a beige bedroom, small framed prints. The living room is the play
  // room: a mat in the middle, the parents' loveseat and an armchair on the side wall watching
  // it, toys on the wall across. A round table for four.
  'pink-nursery': { prefix: 'pn', label: '크림 파스텔', concept: 'kids-play', bed168c: 'mwBed',
    look: { wood: { color: '#f3f1ec', plain: true }, kitchen: '#f6f3ee', kitchenTall: '#ece7de' },
    view168c: 'sw',
    // 우리 집: the living room is the play room. The parents' loveseat and armchair sit on the
    // long wall, with their table and a bookcase, and watch the two play mats; the play table
    // stands beside the mats, the toy shelf in the window corner, the tent by the balcony.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at('cmPlayMat', L, 'east', 18.3, 7.75),
        at('cmPlayMat', L, 'east', 18.3, 8.54),
        at('cmLoveseat', L, 'south', 17.95, 5.47),
        at(copy('mwCoffeeTable'), L, 'south', 17.95, 6.55),
        at(copy('mwArmchair'), L, 'south', 19.35, 5.53),
        at(copy('mwBookcase'), L, 'south', 16.75, 5.21),
        at('cmToyShelf', L, 'south', 20.6, 5.29),
        at('cmKidsTable', L, 'south', 20.05, 8.1),
        at('cmTeepee', L, 'west', 20.55, 9.85),
      ],
      [K]: [at('cmDining4', K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('mwSmallRug'), chest: 'cmDresser', more: [at('cmCrib', M, 'east', 18.55, 1.5)] }),
      [W]: room1.play({ rug: copy('mwSmallRug'), tent: 'cmTeepee', shelf: 'cmToyShelf', table: 'cmKidsTable' }),
    } }),
    replace: { plant: 'mwPlant', rugSmall: 'mwSmallRug', armchair: 'mwArmchair', bookshelf: 'mwBookcase', deskSet: 'swDeskSet' },
    props: { nightLamp: 'mwNightstand', art: 'mwFrame' },
    room3: { singleBed: 'mwSingleBed', floorLamp: 'mwFloorLamp' },
    layout: (copy) => ({
      [L]: [
        // Two folding mats side by side (each 185 × 78 cm) make the play area.
        piece('cmPlayMat', L, 'east', ['mid', 0.35], ['mid', -0.195]),
        piece('cmPlayMat', L, 'east', ['mid', 0.35], ['mid', 0.595]),
        piece('loveseat', L, 'east', ['min', 0.04], ['mid', -0.3], near),
        piece(copy('mwArmchair'), L, 'east', ['min', 0.1], ['max', 0.25], near),
        piece('toyShelf', L, 'west', ['max', 0.04], ['mid', 0], near),
        spots(copy('mwPlant'), L, [NE, SE]),
      ],
      [K]: [table(copy('mwRoundDiningSet'))],
    }) },
  // Light fabric sofas, a big plant, a white-shaded lamp; walnut and black around them. Two
  // sofas meet in a corner (one on the wall, one looking out of the window) around a black
  // low table, the TV on the wall across, and the six-seat oak table in the dining space.
  'river-view': { prefix: 'rv', label: '월넛 네이비', concept: 'family-lounge', bed168c: 'swBed',
    legacy: ['mwFloorLamp'],
    look: { wood: '#7d5a42', kitchen: '#3a3a3c', counter: '#f1e6cf' },
    view168c: 'ne',
    light168c: 'day',
    // 우리 집: two sofas meet in a corner, one looking at the TV wall and one out of the window,
    // around the black table on the grey rug; a black lounge chair closes the group on the
    // window side, and the oak table for six stands by the kitchen island.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('opRug'), L, 'east', 18.55, 7.25),
        at(copy('mwSofa'), L, 'north', 18.55, 8.75),
        at(copy('mwSofa'), L, 'east', 16.75, 7.0),
        at(copy('swCoffeeTable'), L, 'north', 18.55, 7.2),
        at(copy('opLoungeChair'), L, 'west', 20.35, 7.2),
        at(copy('mwTvConsole'), L, 'south', 18.55, 5.28),
        at(copy('swFloorLamp'), L, 'south', 20.25, 8.95, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 5.42, { optional: true }),
      ],
      [K]: [at(copy('mwDiningSet'), K, 'east', 14.85, 7.1)],
      [M]: suite({ bed: copy('swBed'), rug: copy('opRug'), chair: copy('opLoungeChair'), chest: copy('swSideboard') }),
      [W]: room1.single({ bed: copy('mwSingleBed'), desk: 'cmDeskSet', rug: copy('mwSmallRug'), shelf: copy('mwBookcase') }),
    } }),
    replace: { sofa4: 'mwSofa', plant: 'mwPlant', bookshelf: 'mwBookcase', dining6: 'mwDiningSet', singleBed: 'mwSingleBed', loftBed: 'mwLoftBed', rugSmall: 'mwSmallRug' },
    // The loft bed GLB runs along its width (see mountain-white): back on the west wall, in the corner.
    tweak: { rvLoftBed: { face: 'east', x: ['min', 0.02], z: ['min', 0.02], candidates: [{ x: ['min', 0.06] }] }, rvSmallRug: { face: 'south' } },
    props: { sideLamp: 'swSideTable', nightLamp: 'swNightstand', art: 'swFrame' },
    layout: (copy) => ({
      [L]: [
        piece(copy('opRug'), L, 'south', ['max', 1.15], ['max', 1.1], { candidates: [{ z: ['mid', 0] }] }),
        piece(copy('mwSofa'), L, 'west', ['max', 0.04], ['max', 0.9], near),
        // 70 cm off the dining space, so the table's chairs keep their room.
        piece(copy('mwSofa'), L, 'south', ['max', 1.25], ['min', 0.7], near),
        // Turned along the window where the room is too shallow for it lengthwise.
        piece(copy('swCoffeeTable'), L, 'west', ['max', 1.55], ['max', 1.1], { ...near, candidates: [{ face: 'south', z: ['max', 0.3] }] }),
        piece(copy('mwTvConsole'), L, 'east', ['min', 0.04], ['max', 1.2], near),
        // One big plant by the window; with two sofas and the TV the walls have no room for a lamp too.
        spots(copy('mwPlant'), L, [SW, NW]),
      ],
    }) },
  // A white lamp on a small black table by the sofa, plants, white and light wood. The sofa
  // stands in the room facing the TV wall, the floor behind it left open for the dog, its
  // cushion by the window.
  'golden-dog': { prefix: 'gd', label: '세이지 화이트', concept: 'pet-lounge', bed168c: 'mwBed',
    look: { kitchen: '#f4f1ea', kitchenTall: '#e6e1d6' },
    view168c: 'sw',
    // 우리 집: the soft grey sofa faces the TV over the oak table, an armchair on the side;
    // the dog's bed lies in the sun by the window.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('mwRug'), L, 'east', 18.4, 7.35),
        at('cmSofaLow', L, 'north', 18.4, 8.5),
        at(copy('mwCoffeeTable'), L, 'north', 18.4, 7.25),
        at(copy('mwTvConsole'), L, 'south', 18.4, 5.28),
        at(copy('mwArmchair'), L, 'east', 16.7, 7.3),
        at('cmPetBed', L, 'south', 20.5, 7.0),
        at(copy('mwFloorLamp'), L, 'south', 19.95, 8.85, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 5.42, { optional: true }),
      ],
      [K]: [at('cmDining4', K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('mwSmallRug'), chair: copy('mwArmchair'), more: [at('cmPetBed', M, 'south', 18.6, 3.3)] }),
      [W]: room1.study({ desk: 'cmDeskWide', shelves: [copy('mwBookcase'), copy('mwBookcase')], chair: copy('mwArmchair'), rug: copy('mwSmallRug') }),
    } }),
    replace: { plant: 'mwPlant', coffeeRound: 'mwCoffeeTable', dining4: 'swDiningSet', bookshelf: 'mwBookcase', wardrobe2: 'swWardrobe' },
    props: { sideLamp: 'mwSideTable', nightLamp: 'mwNightstand', art: 'mwFrame' },
    room3: { rugSmall: 'mwSmallRug' },
    layout: (copy) => ({
      [L]: [
        piece(copy('mwSofa'), L, 'west', ['max', 1.6], ['mid', 0], near),
        piece(copy('mwCoffeeTable'), L, 'west', ['min', 1.1], ['mid', 0], near),
        piece(copy('mwTvConsole'), L, 'east', ['min', 0.04], ['mid', 0], near),
        piece('petBed', L, 'south', ['max', 0.3], ['max', 0.3], near),
        spots(copy('mwPlant'), L, [NE, SW]),
      ],
    }) },
  // A beige sofa, a wood-framed guest bed, a white-shaded lamp and black frames. The sofa on the
  // left wall with a chair at its window end like the photo's corner sofa, a low table on the
  // rug, the TV on the wall across and the lamp in the window corner; a round table for four.
  'hotel-condo': { prefix: 'hc', label: '그레이지 테라코타', concept: 'hotel-minimal', bed168c: 'mwBed',
    look: { wood: '#6e5444', kitchen: '#8b8378' },
    view168c: 'ne',
    light168c: 'day',
    // 우리 집: a hotel lounge. The sofa faces the TV wall with an armchair on each side of
    // the black table, and the walnut cabinet stands on the wall by the balcony door.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('mwRug'), L, 'east', 18.6, 7.3),
        at(copy('mwSofa'), L, 'north', 18.6, 8.5),
        at(copy('swCoffeeTable'), L, 'north', 18.6, 7.17),
        at(copy('mwArmchair'), L, 'west', 20.4, 7.2),
        at(copy('mwArmchair'), L, 'east', 16.8, 7.2),
        at(copy('mwTvConsole'), L, 'south', 18.6, 5.28),
        at(copy('swSideboard'), L, 'north', 20.37, 10.36),
        at(copy('mwFloorLamp'), L, 'south', 20.75, 5.45, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 9.7, { optional: true }),
      ],
      [K]: [at(copy('swDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('mwRug'), chair: copy('mwArmchair'), chest: copy('swSideboard') }),
      [W]: room1.guest({ bed: copy('swGuestBed'), rug: copy('mwSmallRug'), chair: copy('mwArmchair'), chest: copy('swDeskSet') }),
    } }),
    replace: { sofaLow: 'mwSofa', queenBed: 'swGuestBed', floorLamp: 'mwFloorLamp', plant: 'mwPlant', wardrobe2: 'swWardrobe', deskSet: 'swDeskSet' },
    props: { nightLamp: 'swNightstand', art: 'swFrame' },
    room3: { rugSmall: 'mwSmallRug' },
    layout: (copy) => ({
      [L]: [
        piece(copy('mwRug'), L, 'south', ['min', 1.15], ['max', 0.7], { candidates: [{ z: ['mid', 0] }] }),
        piece(copy('mwSofa'), L, 'east', ['min', 0.04], ['max', 0.9], near),
        piece(copy('mwArmchair'), L, 'east', ['min', 0.1], ['max', 0.1], near),
        piece(copy('swCoffeeTable'), L, 'east', ['min', 1.5], ['max', 1.5], near),
        piece(copy('mwTvConsole'), L, 'west', ['max', 0.04], ['max', 1.2], near),
        spots(copy('mwFloorLamp'), L, [SE, NE]),
        spots(copy('mwPlant'), L, [NE, NW]),
      ],
      [K]: [table(copy('mwRoundDiningSet'))],
    }) },
  // A cream sofa, a black low table on a grey rug, black shelving and black frames. No TV: the
  // sofa under the pictures, two small round tables in front of it, and a reading chair beside
  // the bookcase across.
  'mauve-gallery': { prefix: 'mg', label: '그레이지 테라코타', concept: 'newlywed', bed168c: 'opBed',
    legacy: ['swCoffeeTable'],
    look: { wood: '#2e2c2c', frame: '#2e2c2c' },
    view168c: 'sw',
    light168c: 'day',
    // 우리 집: the sofa stands under the pictures between two tall black bookcases, two small
    // round tables in front of it and an armchair at each end of the rug.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('opRug'), L, 'east', 18.6, 6.85),
        at(copy('mwSofa'), L, 'south', 18.6, 5.59),
        at(copy('mwBookcase'), L, 'south', 16.95, 5.21),
        at(copy('mwBookcase'), L, 'south', 20.25, 5.21),
        at(copy('swSideTable'), L, 'south', 18.25, 6.85),
        at(copy('swSideTable'), L, 'south', 18.95, 6.85),
        at(copy('mwArmchair'), L, 'east', 16.85, 6.95),
        at(copy('mwArmchair'), L, 'west', 20.35, 6.95),
        at(copy('swFloorLamp'), L, 'north', 20.85, 10.3, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 5.42, { optional: true }),
      ],
      [K]: [at(copy('swDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('opBed'), rug: copy('opRug'), chair: copy('mwArmchair') }),
      [W]: room1.dressing({ wardrobe: copy('swWardrobe'), dresser: 'cmDresser', rug: copy('mwSmallRug'), mirror: 'cmFloorMirror' }),
    } }),
    replace: { sofa3: 'mwSofa', rugRect: 'opRug', plant: 'mwPlant', bookshelf: 'mwBookcase', dining4: 'swDiningSet', wardrobe2: 'swWardrobe', rugSmall: 'mwSmallRug' },
    props: { art: 'swFrame' },
    room3: { queenBed: 'swGuestBed', floorLamp: 'swFloorLamp' },
    layout: (copy) => ({
      [L]: [
        piece(copy('opRug'), L, 'south', ['max', 1.0], ['mid', 0]),
        piece(copy('mwSofa'), L, 'west', ['max', 0.04], ['mid', 0], near),
        piece(copy('swSideTable'), L, 'south', ['max', 1.35], ['mid', -0.3], near),
        piece(copy('swSideTable'), L, 'south', ['max', 1.35], ['mid', 0.35], near),
        piece(copy('mwBookcase'), L, 'east', ['min', 0.04], ['mid', -0.6], near),
        piece(copy('mwArmchair'), L, 'east', ['min', 0.2], ['mid', 0.7], near),
        spots(copy('mwPlant'), L, [SW, SE]),
      ],
    }) },
  // A white sofa on a pale patterned rug, a light wood table, a white bedside table. The sofa on
  // the left wall with round tables in front, the TV unit across, a chair by the window with
  // the lamp; a round wood table for four.
  'pink-small': { prefix: 'ps', label: '세이지 화이트', concept: 'newlywed', bed168c: 'mwBed',
    look: { wood: { color: '#f5f1ea', plain: true }, kitchen: '#f7f3ec', kitchenTall: '#efe6d8' },
    view168c: 'sw',
    // 우리 집: the white sofa on the long wall (the mocha wall behind it), the oak table on the
    // rug, the armchair and the lamp by the window, the TV cabinet on the wall by the balcony.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('mwRug'), L, 'east', 18.3, 6.95),
        at(copy('mwSofa'), L, 'south', 18.3, 5.59),
        at(copy('mwCoffeeTable'), L, 'south', 18.3, 6.86),
        at(copy('mwArmchair'), L, 'west', 20.3, 7.0),
        at(copy('mwTvConsole'), L, 'north', 20.37, 10.39),
        at(copy('mwFloorLamp'), L, 'south', 20.7, 5.45, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 9.0, { optional: true }),
      ],
      [K]: [at('cmDining4', K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('mwSmallRug'), chair: copy('mwArmchair'), chest: 'cmDresser' }),
      [W]: room1.dressing({ wardrobe: copy('swWardrobe'), dresser: 'cmDresser', rug: copy('mwSmallRug'), mirror: 'cmFloorMirror' }),
    } }),
    replace: { sofa3: 'mwSofa', coffeeRect: 'mwCoffeeTable', rugRect: 'mwRug', floorLamp: 'mwFloorLamp', plant: 'mwPlant', wardrobe2: 'swWardrobe', bookshelf: 'mwBookcase', rugSmall: 'mwSmallRug' },
    props: { nightLamp: 'mwNightstand', art: 'mwFrame' },
    room3: { queenBed: 'swGuestBed' },
    layout: (copy) => ({
      [L]: [
        piece(copy('mwRug'), L, 'south', ['min', 1.1], ['mid', -0.2], { candidates: [{ z: ['mid', 0] }] }),
        piece(copy('mwSofa'), L, 'east', ['min', 0.04], ['mid', -0.2], near),
        piece(copy('mwCoffeeTable'), L, 'east', ['min', 1.45], ['mid', -0.2], near),
        piece(copy('mwTvConsole'), L, 'west', ['max', 0.04], ['mid', -0.2], near),
        piece(copy('mwArmchair'), L, 'north', ['mid', 0.6], ['max', 0.3], near),
        spots(copy('mwFloorLamp'), L, [SW, SE]),
        spots(copy('mwPlant'), L, [NE, SE]),
      ],
      [K]: [table(copy('mwRoundDiningSet'))],
    }) },
  // White walls, plants, light frames. The sofa looks out of the window over a low table; the
  // cat's tower stands in the window corner with its cushion beside it. A round table.
  'cat-gray': { prefix: 'cg', label: '그레이지 테라코타', concept: 'pet-lounge', bed168c: 'mwBed',
    look: { wood: { color: '#edecea', plain: true }, kitchen: '#d9d9d7' },
    view168c: 'w',
    // 우리 집: the sofa looks out of the window over the grey rug; the cat's house and bed are
    // in the sun at the window, an armchair closes the group and two bookcases line the wall.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('opRug'), L, 'south', 18.95, 7.54),
        at(copy('mwSofa'), L, 'east', 17.6, 7.54),
        at(copy('mwCoffeeTable'), L, 'east', 18.9, 7.54),
        at(copy('mwArmchair'), L, 'north', 18.9, 9.25),
        at('cmCatTower', L, 'west', 20.95, 6.2),
        at('cmPetBed', L, 'south', 20.6, 8.6),
        at(copy('mwBookcase'), L, 'south', 17.9, 5.21),
        at(copy('mwBookcase'), L, 'south', 18.75, 5.21),
        at(copy('mwPlant'), L, 'west', 21.05, 10.25, { optional: true }),
      ],
      [K]: [at(copy('opDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('opRug'), chair: copy('mwArmchair'), more: [at('cmPetBed', M, 'south', 18.6, 3.3)] }),
      [W]: room1.study({ desk: 'cmDeskWide', shelves: [copy('mwBookcase'), copy('mwBookcase')], chair: copy('mwArmchair'), rug: copy('mwSmallRug') }),
    } }),
    replace: { plant: 'mwPlant', dining4: 'opDiningSet', bookshelf: 'mwBookcase', wardrobe2: 'swWardrobe' }, props: { nightLamp: 'mwNightstand', art: 'mwFrame' },
    room3: { rugSmall: 'mwSmallRug' },
    layout: (copy) => ({
      [L]: [
        piece(copy('opRug'), L, 'south', ['mid', 0], ['mid', 0.15]),
        piece(copy('mwSofa'), L, 'south', ['mid', 0], ['min', 0.7], near),
        piece(copy('mwCoffeeTable'), L, 'south', ['mid', 0], ['min', 2.2], near),
        piece('catTower', L, 'north', ['max', 0.12], ['max', 0.15], near),
        piece('petBed', L, 'south', ['min', 0.35], ['max', 0.35], near),
        spots(copy('mwPlant'), L, [NW, NE]),
      ],
    }) },
  // Oak everywhere: an oak-and-white bed, a beige rug, light fabric and an oak table. The sofa
  // stands in the room facing a wall of bookcases, a walkway behind it.
  'oak-officetel': { prefix: 'oo', label: '오트밀 라이트 오크', concept: 'wfh-studio', bed168c: 'mwBed',
    look: { kitchen: '#f5f3ee', kitchenTall: '#f0ede6' },
    view168c: 'w',
    // 우리 집: work and rest in one room. The sofa faces a wall of bookcases over the oak
    // table, and the long desk stands at the window with the chair looking out.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('mwRug'), L, 'east', 17.9, 7.35),
        at(copy('mwSofa'), L, 'north', 17.9, 8.5),
        at(copy('mwCoffeeTable'), L, 'north', 17.9, 7.25),
        ...[17.07, 17.9, 18.73].map((x) => at(copy('mwBookcase'), L, 'south', x, 5.21)),
        at('cmDeskPro', L, 'west', 20.55, 7.54),
        at(copy('mwFloorLamp'), L, 'south', 19.55, 8.85, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 5.42, { optional: true }),
      ],
      [K]: [at('cmDining4', K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('mwSmallRug'), chair: copy('mwArmchair') }),
      [W]: room1.single({ bed: copy('mwSingleBed'), desk: 'cmDeskSet', rug: copy('mwSmallRug'), shelf: copy('mwBookcase') }),
    } }),
    replace: { singleBed: 'mwSingleBed', rugRound: 'mwRug', sofa3: 'mwSofa', coffeeRound: 'mwCoffeeTable', floorLamp: 'mwFloorLamp', plant: 'mwPlant', bookshelf: 'mwBookcase', bookshelfWide: 'mwBookcase' },
    props: { nightLamp: 'mwNightstand', art: 'mwFrame' },
    room3: { armchair: 'mwArmchair', rugSmall: 'mwSmallRug' },
    layout: (copy) => ({
      [L]: [
        piece(copy('mwRug'), L, 'south', ['max', 0.9], ['mid', 0]),
        piece(copy('mwSofa'), L, 'east', ['max', 2.25], ['mid', 0], near),
        piece(copy('mwCoffeeTable'), L, 'east', ['max', 1.25], ['mid', 0], near),
        ...[-0.82, 0, 0.82].map((z) => piece(copy('mwBookcase'), L, 'west', ['max', 0.04], ['mid', z], near)),
        spots(copy('mwFloorLamp'), L, [NW, SW]),
        spots(copy('mwPlant'), L, [SW, NW]),
      ],
    }) },
  // Plants everywhere, a grey rug, black metal shelving and lamps, a dark bedside chest. The
  // sofa under the window facing the room, a low table on the shag rug, shelves on both side
  // walls and plants in three corners.
  'plant-jungle': { prefix: 'pj', label: '세이지 화이트', concept: 'newlywed', bed168c: 'mwBed',
    look: { kitchen: '#e9e4d6' },
    view168c: 'w',
    // 우리 집: the sofa under the window with plants at both ends, the black table on the shag
    // rug, an armchair across it, and bookcases and more plants along the walls.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('opRug'), L, 'south', 19.25, 7.54),
        at('cmSofaLow', L, 'west', 20.55, 7.54),
        at(copy('swCoffeeTable'), L, 'west', 19.2, 7.54),
        at(copy('mwArmchair'), L, 'east', 17.9, 7.54),
        at(copy('mwBookcase'), L, 'south', 17.5, 5.21),
        at(copy('mwBookcase'), L, 'south', 18.35, 5.21),
        at(copy('mwPlant'), L, 'west', 21.05, 5.42, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 9.65, { optional: true }),
        at(copy('mwPlant'), L, 'south', 19.35, 5.25, { optional: true }),
        at(copy('mwPlant'), L, 'north', 20.4, 10.42, { optional: true }),
      ],
      [K]: [at(copy('swDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('mwBed'), rug: copy('opRug'), chair: copy('mwArmchair') }),
      [W]: room1.dressing({ wardrobe: copy('swWardrobe'), dresser: 'cmDresser', rug: copy('mwSmallRug'), mirror: 'cmFloorMirror' }),
    } }),
    replace: { plant: 'mwPlant', rugRect: 'opRug', floorLamp: 'swFloorLamp', bookshelf: 'mwBookcase', dining4: 'swDiningSet', wardrobe2: 'swWardrobe', rugSmall: 'mwSmallRug' },
    props: { nightLamp: 'swNightstand', art: 'swFrame' },
    room3: { queenBed: 'swGuestBed' },
    layout: (copy) => ({
      [L]: [
        piece(copy('opRug'), L, 'south', ['mid', 0], ['max', 1.3], { candidates: [{ z: ['mid', 0] }] }),
        piece(copy('mwSofa'), L, 'north', ['mid', 0], ['max', 0.25], near),
        piece(copy('swCoffeeTable'), L, 'north', ['mid', 0], ['max', 1.75], near),
        piece(copy('mwBookcase'), L, 'east', ['min', 0.04], ['max', 1.6], near),
        piece(copy('mwBookcase'), L, 'west', ['max', 0.04], ['max', 1.6], near),
        // Plants in both window corners and beside the west shelves, the lamp beside the east ones:
        // clear of the dining space, so its table keeps its room.
        spots(copy('mwPlant'), L, [SW, SE]),
        spots(copy('mwPlant'), L, [SE, SW]),
        spots(copy('mwPlant'), L, [{ x: ['min', 0.1], z: ['max', 2.6] }, NW]),
        spots(copy('swFloorLamp'), L, [{ x: ['max', 0.1], z: ['max', 2.6] }, NE]),
      ],
    }) },
  // An ivory sofa on a white rug; dark wood and black steel as in stone-walnut. The sofa and
  // two white armchairs face each other across a round table by the windows; no cabinet.
  'gray-orange': { prefix: 'go', label: '아이보리 차콜', concept: 'hotel-minimal', bed168c: 'swBed',
    legacy: ['swSideboard'],
    look: { wood: '#8f8f8d', frame: '#4a4c4e', kitchen: '#f2f1ee', kitchenTall: '#55585b' },
    view168c: 'sw',
    // 우리 집: the white sofa and two boucle armchairs face each other over the low table on
    // the white rug, the chairs with their backs to the window.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('swRug'), L, 'south', 18.95, 7.54),
        at(copy('mwSofa'), L, 'east', 17.5, 7.54),
        at(copy('mwCoffeeTable'), L, 'east', 18.8, 7.54),
        at(copy('mwArmchair'), L, 'west', 20.3, 6.85),
        at(copy('mwArmchair'), L, 'west', 20.3, 8.23),
        at(copy('swFloorLamp'), L, 'south', 17.35, 5.32, { optional: true }),
        at(copy('mwPlant'), L, 'west', 21.05, 10.25, { optional: true }),
      ],
      [K]: [at(copy('swDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('swBed'), rug: copy('swRug'), chair: copy('mwArmchair') }),
      [W]: room1.guest({ bed: copy('swGuestBed'), rug: copy('swRug'), chair: copy('mwArmchair'), chest: copy('swDeskSet') }),
    } }),
    replace: { sofaLow: 'mwSofa', rugRect: 'swRug', plant: 'mwPlant', floorLamp: 'swFloorLamp', deskSet: 'swDeskSet', dining4: 'swDiningSet', wardrobe2: 'swWardrobe', queenBed: 'swGuestBed' },
    props: { sideLamp: 'swSideTable', nightLamp: 'swNightstand', art: 'swFrame' },
    room3: { rugSmall: 'mwSmallRug' },
    layout: (copy) => ({
      [L]: [
        piece(copy('swRug'), L, 'south', ['mid', 0], ['mid', 0.2]),
        piece(copy('mwSofa'), L, 'west', ['max', 0.04], ['mid', 0.2], near),
        piece(copy('mwArmchair'), L, 'east', ['min', 0.45], ['mid', -0.25], near),
        piece(copy('mwArmchair'), L, 'east', ['min', 0.45], ['mid', 0.65], near),
        piece(copy('mwCoffeeTable'), L, 'west', ['mid', 0.15], ['mid', 0.2], near),
        spots(copy('swFloorLamp'), L, [SE, NE]),
        spots(copy('mwPlant'), L, [SW, NW]),
      ],
    }) },
  // Concrete greys with black: black shelving (three 80 cm bookcases fill the 2.4 m wall), a
  // black lamp and a black side table. The low grey sofa stands in the room with its back to
  // the window, facing the kitchen across a black table.
  'green-marble': { prefix: 'gm', label: '차콜 딥그린', concept: 'wfh-studio', bed168c: 'swBed',
    legacy: ['mwPlant'],
    look: { wood: '#3f4245', frame: '#35383b', kitchen: '#5d6266', counter: '#3d6b52' },
    view168c: 'w',
    // 우리 집: the low grey sofa sits with its back to the window and looks across the black
    // table at the kitchen island; a wall of black bookcases, a black lounge chair, no plants.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('opRug'), L, 'south', 18.6, 7.54),
        at('cmSofaLow', L, 'west', 19.9, 7.54),
        at(copy('swCoffeeTable'), L, 'west', 18.6, 7.54),
        ...[16.87, 17.7, 18.53].map((x) => at(copy('mwBookcase'), L, 'south', x, 5.21)),
        at(copy('opLoungeChair'), L, 'north', 18.6, 9.2),
        at(copy('swFloorLamp'), L, 'south', 20.3, 9.0, { optional: true }),
      ],
      [K]: [at(copy('opDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('swBed'), rug: copy('opRug'), chair: copy('opLoungeChair') }),
      [W]: room1.single({ bed: copy('mwSingleBed'), desk: 'cmDeskSet', rug: copy('mwSmallRug'), shelf: copy('mwBookcase') }),
    } }),
    replace: { bookshelfWide: 'mwBookcase', bookshelf: 'mwBookcase', floorLamp: 'swFloorLamp', singleBed: 'mwSingleBed' },
    props: { sideLamp: 'mwSideTable', nightLamp: 'swNightstand', art: 'swFrame' },
    room3: { armchair: 'opLoungeChair', rugSmall: 'mwSmallRug' },
    layout: (copy) => ({
      [L]: [
        piece(copy('opRug'), L, 'south', ['mid', 0], ['mid', 0.1]),
        piece('sofaLow', L, 'north', ['mid', 0], ['mid', 0.75], near),
        piece(copy('swCoffeeTable'), L, 'north', ['mid', 0], ['mid', -0.5], near),
        ...[-0.82, 0, 0.82].map((z) => piece(copy('mwBookcase'), L, 'east', ['min', 0.04], ['mid', z], near)),
        // A black lamp, no plant: the photos' room is bare concrete.
        spots(copy('swFloorLamp'), L, [NE, SE]),
      ],
    }) },
  // A black round table with black chairs, big plants. The living room is a circle of seats: a
  // cognac sofa looking out of the window and two black lounge chairs facing it over a small
  // round table, big plants in the window corners.
  'terrazzo-red': { prefix: 'tr', label: '그레이지 테라코타', concept: 'newlywed', bed168c: 'opBed',
    look: { wood: '#a3523c', kitchen: '#f1ece2' },
    view168c: 'ne',
    // 우리 집: the cognac sofa faces the walnut cabinet and the big picture, a black lounge
    // chair at each end of the round table; a café table for two stands at the window.
    plans: (copy) => ({ [HOME]: {
      [L]: [
        at(copy('swSofa'), L, 'north', 17.9, 8.6),
        at(copy('swSideboard'), L, 'south', 17.9, 5.31),
        at(copy('swSideTable'), L, 'south', 17.9, 7.35),
        at(copy('opLoungeChair'), L, 'east', 16.4, 7.35),
        at(copy('opLoungeChair'), L, 'west', 19.4, 7.35),
        at('cmDining2', L, 'south', 20.3, 6.2),
        at(copy('mwPlant'), L, 'west', 21.05, 10.25, { optional: true }),
        at(copy('mwPlant'), L, 'north', 20.45, 10.42, { optional: true }),
      ],
      [K]: [at(copy('opDiningSet'), K, 'south', 14.8, 7.1)],
      [M]: suite({ bed: copy('opBed'), rug: copy('mwSmallRug'), chair: copy('opLoungeChair') }),
      [W]: room1.dressing({ wardrobe: copy('swWardrobe'), dresser: 'cmDresser', rug: copy('mwSmallRug'), mirror: 'cmFloorMirror' }),
    } }),
    replace: { plant: 'mwPlant', dining4: 'opDiningSet', wardrobe2: 'swWardrobe', bookshelf: 'mwBookcase', rugSmall: 'mwSmallRug' },
    props: { art: 'swFrame' },
    room3: { queenBed: 'swGuestBed', floorLamp: 'swFloorLamp' },
    layout: (copy) => ({
      [L]: [
        piece(copy('swSofa'), L, 'south', ['mid', 0], ['min', 0.7], near),
        piece(copy('opLoungeChair'), L, 'north', ['mid', -0.6], ['max', 0.45], near),
        piece(copy('opLoungeChair'), L, 'north', ['mid', 0.6], ['max', 0.45], near),
        piece(copy('swSideTable'), L, 'south', ['mid', 0], ['max', 1.6], near),
        spots(copy('mwPlant'), L, [SE, NE]),
        spots(copy('mwPlant'), L, [SW, NW]),
      ],
    }) },
};
// A copy only 168C places (the 안방 bed) is marked so 112A set checks leave it out.
const only168c = (kind) => { const spec = TOUR_FURNITURE_SPECS[kind]; if (!Object.hasOwn(spec, 'only168c')) spec.only168c = true; return kind; };
for (const [tour, { prefix, label, concept, replace, room3 = {}, props = {}, tweak = {}, add = [], bed168c, plan168c = null, layout = null, plans = null, look = null, view168c = null, light168c = null, legacy = [] }] of Object.entries(REUSED)) {
  const copy = (source) => {
    // `pnChair` for mwChair; when the 집들이 already has a `pnChair` copied from another set's chair
    // (swChair, at its desk), this one keeps its set in the name: `pnMwChair`.
    const short = `${prefix}${source.slice(2)}`;
    const kind = TOUR_FURNITURE_SPECS[short] && TOUR_FURNITURE_SPECS[short].reuses !== source ? `${prefix}${source[0].toUpperCase()}${source.slice(1)}` : short;
    if (!TOUR_FURNITURE_SPECS[kind]) {
      const spec = TOUR_FURNITURE_SPECS[source];
      TOUR_FURNITURE_SPECS[kind] = { ...spec, set: tour, title: `${label} - ${spec.title.split(' - ').pop()}`, reuses: source };
      if (TOUR_PIECES[source]) TOUR_PIECES[kind] = TOUR_PIECES[source].map(([piece, ...at]) => [piece === source ? kind : copy(piece), ...at]);
    }
    return kind;
  };
  // `legacy`: copies an older layout of this 집들이 placed and a layout saved then may still name.
  // They are made first, under their old names (a later copy of another set's piece with the same
  // short name keeps its set in the name), and marked so the set checks leave them out.
  for (const source of legacy) TOUR_FURNITURE_SPECS[copy(source)].legacy = true;
  // `room3`: swaps for pieces only the third bedroom has (168C and other plans with one).
  const swaps = Object.fromEntries(Object.entries(replace).map(([kit, source]) => [kit, copy(source)]));
  const generic = layout ? layout(copy) : null;
  // `plans`: rooms laid out for one plan only (우리 집 168C). A copy first made for them is one
  // the 112A layout never places.
  const before = new Set(Object.keys(TOUR_FURNITURE_SPECS));
  const own = plans ? plans(copy) : null;
  for (const kind of Object.keys(TOUR_FURNITURE_SPECS)) if (!before.has(kind)) TOUR_FURNITURE_SPECS[kind].only168c = true;
  SETS[tour] = { concept, label, fallback: true, replace: { ...swaps,
    ...Object.fromEntries(Object.entries(room3).map(([kit, source]) => [kit, only168c(copy(source))])) }, tweak, props, add, dropKeep: [],
    bed168c: only168c(copy(bed168c)), plan168c, ...(generic ? { layout: generic } : {}), ...(own ? { plans: own } : {}), ...(look ? { look } : {}), view168c, light168c };
}

/** The 집들이 that have their own furniture set, in loading order. */
export const TOUR_FURNITURE_SETS = Object.keys(SETS);
/** The name a restored 집들이 gives the set pieces and styling it reuses, or null. */
export const tourLabel = (tour) => SETS[tour]?.label ?? null;
/** The joinery colours of a 집들이 (`look` above), or null. */
export const tourLook = (tour) => SETS[tour]?.look ?? null;
/** The living room viewpoint that shows a 집들이 best on 우리 집 (house-tours.js LIVING_168C), or null. */
export const tourView168c = (tour) => SETS[tour]?.view168c ?? null;
// 우리 집 (168C) under the 해질녘 preset loses its baked daylight and its ceiling turns cold grey;
// the warm evening of these 집들이' photos reads closer in daylight there (`light168c`). 112A and
// the other plans keep the 집들이's own lighting.
/** The lighting preset a 집들이 uses on a plan: its 168C override on 우리 집, else its own. */
export const tourLighting = (tour, on168c = false) => (on168c && SETS[tour.id]?.light168c) || tour.lighting;
export const setOfKind = (kind) => TOUR_FURNITURE_SPECS[kind]?.set ?? null;
// 168C 우리 집 has no model bed: the 안방 bed a restored 집들이 brings (its own copy of a set bed,
// `bed168c` above). Featured sets already add their own bed and drop the model one.
export const tourBed168c = (tour) => SETS[tour]?.bed168c ?? null;
/** 168C-only overrides of a 집들이 (`plan168c: { bedroom3 }`), or null. */
export const tour168c = (tour) => SETS[tour]?.plan168c ?? null;
/** The piece a 집들이 uses in place of a kit kind: its own set piece, else the shared GLB, else the kind. */
export const tourKind = (tour, kind) => (SETS[tour] ? SETS[tour].replace[kind] ?? COMMON_GLB[kind] ?? kind : kind);
/** A spec a plan appends (침실 3 on 168C) as a 집들이 places it: its set pieces, then the shared GLBs. */
export function tourSpec(tour, spec) {
  const set = SETS[tour];
  if (!set) return spec;
  const own = (option) => (option.kind && set.replace[option.kind] ? { ...option, kind: set.replace[option.kind] } : option);
  return shared({ ...own(spec), ...(spec.candidates ? { candidates: spec.candidates.map(own) } : {}) });
}
/**
 * Styling prop kind -> set model for a 집들이, or null for the kit prop. `over` names what the
 * prop belongs to (art over a 'sofa', 'bed', ...); `art:sofa` wins over plain `art`.
 */
export const tourPropModel = (tour, kind, over = null) => {
  const props = SETS[tour]?.props;
  return props?.[`${kind}:${over}`] ?? props?.[kind] ?? null;
};
/** Every model a 집들이's styling props can use (so they are loaded before the theme is applied). */
export const tourPropModels = (tour) => [...new Set(Object.values(SETS[tour]?.props ?? {}))];

// A set's `layout` lays out whole rooms from the 집들이's photos: `{ zone: [spec, ...] }` in the
// 112A frame, like the catalog. The concept's own pieces in those rooms are dropped and the
// layout's take their place, where the room first stood in the concept (a room the concept
// leaves empty goes last); `replace` and `tweak` still apply to the other rooms, `add` to all.
export function layOut(items, layout) {
  const out = [], placed = new Set();
  for (const item of items) {
    const zone = [].concat(item.room)[0];
    if (!layout[zone]) { out.push(item); continue; }
    if (!placed.has(zone)) { placed.add(zone); out.push(...layout[zone]); }
  }
  for (const [zone, specs] of Object.entries(layout)) if (!placed.has(zone)) out.push(...specs);
  return out;
}
function adapt(concept, tour, set) {
  // Plants stand where the 집들이's own layouts put them: the catalog's corner plants (one per
  // room, wherever a corner was free) are left out.
  const replaced = concept.items.filter((item) => item.kind !== 'plant').map((item) => {
    const kind = set.replace[item.kind];
    if (!kind) return item;
    const fixed = set.fallback ? {} : { optional: false, candidates: undefined, variants: undefined };
    return { ...item, kind, ...fixed, ...(set.tweak[kind] ?? {}), ...(set.tweak[`${kind}:${item.room}`] ?? {}) };
  });
  const items = set.layout ? layOut(replaced, set.layout) : replaced;
  for (const { after, before, item } of set.add) {
    const at = after ? items.findIndex((p) => p.kind === after) + 1 : before < 0 ? items.length + before : before;
    items.splice(at, 0, item);
  }
  // Last, whatever is still a kit piece with a shared GLB becomes that GLB.
  return { ...concept, furnitureSet: tour, ...(set.fallback ? { kitFallback: true } : {}), keep: concept.keep.filter((kind) => !set.dropKeep.includes(kind)), items: items.map((item) => shared(item)),
    // A set may rename the rooms its layout repurposes.
    ...(set.rooms ? { rooms: { ...concept.rooms, ...set.rooms } } : {}),
    // Rooms a set lays out for one plan only, in that plan's own metres (src/concepts/coordinate-plan.js).
    ...(set.plans ? { planLayouts: Object.fromEntries(Object.entries(set.plans).map(([plan, zones]) => [plan,
      Object.fromEntries(Object.entries(zones).map(([zone, specs]) => [zone, specs.map((spec) => shared(spec))]))])) } : {}) };
}

/** `adapt` for tests: a concept with a set written inline. */
export const adaptForTest = (concept, set) => adapt(concept, 'test', set);

const adapted = new Map(TOUR_FURNITURE_SETS.map((tour) => [tour, new WeakMap()]));
// Keep the public concept IDs stable. The tour identity selects a separate layout and
// separate template kinds, including on restore.
export function conceptForTour(concept, tour) {
  const set = SETS[tour];
  if (!concept || !set || concept.id !== set.concept) return concept;
  const cache = adapted.get(tour);
  if (!cache.has(concept)) cache.set(concept, adapt(concept, tour, set));
  return cache.get(concept);
}
