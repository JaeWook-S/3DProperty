import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {
  getBuildingUnits, getFloorUnits, lookupUnit, getUnitModelVariants, variantForUnit,
  UNIT_CATALOG_SOURCE, ACRO_STRUCTURE_MODELS,
} from '../src/property/unit-catalog.js';
import {ACRO_CATALOG_UNITS, REGIONAL_COMPLEXES, regionalComplex, regionalSite} from '../src/property/regional-complexes.js';
import {fileURLToPath} from 'node:url';

// Compare the public lookup with the retained user CSV, not the generator's
// intermediate JSON. This reviewed snapshot has no quoted CSV fields.
const csvPath = process.env.CORTEX_UNIT_SOURCE_CSV || new URL('../../AisideProject/datasets/acro-river-park/raw/naver/unit-mapping/2026-10-25/acroriverpark_units.csv', import.meta.url);
// Raw intake is retained separately; a standalone clone still runs all public
// catalogue behavior checks. Only independent source-parity checks need it.
const csvBytes = existsSync(csvPath) ? readFileSync(csvPath) : null;
const sourceOptions = {skip: csvBytes ? false : 'Set CORTEX_UNIT_SOURCE_CSV to the retained source CSV for independent parity checks'};
const csvText = (csvBytes?.toString('utf8') || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trimEnd();
assert.equal(csvText.includes('"'), false, 'Review the CSV parser if a future intake adds quoted fields');
const [header, ...csvLines] = csvText.split('\n');
const columns = header.split(',');
const sourceRows = csvLines.map(line => {
  const values = line.split(',');
  assert.equal(values.length, columns.length);
  return Object.fromEntries(columns.map((column, index) => [column, values[index]]));
});
const residential = sourceRows.filter(row => row['구분'] === '세대');
const otherCells = sourceRows.filter(row => row['구분'] !== '세대');
const buildingIds = Array.from({length: 15}, (_, index) => String(index + 100));
const allUnits = () => buildingIds.flatMap(getBuildingUnits);
const key = row => `${row.building}/${row.floor}/${row.unit}`;
const expectedRecord = row => ({
  building: row['동'], floor: Number(row['층']), unit: row['호'], line: Number(row['라인']),
  type: row['평형타입'], supplyM2: Number(row['공급면적㎡']), exclusiveM2: Number(row['전용면적㎡']),
});
const project = ({building, floor, unit, line, type, supplyM2, exclusiveM2}) => ({building, floor, unit, line, type, supplyM2, exclusiveM2});
const sorted = records => records.map(project).sort((a, b) => key(a).localeCompare(key(b)));
const countBy = (rows, field) => rows.reduce((counts, row) => {
  counts[row[field]] = (counts[row[field]] || 0) + 1;
  return counts;
}, {});
const variants = {
  '112A': ['112a-basic-archisketch', '112a-expanded-archisketch'],
  '168C': ['168c-basic-archisketch', '168c-expanded-archisketch'],
};

test('public catalogue retains 1,612 unique units across 15 buildings', () => {
  const records = allUnits();
  assert.equal(records.length, 1612);
  assert.equal(new Set(records.map(key)).size, 1612);
  assert.equal(UNIT_CATALOG_SOURCE.renovationState, 'unknown');
});

test('all 1,612 residential records match the retained CSV exactly across 15 buildings', sourceOptions, () => {
  assert.equal(sourceRows.length, 1723);
  assert.equal(residential.length, 1612);
  assert.deepEqual([...new Set(sourceRows.map(row => row['동']))].sort(), buildingIds);
  const records = allUnits();
  assert.equal(records.length, 1612);
  assert.equal(new Set(records.map(key)).size, 1612);
  assert.deepEqual(sorted(records), sorted(residential.map(expectedRecord)));
  assert.equal(UNIT_CATALOG_SOURCE.csvSha256, createHash('sha256').update(csvBytes).digest('hex'));
  assert.equal(UNIT_CATALOG_SOURCE.renovationState, 'unknown');
});

test('all 111 piloti and other-space cells are excluded from unit and floor lookup', sourceOptions, () => {
  assert.equal(otherCells.length, 111);
  assert.deepEqual(countBy(otherCells, '구분'), {'기타공간': 41, '필로티': 70});
  for (const row of otherCells) {
    assert.equal(lookupUnit(row['동'], Number(row['층']), row['호']), null, JSON.stringify(row));
    assert.ok(!getFloorUnits(row['동'], row['층']).some(unit => unit.unit === row['호']));
  }
});

// 12/6: 마감 모델은 검토된 정확한 타입(112A, 168C)에만 두고, 나머지 타입은 아키스케치 도면 구조 모델을 연다.
test('finished models stay on reviewed exact matches while other types open catalog structure models', () => {
  const counts = {};
  let structure = 0, none = 0;
  for (const record of allUnits()) {
    const tuple = `${record.type}/${record.supplyM2}/${record.exclusiveM2}`;
    const finished = tuple === '112.74A/112.74/84.97' ? '112A'
      : tuple === '168.95C/168.95/129.96' ? '168C' : null;
    const allowed = getUnitModelVariants(record);
    if (finished) {
      assert.equal(record.modelType, finished, key(record));
      assert.deepEqual([...allowed].sort(), [...variants[finished]].sort());
      counts[finished] = (counts[finished] || 0) + 1;
    } else if (allowed.length) {
      structure++;
      assert.ok(record.modelType, key(record));
      assert.ok(allowed.every(variant => /-(basic|expanded)-(catalog|archisketch)$/.test(variant)), key(record));
    } else {
      none++;
      assert.equal(record.modelType, null, key(record));
    }
  }
  assert.deepEqual(counts, {'168C': 19, '112A': 190});
  // 12/7 복층(114F, 225B, 269A, 313A) 17호도 복층 모델을 연결해 모든 호수에 평면이 있다. 318.75B-3은 B-2 모델을 임시로 쓴다.
  assert.equal(structure, 1612 - 209);
  assert.equal(none, 0);
});

test('building 101 retains its 110 actual catalog units and opens their catalog structure models', () => {
  const records = getBuildingUnits('101');
  assert.equal(records.length, 110);
  assert.deepEqual(countBy(records, 'type'), {'79.24E': 18, '78.68D': 20, '110.68E': 46, '110.66G': 26});
  assert.deepEqual(getFloorUnits('101', 26).map(row => row.unit).sort(), ['2604', '2605']);
  assert.equal(lookupUnit('101', 1, '103'), null);
  assert.equal(lookupUnit('101', 4, '401'), null);
  // 79.24E 확장형은 아키스케치에 78E로 올라 있다.
  const expected = {
    '79.24E': ['79e-basic-catalog', '78e-expanded-catalog'], '78.68D': ['78d-basic-catalog', '78d-expanded-catalog'],
    '110.68E': ['110e-basic-catalog', '110e-expanded-catalog'], '110.66G': ['110g-basic-catalog', '110g-expanded-catalog'],
  };
  for (const record of records) {
    assert.deepEqual([...getUnitModelVariants(record)], expected[record.type]);
    assert.equal(variantForUnit(record, '112a-basic-archisketch'), expected[record.type][0]);
    assert.equal(variantForUnit(record, '112a-expanded-archisketch'), expected[record.type][1]);
  }
});

test('types with one catalog layout fall back to it, and duplex types open their two-level models', () => {
  const first = type => allUnits().find(row => row.type === type);
  assert.deepEqual([...getUnitModelVariants(first('80.54B'))], ['80b-basic-catalog']);
  assert.equal(variantForUnit(first('80.54B'), '168c-expanded-archisketch'), '80b-basic-catalog');
  for (const [type, label] of [['114.2F', '114f'], ['225.87B', '225b'], ['269.16A', '269a'], ['313.8A', '313a']]) {
    assert.deepEqual([...getUnitModelVariants(first(type))], [`${label}-basic-catalog`, `${label}-expanded-catalog`], type);
  }
  const duplex = ACRO_STRUCTURE_MODELS.filter((model) => model.levels > 1);
  assert.equal(duplex.length, 8);
  // 12/14: 복층 8개는 마감본(finish-v1)을 연다. 구조본(catalog-duplex-v1)은 저장소에 그대로 있다.
  assert.ok(duplex.every((model) => model.finished && model.modelDir.endsWith('/finish-v1') && model.glbName.endsWith('-finish.glb')));
  // 12/14: 앱 전용 평형 6개(145F, 168D, 211A 기본형과 확장형)도 마감본을 연다. 같은 층 보기는 구조본을 쓴다.
  const appOnly = ACRO_STRUCTURE_MODELS.filter((model) => model.variant.endsWith('-archisketch'));
  assert.equal(appOnly.length, 6);
  for (const model of appOnly) assert.ok(model.finished && model.modelDir.endsWith('/finish-v1') && model.glbName.endsWith('-finish.glb'), model.variant);
});

test('floor lookup agrees with every source unit and accepts only exact floor values', () => {
  for (const building of buildingIds) {
    for (const floor of new Set(getBuildingUnits(building).map(row => row.floor))) {
      const expected = csvBytes
        ? residential.filter(row => row['동'] === building && Number(row['층']) === floor).map(expectedRecord)
        : getBuildingUnits(building).filter(row => row.floor === floor);
      assert.deepEqual(sorted(getFloorUnits(building, floor)), sorted(expected));
      assert.deepEqual(getFloorUnits(building, String(floor)), getFloorUnits(building, floor));
    }
  }
  const record = lookupUnit('100', 3, '305');
  assert.equal(record.type, '168.95C');
  assert.strictEqual(lookupUnit('100', '3', '305'), record);
  assert.equal(lookupUnit('100', 4, '305'), null);
  assert.equal(lookupUnit('100', 3, '9999'), null);
  assert.equal(lookupUnit('101', 3, '305').type, '110.66G');
  assert.deepEqual(getFloorUnits('100', 99), []);
});

test('invalid building, floor and raw unit inputs do not coerce into real selections', () => {
  for (const building of [undefined, null, 100, true, ['100'], {toString: () => '100'}, '', '0100', '100동', ' 100', '100 ', '115', '__proto__']) {
    assert.deepEqual(getBuildingUnits(building), []);
    assert.deepEqual(getFloorUnits(building, 3), []);
    assert.equal(lookupUnit(building, 3, '305'), null);
  }
  for (const floor of [undefined, null, false, [], ['3'], {}, '', '0', 0, -1, 3.5, NaN, Infinity, 3n, '03', '+3', '3.0', '3e0', ' 3', '3 ', '0x3', '3/305']) {
    assert.deepEqual(getFloorUnits('100', floor), []);
    assert.equal(lookupUnit('100', floor, '305'), null);
  }
  for (const unit of [undefined, null, 305, true, ['305'], {toString: () => '305'}, '', '0305', '305호', ' 305', '305 ', '3/305']) {
    assert.equal(lookupUnit('100', 3, unit), null);
  }
});

test('the same 318.75 square metre supply area keeps B-2 and B-3 as different literal types', () => {
  const records = ['318.75B-2', '318.75B-3'].map(type => {
    const source = allUnits().find(row => row.type === type);
    assert.ok(source);
    return lookupUnit(source.building, source.floor, source.unit);
  });
  assert.deepEqual(records.map(row => row.type), ['318.75B-2', '318.75B-3']);
  assert.equal(records[0].supplyM2, 318.75);
  assert.equal(records[1].supplyM2, 318.75);
  assert.notEqual(records[0].building, records[1].building);
  assert.deepEqual([...getUnitModelVariants(records[0])], ['318b-2-basic-catalog', '318b-2-expanded-catalog']);
  // B-3은 도면이 없어 같은 평면으로 추정되는 B-2 모델을 임시로 쓴다.
  assert.deepEqual([...getUnitModelVariants(records[1])], ['318b-2-basic-catalog', '318b-2-expanded-catalog']);
});

test('variant selection preserves a valid choice and carries basic preference across prepared types', () => {
  const records = Object.fromEntries(Object.keys(variants).map(type => [type, allUnits().find(row => row.modelType === type)]));
  for (const [type, record] of Object.entries(records)) {
    const [basic, expanded] = variants[type];
    assert.equal(variantForUnit(record, basic), basic);
    assert.equal(variantForUnit(record, expanded), expanded);
    assert.equal(variantForUnit(record, 'basic'), basic);
    for (const requested of [undefined, null, '', 'unrecognized', {}, 1]) {
      assert.equal(variantForUnit(record, requested), expanded);
    }
  }
  assert.equal(variantForUnit(records['112A'], variants['168C'][0]), variants['112A'][0]);
  assert.equal(variantForUnit(records['168C'], variants['112A'][0]), variants['168C'][0]);
  assert.equal(variantForUnit(records['112A'], variants['168C'][1]), variants['112A'][1]);
  assert.equal(variantForUnit(records['168C'], variants['112A'][1]), variants['168C'][1]);
});

test('model helpers reject copied, forged and otherwise invalid catalog records', () => {
  const supported = lookupUnit('100', 3, '305');
  const unsupported = lookupUnit('101', 3, '305');
  for (const record of [undefined, null, false, '168C', {}, {modelType: '168C'}, {...supported},
    {...unsupported, modelType: '168C'}, {...supported, building: '999'}, {...supported, floor: 4}]) {
    assert.deepEqual(getUnitModelVariants(record), []);
    assert.equal(variantForUnit(record, '168c-basic-archisketch'), null);
  }
});

test('readonly results prevent callers from changing future selections or supported variants', () => {
  const building = getBuildingUnits('100'), floor = getFloorUnits('100', 3);
  const record = lookupUnit('100', 3, '305'), allowed = getUnitModelVariants(record);
  const before = JSON.stringify(building);
  for (const result of [building, floor, record, allowed, getBuildingUnits('invalid')]) {
    assert.ok(Object.isFrozen(result));
  }
  assert.throws(() => { record.type = '112.74A'; }, TypeError);
  assert.throws(() => { record.modelType = '112A'; }, TypeError);
  assert.throws(() => building.pop(), TypeError);
  assert.throws(() => floor.push(record), TypeError);
  assert.throws(() => allowed.push('unreviewed-model'), TypeError);
  assert.equal(JSON.stringify(getBuildingUnits('100')), before);
  assert.strictEqual(lookupUnit('100', 3, '305'), record);
  assert.equal(variantForUnit(record, variants['168C'][0]), variants['168C'][0]);
});

// 12/7 registry: 복층 8개가 status structure로 바뀌었지만 층 전환 전까지는 빼고, 지역 단지 6곳은 단지투어 데이터를 가진다.
test('Acro catalog includes the eight duplex units, regional complexes stay single-level, and site-tour data loads', async () => {
  assert.equal(ACRO_CATALOG_UNITS.length, 53);
  const duplex = ACRO_CATALOG_UNITS.filter((unit) => (unit.levels?.length ?? 1) > 1).map((unit) => unit.unit_id.split('_').slice(0, 2).join('_')).sort();
  assert.deepEqual(duplex, ['114F_basic', '114F_expanded', '225B_basic', '225B_expanded', '269A_basic', '269A_expanded', '313A_basic', '313A_expanded']);
  assert.ok(REGIONAL_COMPLEXES.every((complex) => complex.units.length > 0));
  const ready = REGIONAL_COMPLEXES.filter((complex) => complex.siteReady).map((complex) => complex.id).sort();
  assert.deepEqual(ready, ['busan-haeundae-ipark', 'daegu-beomeo-doosan-weve-zenith', 'daejeon-doryong-smartcity-2',
    'gyeonggi-bundang-parkview', 'incheon-songdo-thesharp-firstworld', 'seoul-mapo-raemian-prugio']);
  for (const complex of REGIONAL_COMPLEXES.filter((c) => c.siteReady)) for (const unit of complex.units) {
    assert.ok(unit.preview && existsSync(fileURLToPath(unit.preview)), `${unit.variant} preview`);
    for (const key of ['variant', 'title', 'label', 'area_type', 'exclusive_m2', 'supply_m2', 'rooms']) assert.ok(unit[key] != null, `${unit.variant} ${key}`);
  }
  const songdo = regionalComplex('incheon-songdo-thesharp-firstworld').units.map((unit) => unit.preview);
  assert.equal(new Set(songdo).size, 2);
  const load = (url) => JSON.parse(readFileSync(new URL(url), 'utf8'));
  const mapo = await regionalSite('seoul-mapo-raemian-prugio', {load});
  assert.equal(mapo.complex.id, 'seoul-mapo-raemian-prugio');
  assert.equal(mapo.site.schema, 'cortex.site-context.v1');
  assert.equal(mapo.surroundings.schema, 'cortex.surroundings.v1');
  assert.ok(mapo.site.buildings.filter((building) => building.selectable).length >= 50);
  assert.equal(await regionalSite('seoul-mapo-raemian-prugio', {load: () => { throw new Error('cached'); }}), mapo);
  assert.equal(await regionalSite('acro-river-park'), null);
  assert.equal(await regionalSite('no-such-complex'), null);
});
