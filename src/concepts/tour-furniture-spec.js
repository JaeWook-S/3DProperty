// Furniture sets made for one 집들이: the GLBs in assets/house-tours/<tour>/ and how they
// replace the kit pieces of that tour's concept. A set only applies to its own tour, so the
// shared concepts (and every other 집들이 that uses them) keep the kit furniture.
//
// Bounds are the supplied GLBs in meters after removing any photography floor (w = local X,
// d = local Z, front = +Z). The TV footprint includes the TV on the console. A *Set kind is a
// table or desk with its chairs: the planner lays it out as one footprint (chairs included) and
// staging places its pieces (TOUR_PIECES) as separate items.
const L = 'Living front', M = 'Master bedroom';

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
  // Two chairs on each side of the 105 cm round table, seats tucked under its edge.
  opDiningSet: [['opDiningTable', 0, 0, 0], ...[-0.27, 0.27].flatMap((x) => [['opChair', x, -0.66, 0], ['opChair', x, 0.66, Math.PI]])],
  // The piano's back on the wall, the stool in front of the keyboard.
  opPianoSet: [['opPiano', 0, -0.285, 0], ['opStool', 0, 0.325, Math.PI]],
};

// How each set adapts its concept. `replace` swaps kit kinds for set kinds (with extra spec
// fields per set kind in `tweak`; a `kind:room` key adds fields for that room's piece only),
// `add` inserts set pieces before the item at `before` (an index from
// the end when negative), and `dropKeep` stops keeping model furniture the set replaces.
// `props` swaps styling props (src/concepts/dressing.js) for set models: the GLB stands where
// the kit prop would, and lamp props keep a kit lamp on top.
const SETS = {
  'mountain-white': {
    concept: 'family-lounge',
    replace: { sofa4: 'mwSofa', rugRound: 'mwRug', coffeeRound: 'mwCoffeeTable', tvConsole: 'mwTvConsole', floorLamp: 'mwFloorLamp', dining6: 'mwDiningSet', plant: 'mwPlant', rugSmall: 'mwSmallRug',
      singleBed: 'mwSingleBed', loftBed: 'mwLoftBed', bookshelf: 'mwBookcase' },
    tweak: { mwCoffeeTable: { face: 'west' }, mwFloorLamp: { allowClose: true }, mwPlant: { allowClose: true }, mwSmallRug: { face: 'south' }, mwBookcase: { allowClose: true },
      // The GLB runs 2.07 m along its width, unlike the kit loft bed (long side along its depth):
      // facing east puts its back flat on the west wall, in the north-west corner clear of the
      // door, 2 cm off both walls (the editor keeps 1.5 cm). The basic plan's west wall leans
      // 4.5 cm, so there it keeps 6 cm at the foot.
      mwLoftBed: { face: 'east', x: ['min', 0.02], z: ['min', 0.02], candidates: [{ x: ['min', 0.06] }] } },
    props: { sideLamp: 'mwSideTable', nightLamp: 'mwNightstand', pendant: 'mwPendant', art: 'mwFrame' },
    add: [
      // The window chair: beside the sofa, looking at the room like the photo.
      // Placed after the dining table so the table keeps its spot by the kitchen.
      { after: 'mwDiningSet', item: { kind: 'mwArmchair', room: L, face: 'west', x: ['max', 0.12], z: ['max', 0.2], allowClose: true, candidates: [{ z: ['min', 0.2] }] } },
      { before: -1, item: { kind: 'mwBed', room: M, face: 'east', x: ['min', 0.06], z: ['mid', 0] } },
    ],
    dropKeep: ['king'],
  },
  'stone-walnut': {
    concept: 'hotel-minimal',
    replace: { rugRect: 'swRug', sofaLow: 'swSofa', coffeeRect: 'swCoffeeTable', sideboard: 'swSideboard', floorLamp: 'swFloorLamp', dining4: 'swDiningSet',
      queenBed: 'swGuestBed', deskSet: 'swDeskSet', plant: 'swPlant', wardrobe2: 'swWardrobe' },
    // The photo: a low sofa on the window wall, a white shag rug and a black table close
    // in front of it, a walnut cabinet across, and a small round table at the sofa's end.
    tweak: {
      swRug: { face: 'south', x: ['max', 1.2] },
      swCoffeeTable: { x: ['max', 1.5], allowClose: true },
      swFloorLamp: { allowClose: true },
      swPlant: { allowClose: true },
    },
    // The photo's three-panel print hangs over the sofa; black frames over the beds.
    props: { pendant: 'swPendant', nightLamp: 'swNightstand', sideLamp: 'swSideTable', 'art:sofa': 'swTriptych', art: 'swFrame', wallShelf: 'swShelf' },
    add: [
      { after: 'swSofa', item: { kind: 'swSideTable', room: L, face: 'west', x: ['max', 0.12], z: ['mid', 1.4], allowClose: true, candidates: [{ z: ['mid', -1.4] }] } },
      // The guest bed gets the same nightstand (dark_brown_table.glb) before the plant takes the corner.
      { after: 'swGuestBed', item: { kind: 'swNightstand', room: 'Bedroom west', face: 'east', x: ['min', 0.08], z: ['mid', 0], allowClose: true, candidates: [{ z: ['max', 0.06] }] } },
      { before: -1, item: { kind: 'swBed', room: M, face: 'east', x: ['min', 0.06], z: ['mid', 0] } },
      { before: -1, item: { kind: 'swNightstand', room: M, face: 'east', x: ['min', 0.08], z: ['mid', 1.24], allowClose: true, candidates: [{ z: ['mid', -1.24] }] } },
    ],
    dropKeep: ['king'],
  },
  'olive-piano': {
    concept: 'music-library',
    // Both armchairs (living room and piano room) become the black leather lounge chair, and
    // both floor lamps the black lamp.
    replace: { rugRound: 'opRug', sofa3: 'opSofa', bookshelfWide: 'opBookcase', armchair: 'opLoungeChair', floorLamp: 'opFloorLamp', dining4: 'opDiningSet',
      singleBed: 'opSingleBed', plant: 'opPlant', piano: 'opPianoSet' },
    // The photo: an olive sofa on the wall, a black table close in front of it on a grey rug, and
    // a wall of black bookcases across. Three 80 cm bookcases fill the 2.4 m shelving wall; the
    // living room's lounge chair faces the sofa across the table, a walkway behind it.
    tweak: {
      opRug: { x: ['max', 1.0] },
      opBookcase: { allowClose: true },
      opLoungeChair: { allowClose: true },
      [`opLoungeChair:${L}`]: { x: ['min', 0.95] },
      opFloorLamp: { allowClose: true },
      opPlant: { allowClose: true },
    },
    props: { sideLamp: 'opSideTable', nightLamp: 'opNightstand', pendant: 'opPendant', art: 'opFrame' },
    add: [
      { after: 'opSofa', item: { kind: 'opCoffeeTable', room: L, face: 'west', x: ['max', 1.2], z: ['mid', 0], allowClose: true } },
      ...[-0.82, 0.82].map((z) => ({ after: 'opBookcase', item: { kind: 'opBookcase', room: L, face: 'east', x: ['min', 0.04], z: ['mid', z], allowClose: true } })),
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
const REUSED = {
  // White and oak furniture, a beige bedroom, small framed prints.
  'pink-nursery': { prefix: 'pn', label: '크림 파스텔', concept: 'kids-play', bed168c: 'mwBed',
    replace: { plant: 'mwPlant', rugSmall: 'mwSmallRug', armchair: 'mwArmchair' }, props: { nightLamp: 'mwNightstand', art: 'mwFrame' } },
  // Light fabric sofa, a big plant, a white-shaded lamp; walnut and black around them.
  'river-view': { prefix: 'rv', label: '월넛 네이비', concept: 'family-lounge', bed168c: 'swBed',
    replace: { sofa4: 'mwSofa', plant: 'mwPlant', floorLamp: 'mwFloorLamp', bookshelf: 'mwBookcase' },
    props: { sideLamp: 'swSideTable', nightLamp: 'swNightstand', art: 'swFrame' } },
  // A white lamp on a small black table by the sofa, plants, white and light wood.
  'golden-dog': { prefix: 'gd', label: '세이지 화이트', concept: 'pet-lounge', bed168c: 'mwBed',
    replace: { plant: 'mwPlant', coffeeRound: 'mwCoffeeTable' }, props: { sideLamp: 'mwSideTable', nightLamp: 'mwNightstand', art: 'mwFrame' } },
  // A beige sofa, a wood-framed guest bed, a white-shaded lamp and black frames.
  'hotel-condo': { prefix: 'hc', label: '그레이지 테라코타', concept: 'hotel-minimal', bed168c: 'mwBed',
    replace: { sofaLow: 'mwSofa', queenBed: 'swGuestBed', floorLamp: 'mwFloorLamp', plant: 'mwPlant' }, props: { nightLamp: 'swNightstand', art: 'swFrame' } },
  // A cream sofa, a black low table on a grey rug, black shelving and black frames.
  'mauve-gallery': { prefix: 'mg', label: '그레이지 테라코타', concept: 'newlywed', bed168c: 'opBed',
    replace: { sofa3: 'mwSofa', coffeeRect: 'swCoffeeTable', rugRect: 'opRug', plant: 'mwPlant', bookshelf: 'mwBookcase' }, props: { art: 'swFrame' } },
  // A white sofa on a pale patterned rug, a light wood table, a white bedside table.
  'pink-small': { prefix: 'ps', label: '세이지 화이트', concept: 'newlywed', bed168c: 'mwBed',
    replace: { sofa3: 'mwSofa', coffeeRect: 'mwCoffeeTable', rugRect: 'mwRug', floorLamp: 'mwFloorLamp', plant: 'mwPlant' },
    props: { nightLamp: 'mwNightstand', art: 'mwFrame' } },
  // White walls, plants, light frames.
  'cat-gray': { prefix: 'cg', label: '그레이지 테라코타', concept: 'pet-lounge', bed168c: 'mwBed',
    replace: { plant: 'mwPlant' }, props: { nightLamp: 'mwNightstand', art: 'mwFrame' } },
  // Oak everywhere: an oak-and-white bed, a beige rug, light fabric and an oak table.
  'oak-officetel': { prefix: 'oo', label: '오트밀 라이트 오크', concept: 'wfh-studio', bed168c: 'mwBed',
    replace: { singleBed: 'mwSingleBed', rugRound: 'mwRug', sofa3: 'mwSofa', coffeeRound: 'mwCoffeeTable', floorLamp: 'mwFloorLamp', plant: 'mwPlant' },
    props: { nightLamp: 'mwNightstand', art: 'mwFrame' } },
  // Plants everywhere, a grey rug, black metal shelving and lamps, a dark bedside chest.
  'plant-jungle': { prefix: 'pj', label: '세이지 화이트', concept: 'newlywed', bed168c: 'mwBed',
    replace: { plant: 'mwPlant', rugRect: 'opRug', floorLamp: 'swFloorLamp', bookshelf: 'mwBookcase' }, props: { nightLamp: 'swNightstand', art: 'swFrame' } },
  // An ivory sofa on a white rug; dark wood and black steel as in stone-walnut.
  'gray-orange': { prefix: 'go', label: '아이보리 차콜', concept: 'hotel-minimal', bed168c: 'swBed',
    replace: { sofaLow: 'mwSofa', rugRect: 'swRug', plant: 'mwPlant', floorLamp: 'swFloorLamp', sideboard: 'swSideboard', deskSet: 'swDeskSet' },
    props: { sideLamp: 'swSideTable', nightLamp: 'swNightstand', art: 'swFrame' } },
  // Concrete greys with black: black shelving (three 80 cm bookcases fill the 2.4 m wall), a
  // black lamp and a black side table.
  'green-marble': { prefix: 'gm', label: '차콜 딥그린', concept: 'wfh-studio', bed168c: 'swBed',
    replace: { bookshelfWide: 'mwBookcase', bookshelf: 'mwBookcase', floorLamp: 'swFloorLamp', plant: 'mwPlant' },
    props: { sideLamp: 'mwSideTable', nightLamp: 'swNightstand', art: 'swFrame' }, tweak: { gmBookcase: { allowClose: true } },
    add: [-0.82, 0.82].map((z) => ({ after: 'gmBookcase', item: { kind: 'gmBookcase', room: L, face: 'east', x: ['min', 0.04], z: ['mid', z], optional: true, allowClose: true } })) },
  // A black round table with black chairs, big plants.
  'terrazzo-red': { prefix: 'tr', label: '그레이지 테라코타', concept: 'newlywed', bed168c: 'opBed',
    replace: { plant: 'mwPlant', dining4: 'opDiningSet' }, props: { art: 'swFrame' } },
};
// A copy only 168C places (the 안방 bed) is marked so 112A set checks leave it out.
const only168c = (kind) => { const spec = TOUR_FURNITURE_SPECS[kind]; if (!Object.hasOwn(spec, 'only168c')) spec.only168c = true; return kind; };
for (const [tour, { prefix, label, concept, replace, props = {}, tweak = {}, add = [], bed168c, plan168c = null }] of Object.entries(REUSED)) {
  const copy = (source) => {
    const kind = `${prefix}${source.slice(2)}`;
    if (!TOUR_FURNITURE_SPECS[kind]) {
      const spec = TOUR_FURNITURE_SPECS[source];
      TOUR_FURNITURE_SPECS[kind] = { ...spec, set: tour, title: `${label} - ${spec.title.split(' - ').pop()}`, reuses: source };
      if (TOUR_PIECES[source]) TOUR_PIECES[kind] = TOUR_PIECES[source].map(([piece, ...at]) => [piece === source ? kind : copy(piece), ...at]);
    }
    return kind;
  };
  SETS[tour] = { concept, label, fallback: true, replace: Object.fromEntries(Object.entries(replace).map(([kit, source]) => [kit, copy(source)])), tweak, props, add, dropKeep: [],
    bed168c: only168c(copy(bed168c)), plan168c };
}

/** The 집들이 that have their own furniture set, in loading order. */
export const TOUR_FURNITURE_SETS = Object.keys(SETS);
/** The name a restored 집들이 gives the set pieces and styling it reuses, or null. */
export const tourLabel = (tour) => SETS[tour]?.label ?? null;
export const setOfKind = (kind) => TOUR_FURNITURE_SPECS[kind]?.set ?? null;
// 168C 우리 집 has no model bed: the 안방 bed a restored 집들이 brings (its own copy of a set bed,
// `bed168c` above). Featured sets already add their own bed and drop the model one.
export const tourBed168c = (tour) => SETS[tour]?.bed168c ?? null;
/** 168C-only overrides of a 집들이 (`plan168c: { bedroom3 }`), or null. */
export const tour168c = (tour) => SETS[tour]?.plan168c ?? null;
/** The set piece a 집들이 uses in place of a kit kind (for furniture only 168C adds), or the kind. */
export const tourKind = (tour, kind) => SETS[tour]?.replace[kind] ?? kind;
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

function adapt(concept, tour, set) {
  const items = concept.items.map((item) => {
    const kind = set.replace[item.kind];
    if (!kind) return item;
    const fixed = set.fallback ? {} : { optional: false, candidates: undefined, variants: undefined };
    return { ...item, kind, ...fixed, ...(set.tweak[kind] ?? {}), ...(set.tweak[`${kind}:${item.room}`] ?? {}) };
  });
  for (const { after, before, item } of set.add) {
    const at = after ? items.findIndex((p) => p.kind === after) + 1 : before < 0 ? items.length + before : before;
    items.splice(at, 0, item);
  }
  return { ...concept, furnitureSet: tour, ...(set.fallback ? { kitFallback: true } : {}), keep: concept.keep.filter((kind) => !set.dropKeep.includes(kind)), items };
}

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
