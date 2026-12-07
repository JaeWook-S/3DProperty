import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, BoxGeometry, PlaneGeometry, MeshStandardMaterial, Texture, RepeatWrapping, SRGBColorSpace } from 'three';
import { prepareThemeSurfaces, WALL_MATERIAL } from '../src/walkthrough/theme-surfaces.js';
import { FinishLibrary } from '../src/walkthrough/finishes.js';
import { REGIONAL_PLANS, takesThemes } from '../src/concepts/unit-zones.js';

// A regional structure model as the loader hands it over: one ivory material on walls, ceiling
// and base, flat review colours on the floors, no texture coordinates anywhere.
function model() {
  const ivory = new MeshStandardMaterial({ name: 'Structure / ivory', color: 0xd6d4c7 });
  const floorMaterial = (name) => new MeshStandardMaterial({ name: `Review / ${name} floor`, color: 0xaba387 });
  const floors = { living: floorMaterial('living'), bedroom: floorMaterial('bedroom'), balcony: floorMaterial('balcony'), wet: floorMaterial('wet') };
  const group = new Group();
  const add = (id, component, material, geometry = new BoxGeometry(1, 1, 1)) => {
    geometry.deleteAttribute('uv');
    const mesh = new Mesh(geometry, material);
    Object.assign(mesh.userData, { object_id: id, component });
    group.add(mesh);
    return mesh;
  };
  const flat = (width, depth) => new PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(3, 0, 5);
  return { group, ivory, floors,
    walls: [add('Wall/layer-00/00', 'wall', ivory), add('Wall/layer-00/01', 'wall', ivory)],
    ceiling: add('Ceiling/00', 'ceiling', ivory), base: add('Base/00', 'base', ivory),
    living: add('Floor/living-kitchen-hall', 'floor', floors.living, flat(4, 6)), bedroom: add('Floor/bedroom-01', 'floor', floors.bedroom, flat(3, 3)),
    balcony: add('Floor/balcony-01', 'floor', floors.balcony, flat(2, 1)), bath: add('Floor/bathroom-01', 'floor', floors.wet, flat(2, 2)) };
}

test('walls get their own material; ceiling and base keep the shared one', () => {
  const m = model();
  assert.deepEqual(prepareThemeSurfaces(m.group), { walls: 2, floors: 2 });
  assert.equal(m.walls[0].material.name, WALL_MATERIAL);
  assert.equal(m.walls[0].material, m.walls[1].material, 'one wall material for the whole home');
  assert.notEqual(m.walls[0].material, m.ivory);
  assert.equal(m.walls[0].material.color.getHex(), m.ivory.color.getHex(), 'same colour until a theme tints it');
  assert.equal(m.ceiling.material, m.ivory);
  assert.equal(m.base.material, m.ivory);
  // A wall tint leaves the ceiling as it was.
  m.walls[0].material.color.set('#3c3d3f');
  assert.equal(m.ceiling.material.color.getHex(), 0xd6d4c7);
  assert.deepEqual(prepareThemeSurfaces(m.group), { walls: 0, floors: 0 }, 'a second pass changes nothing');
});

test('living and bedroom floors get plank coordinates in metres; balcony and bathroom floors do not', () => {
  const m = model();
  prepareThemeSurfaces(m.group);
  for (const mesh of [m.living, m.bedroom]) {
    const { position, uv } = mesh.geometry.attributes;
    assert.equal(uv.count, position.count);
    for (let i = 0; i < position.count; i++) assert.deepEqual([uv.getX(i), uv.getY(i)], [position.getX(i), position.getZ(i)]);
  }
  assert.equal(m.balcony.geometry.attributes.uv, undefined);
  assert.equal(m.bath.geometry.attributes.uv, undefined);
});

test('floor finishes reach regional living and bedroom floors only, and 원본 마감 puts them back', async () => {
  const m = model();
  prepareThemeSurfaces(m.group);
  const library = new FinishLibrary({ capabilities: { getMaxAnisotropy: () => 8 } });
  const assets = { oak: new Texture(), limestone: new Texture() };
  for (const map of Object.values(assets)) { map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping; }
  library.preload = async () => assets;
  await library.apply(m.group, 'walnut');
  for (const material of [m.floors.living, m.floors.bedroom]) {
    assert.ok(material.map, `${material.name} takes the plank texture`);
    assert.equal(material.map.repeat.x, 1 / 1.2, 'one plank image per 1.2 m');
    assert.equal(material.color.getHex(), 0x8e7a6a, 'walnut tint');
  }
  for (const material of [m.floors.balcony, m.floors.wet, m.ivory, m.walls[0].material]) {
    assert.equal(material.map, null, `${material.name} stays as modelled`);
  }
  await library.apply(m.group, 'original');
  assert.equal(m.floors.living.map, null);
  assert.equal(m.floors.living.color.getHex(), 0xaba387);
});

test('the eight regional units take themes; other structure models do not', () => {
  for (const key of REGIONAL_PLANS) assert.equal(takesThemes(key), true, key);
  for (const key of ['145f-basic-archisketch', '110e-basic-catalog', '168c-basic-archisketch', 'no-such-plan']) assert.equal(takesThemes(key), false, key);
  // The finished plans take themes by their own rule (src/concepts/concept-panel.js), not this one.
  assert.equal(takesThemes('112a-expanded-archisketch'), false);
});
