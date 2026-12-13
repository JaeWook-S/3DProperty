import * as THREE from 'three';

// 12/7 site look (S11): shells keep the surveyed OSM footprint and roof height. Windows, balconies,
// curtains and rooftop structures are illustrative. They show the building type, not a surveyed
// window schedule. The pattern is drawn by the wall shader, so a whole complex costs a few draw calls.

export const FACADE_KIND = Object.freeze({ roof: 0, balcony: 1, punched: 2, plain: 3, crown: 4, curtain: 5, brick: 6, ribbon: 7 });
const K = FACADE_KIND;
// Width of one repeated window module along a wall, in metres.
const MODULE_M = { [K.balcony]: 3.4, [K.punched]: 3, [K.plain]: 3, [K.crown]: 1.2, [K.curtain]: 1.6, [K.brick]: 2.6, [K.ribbon]: 3.2 };

// sRGB colours per complex: wall, accent (base stone and spandrels), glass, window frames and roof deck.
// `curtain` complexes are glass towers. Values before 12/7 were chosen by hand, not read from photographs.
// 12/7 photo check (public photos, reference only): Acro has a charcoal stone base over three storeys and dark
// grey window frames on white; Haeundae IPark silver-grey glass with bronze bands; Songdo First World cream
// stone corners against slate glass. Bundang is a medium-confidence match. Mapo, Daegu and Daejeon had no
// usable photo and keep their earlier values. podium: storeys of base stone on balcony, punched and curtain walls.
export const SITE_PALETTES = Object.freeze({
  'acro-river-park': { style: 'balcony', wall: 0xeeeeec, accent: 0x4a4d52, glass: 0x557580, frame: 0x5e6368, roof: 0x70757a, podium: 3 },
  'seoul-mapo-raemian-prugio': { style: 'balcony', wall: 0xeae2d2, accent: 0xa08a70, glass: 0x64717a, frame: 0xd2cab9, roof: 0x7f8a7f },
  'gyeonggi-bundang-parkview': { style: 'balcony', wall: 0xdcd2c0, accent: 0x8f8a80, glass: 0x667988, frame: 0xc9c6be, roof: 0x8a8f8b },
  'incheon-songdo-thesharp-firstworld': { style: 'curtain', wall: 0xd9cdb5, accent: 0x948a78, glass: 0x55697a, frame: 0xc9c1b0, roof: 0x9a9a94, podium: 2 },
  'busan-haeundae-ipark': { style: 'curtain', wall: 0xb9c2c6, accent: 0x4f4a44, glass: 0x7f9099, frame: 0xaab3b7, roof: 0x7d878c, podium: 2 },
  'daegu-beomeo-doosan-weve-zenith': { style: 'curtain', wall: 0xd3d5d5, accent: 0x6c7173, glass: 0x5e7280, frame: 0xb6babb, roof: 0x8a8e8e },
  'daejeon-doryong-smartcity-2': { style: 'balcony', wall: 0xe2dfd6, accent: 0x868b88, glass: 0x5f6e78, frame: 0xcfcec8, roof: 0x878c88 },
});
// Neighbours carry their own wall and roof colours per vertex, so the palette walls stay white.
export const NEIGHBOUR_PALETTE = Object.freeze({ style: 'balcony', wall: 0xffffff, accent: 0x8a8a86, glass: 0x5f6c75, frame: 0xd4d2cc, roof: 0xffffff });
export function sitePalette(site) { return SITE_PALETTES[site?.slug || 'acro-river-park'] || SITE_PALETTES['acro-river-park']; }

// Night (12/7): one value shared by every facade material, 0 by day and 1 at night. complex-context sets it;
// buildings loaded later pick it up because they hold the same uniform object.
export const FACADE_NIGHT = { value: 0 };

const FRAGMENT_HEAD = /* glsl */`
uniform vec3 uFacadeWall; uniform vec3 uFacadeAccent; uniform vec3 uFacadeGlass; uniform vec3 uFacadeFrame; uniform vec3 uFacadeRoof; uniform float uFacadePattern; uniform float uFacadePodium;
uniform float uFacadeNight;
varying vec4 vFacade; varying vec3 vFacadeTint;
// Light from lit rooms at night, set by facadePane and reduced by frames drawn over the pane.
float facadeLit; vec3 facadeLitColor;
float facadeHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float facadeNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(facadeHash(i), facadeHash(i + vec2(1., 0.)), f.x), mix(facadeHash(i + vec2(0., 1.)), facadeHash(i + vec2(1., 1.)), f.x), f.y); }
float facadeBox(vec2 q, vec4 r){ return step(r.x, q.x) * step(q.x, r.z) * step(r.y, q.y) * step(q.y, r.w); }
// Box-filtered coverage of the line |d| < w for a pixel footprint fw (12/7). Frames and joints are a few
// hundredths of a module wide: drawn with step() they hit or missed pixels and turned into a shimmering maze.
float facadeLine(float d, float w, float fw){ fw = max(fw, 1e-4); return clamp(min(d + .5 * fw, w) - max(d - .5 * fw, -w), 0., fw) / fw; }
float facadeGrid(float x, float w, float fw){ return facadeLine(fract(x + .5) - .5, w, fw); }
// A frame of width w just inside the unit square q; fw is the pixel footprint in q.
float facadeFrame(vec2 q, float w, vec2 fw){ float h = .5 * w;
  return max(max(facadeLine(q.x - h, h, fw.x), facadeLine(1. - q.x - h, h, fw.x)), max(facadeLine(q.y - h, h, fw.y), facadeLine(1. - q.y - h, h, fw.y))); }
// What shows through one pane: a drawn curtain, blinds, a dark room or a lit interior.
void facadePane(vec2 id, vec2 q, inout vec3 c, inout float r, inout float m){
  float h = facadeHash(id);
  c = uFacadeGlass; r = .14; m = .18;
  if (h < .30) { float side = facadeHash(id + 3.7) < .5 ? q.x : 1. - q.x; float cover = .2 + .65 * facadeHash(id + 9.1);
    if (side < cover) { c = mix(c, mix(vec3(.80, .76, .68), vec3(.6, .58, .54), facadeHash(id + 1.3)), .32); r = .3; m = .08; } }
  else if (h < .40) { c = mix(c, vec3(.74, .73, .70), .3 + .08 * step(.5, fract(q.y * 12.))); r = .3; m = .08; }
  else if (h < .76) { c *= .82; }
  else { c = mix(c, vec3(.42, .40, .36), .25); }
  c *= .93 + .14 * facadeHash(id + 5.5);
  // About a third of rooms lit at night, mostly warm and some cool white, brighter toward the ceiling light;
  // a curtain or blind dims it.
  facadeLit = step(facadeHash(id + 12.9), .34) * (.35 + .65 * facadeHash(id + 6.6)) * (h < .40 ? .5 : 1.) * (.6 + .5 * clamp(q.y, 0., 1.));
  facadeLitColor = facadeHash(id + 8.2) < .18 ? vec3(.78, .86, 1.) : mix(vec3(1., .55, .24), vec3(1., .74, .46), facadeHash(id + 4.4));
}
void facadePattern(out vec3 col, out float rough, out float metal){
  // Kind and seed are whole numbers. Rounding them stops interpolation error from scrambling the hashes.
  vec2 f = vFacade.xy; float kind = floor(vFacade.z + .5), seed = floor(vFacade.w + .5);
  vec3 wall = uFacadeWall * vFacadeTint;
  wall *= .95 + .07 * facadeNoise(vec2(f.x * 2.3 + seed * 7., f.y * .4));
  col = wall; rough = .84; metal = 0.; facadeLit = 0.; facadeLitColor = vec3(1.);
  // Derivatives are taken before any branch.
  vec2 fw2 = fwidth(f); float far = smoothstep(.06, .26, max(fw2.x, fw2.y));
  if (kind < .5) { col = uFacadeRoof * vFacadeTint * (.9 + .07 * facadeNoise(f * 3. + seed) + .06 * facadeNoise(f * 11. - seed)); rough = .92; return; }
  vec2 cell = floor(f), q = fract(f), id = cell + seed * 31.7;
  vec3 avg = wall; float avgR = .84, avgM = 0., avgLit = 0.;
  if (kind == 1.) {
    // Balcony front: slab edge, side piers, glass railing and sliding windows behind it.
    if (q.y > .085 && q.x > .045 && q.x < .955 && q.y < .975) {
      facadePane(id * 2. + vec2(step(.5, q.x), 0.), vec2(fract(q.x * 2.), (q.y - .085) / .89), col, rough, metal);
      if (q.y < .40) { col = mix(col, uFacadeGlass * 1.15 + .03, .35); rough = .1; }
      float frameMask = max(max(facadeLine(q.x - .5, .012, fw2.x), facadeLine(q.y - .86, .008, fw2.y)), facadeLine(q.y - .40, .012, fw2.y));
      col = mix(col, uFacadeFrame, frameMask); rough = mix(rough, .5, frameMask); metal = mix(metal, .2, frameMask); facadeLit *= 1. - frameMask;
    } else if (q.y <= .085) { col = wall * 1.03; rough = .7; }
    avg = mix(wall, uFacadeGlass * .85, .6); avgR = .3; avgM = .12; avgLit = .05;
  } else if (kind == 2.) {
    // Punched windows with a sill shadow (corridor and side walls).
    if (facadeBox(q, vec4(.2, .3, .8, .86)) > 0.) {
      vec2 pq = (q - vec2(.2, .3)) / vec2(.6, .56);
      facadePane(id, pq, col, rough, metal);
      vec2 fwp = fw2 / vec2(.6, .56);
      float fm = max(facadeFrame(pq, .03, fwp), facadeLine(pq.x - .5, .012, fwp.x));
      col = mix(col, uFacadeFrame, fm); rough = mix(rough, .5, fm); metal = mix(metal, .15, fm); facadeLit *= 1. - fm;
    } else if (facadeBox(q, vec4(.18, .26, .82, .3)) > 0.) { col = wall * .8; }
    avg = mix(wall, uFacadeGlass * .85, .3); avgR = .6; avgM = .06; avgLit = .025;
  } else if (kind == 3.) {
    // Plain gable or core wall: panel joints and a few small windows.
    float joint = min(1., facadeGrid(f.y - .005, .005, fw2.y) + .5 * facadeLine(q.x - .5, .006, fw2.x));
    col = wall * (1. - .07 * joint);
    if (mod(cell.x, 3.) == 1. && facadeBox(q, vec4(.32, .4, .68, .78)) > 0.) facadePane(id, (q - vec2(.32, .4)) / vec2(.36, .38), col, rough, metal);
    avg = wall * .97; avgR = .8; avgM = .03; avgLit = .005;
  } else if (kind == 4.) {
    // Rooftop crown: vertical fins with dark gaps.
    col = mix(wall * 1.04, wall * .42, facadeLine(fract(f.x + .275) - .5, .225, fw2.x)); rough = .7;
    avg = wall * .75; avgR = .75;
  } else if (kind == 5.) {
    // Curtain wall: spandrel panel, mullions, and a stone fin every fourth module.
    facadePane(id, vec2(q.x, (q.y - .13) / .87), col, rough, metal);
    float spandrel = 1. - step(.13, q.y);
    col = mix(col, uFacadeAccent * .8, spandrel); rough = mix(rough, .35, spandrel); metal = mix(metal, .3, spandrel);
    float frameMask = max(facadeGrid(f.x, .025, fw2.x), facadeLine(q.y - .13, .025, fw2.y));
    col = mix(col, uFacadeFrame, frameMask); rough = mix(rough, .45, frameMask); metal = mix(metal, .35, frameMask);
    float fin = (mod(cell.x, 4.) == 0. && q.x < .32) ? 1. : 0.;
    col = mix(col, wall, fin); rough = mix(rough, .8, fin); metal = mix(metal, 0., fin);
    facadeLit *= (1. - spandrel) * (1. - frameMask) * (1. - fin);
    avg = mix(uFacadeGlass * .9, wall, .22); avgR = .2; avgM = .16; avgLit = .06;
  } else if (kind == 6.) {
    // Low-rise brick or render with small white-framed windows.
    vec2 b = vec2(f.x * 13. + .5 * mod(floor(f.y * 37.), 2.), f.y * 37.);
    float mortar = max(step(.9, fract(b.x)), step(.84, fract(b.y)));
    vec3 brick = mix(wall * (.82 + .3 * facadeHash(floor(b))), vec3(.78, .76, .72), mortar * .7);
    col = mix(brick, wall * .97, smoothstep(.35, .9, max(fw2.x * 13., fw2.y * 37.))); rough = .9;
    if (facadeBox(q, vec4(.24, .34, .76, .84)) > 0.) {
      vec2 pq = (q - vec2(.24, .34)) / vec2(.52, .5);
      facadePane(id, pq, col, rough, metal);
      float fm = facadeFrame(pq, .05, fw2 / vec2(.52, .5)); col = mix(col, vec3(.86), fm); rough = mix(rough, .6, fm); metal = mix(metal, 0., fm); facadeLit *= 1. - fm;
    }
    avg = mix(wall * .95, uFacadeGlass, .2); avgR = .8; avgM = .1; avgLit = .02;
  } else {
    // Shops and offices: continuous window bands.
    if (q.y > .32 && q.y < .9) {
      facadePane(id, vec2(q.x, (q.y - .32) / .58), col, rough, metal); col *= .85;
      float mull = facadeGrid(f.x, .02, fw2.x); col = mix(col, uFacadeFrame * .8, mull); facadeLit *= 1. - mull;
    }
    avg = mix(wall, uFacadeGlass * .85, .5); avgR = .35; avgM = .12; avgLit = .04;
  }
  if (f.y < uFacadePodium && (kind == 1. || kind == 2. || kind == 5. || kind == 7.)) {
    // Lobby or shop storey: darker stone and tall glazing.
    col = uFacadeAccent * vFacadeTint * (.9 + .1 * facadeNoise(f * 6.)); rough = .6; metal = 0.; facadeLit = 0.;
    if (facadeBox(q, vec4(.08, 0., .92, .82)) > 0. && facadeHash(vec2(cell.x, seed)) < .55) {
      // Lobby and shop glazing: most of it stays lit at night.
      facadePane(id + 77., (q - vec2(.08, 0.)) / vec2(.84, .82), col, rough, metal); col *= .8; facadeLit = .35 + .5 * facadeLit;
    }
    avg = uFacadeAccent * .85; avgR = .5; avgM = .2; avgLit = .08;
  }
  // Ambient occlusion near the ground, and a filtered average where a module is only a few pixels wide.
  float base = mix(.8, 1., smoothstep(0., 2.2, f.y));
  col = mix(col, avg, far) * base; rough = mix(rough, avgR, far); metal = mix(metal, avgM, far);
  facadeLit = mix(facadeLit, avgLit, far) * uFacadeNight; facadeLitColor = mix(facadeLitColor, vec3(1., .62, .32), far);
}
`;

// One wall material per building keeps its own opacity and cutaway planes; the program is shared.
export function facadeMaterial(palette, options = {}) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .84, metalness: 0, ...options });
  const uniforms = {
    uFacadeWall: { value: new THREE.Color(palette.wall) }, uFacadeAccent: { value: new THREE.Color(palette.accent) },
    uFacadeGlass: { value: new THREE.Color(palette.glass) }, uFacadeFrame: { value: new THREE.Color(palette.frame) },
    uFacadeRoof: { value: new THREE.Color(palette.roof) }, uFacadePattern: { value: 1 }, uFacadePodium: { value: palette.podium ?? 1 },
    uFacadeNight: FACADE_NIGHT,
  };
  material.userData.facadeUniforms = uniforms;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 facade; attribute vec3 facadeTint; varying vec4 vFacade; varying vec3 vFacadeTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade; vFacadeTint = facadeTint;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 facadeColor; float facadeRough, facadeMetal; facadePattern(facadeColor, facadeRough, facadeMetal);\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * facadeColor, uFacadePattern);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, facadeRough, uFacadePattern);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, facadeMetal, uFacadePattern);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += facadeLitColor * facadeLit * uFacadePattern * .8;');
  };
  material.customProgramCacheKey = () => 'site-facade-v2';
  return material;
}

export function signedArea(points) {
  return points.reduce((sum, [x, z], i) => { const [bx, bz] = points[(i + 1) % points.length]; return sum + x * bz - bx * z; }, 0);
}
function inside([x, z], points) {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i], [bx, bz] = points[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) result = !result;
  }
  return result;
}
// Korean apartments face south with full balconies; north and side walls carry smaller windows.
export function edgeKind(nx, nz, length, style) {
  if (length < 3.2) return K.plain;
  if (style === 'curtain') return K.curtain;
  if (nz > .42) return K.balcony;
  return length < 7 ? K.plain : K.punched;
}

export function facadeBuffer() { return { position: [], normal: [], facade: [], tint: [] }; }
function pushVertex(out, p, n, uv, kind, seed, tint) {
  out.position.push(p[0], p[1], p[2]); out.normal.push(n[0], n[1], n[2]);
  out.facade.push(uv[0], uv[1], kind, seed); out.tint.push(tint[0], tint[1], tint[2]);
}
// Winding follows the requested normal, whatever the footprint orientation.
function pushTriangle(out, p, uv, n, kind, seed, tint) {
  const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
  const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  for (const i of facing >= 0 ? [0, 1, 2] : [0, 2, 1]) pushVertex(out, p[i], n, uv[i], kind, seed, tint);
}
export function pushQuad(out, p, uv, n, kind, seed, tint) {
  pushTriangle(out, [p[0], p[1], p[2]], [uv[0], uv[1], uv[2]], n, kind, seed, tint);
  pushTriangle(out, [p[0], p[2], p[3]], [uv[0], uv[2], uv[3]], n, kind, seed, tint);
}
// A vertical wall strip from a to b ([x, z]) between y0 and y1.
function pushWall(out, a, b, y0, y1, n, u1, v0, v1, kind, seed, tint, u0 = 0) {
  pushQuad(out, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], n, kind, seed, tint);
}
function pushCap(out, points, y, seed, tint) {
  const contour = points.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const p = [a, b, c].map(i => [points[i][0], y, points[i][1]]);
    pushTriangle(out, p, p.map(([x, , z]) => [x / 6, z / 6]), [0, 1, 0], K.roof, seed, tint);
  }
}

// Flush walls (12/7): two prisms whose walls lie in one plane and face the same way draw the same pixels
// and fight in the depth buffer. The lower prism (the later one at equal height) leaves out the shared
// stretch. prisms: [{points, height}]. Returns per prism null or a Map of edge index to [[from, to], ...]
// in metres along that edge.
export function flushCuts(prisms, cell = 40) {
  const edges = [], grid = new Map(), cuts = prisms.map(() => null), seen = new Set();
  prisms.forEach(({ points, height }, owner) => {
    const sign = Math.sign(signedArea(points)) || 1;
    for (let index = 0; index < points.length; index++) {
      const a = points[index], b = points[(index + 1) % points.length], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < .3) continue;
      const edge = { id: edges.length, owner, index, a, length, height, ux: dx / length, uz: dz / length, nx: dz / length * sign, nz: -dx / length * sign };
      edges.push(edge);
      for (let gx = Math.floor(Math.min(a[0], b[0]) / cell); gx <= Math.floor(Math.max(a[0], b[0]) / cell); gx++)
        for (let gz = Math.floor(Math.min(a[1], b[1]) / cell); gz <= Math.floor(Math.max(a[1], b[1]) / cell); gz++) {
          const key = `${gx},${gz}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(edge);
        }
    }
  });
  const along = (edge, p) => (p[0] - edge.a[0]) * edge.ux + (p[1] - edge.a[1]) * edge.uz;
  const point = (edge, t) => [edge.a[0] + edge.ux * t, edge.a[1] + edge.uz * t];
  for (const list of grid.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const e = list[i], f = list[j], key = e.id < f.id ? `${e.id}:${f.id}` : `${f.id}:${e.id}`;
    if (e.owner === f.owner || e.nx * f.nx + e.nz * f.nz < .999 || seen.has(key)) continue;
    seen.add(key);
    const fb = point(f, f.length), off = p => (p[0] - e.a[0]) * e.nx + (p[1] - e.a[1]) * e.nz;
    if (Math.abs(off(f.a)) > .05 || Math.abs(off(fb)) > .05) continue;
    const lo = Math.max(0, Math.min(along(e, f.a), along(e, fb))), hi = Math.min(e.length, Math.max(along(e, f.a), along(e, fb)));
    if (hi - lo < .05) continue;
    const loser = e.height < f.height - .01 ? e : f.height < e.height - .01 ? f : e.owner > f.owner ? e : f;
    const s = along(loser, point(e, lo)), t = along(loser, point(e, hi));
    const map = cuts[loser.owner] ??= new Map();
    if (!map.has(loser.index)) map.set(loser.index, []);
    map.get(loser.index).push([Math.min(s, t), Math.max(s, t)]);
  }
  return cuts;
}
// [from, to] stretches of an edge left after removing the cut ones.
function wallSpans(length, cut) {
  if (!cut?.length) return [[0, length]];
  const spans = []; let start = 0;
  for (const [from, to] of [...cut].sort((p, q) => p[0] - q[0])) {
    if (from - start > .05) spans.push([start, Math.min(from, length)]);
    start = Math.max(start, to);
  }
  if (length - start > .05) spans.push([start, length]);
  return spans;
}

// Walls with facade coordinates (modules along the edge, storeys up) and a roof cap, appended to `out`.
// cuts: this prism's entry from flushCuts; a cut wall keeps the window grid of the whole edge.
export function appendPrism(out, points, { height, storey, seed = 0, tint = [1, 1, 1], roofTint = tint, kindFor, roof = true, cuts = null }) {
  const sign = Math.sign(signedArea(points)) || 1;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length < .05) continue;
    const nx = dz / length * sign, nz = -dx / length * sign, kind = kindFor(nx, nz, length);
    const modules = Math.max(1, Math.round(length / MODULE_M[kind])), at = t => [a[0] + dx * t / length, a[1] + dz * t / length];
    for (const [from, to] of wallSpans(length, cuts?.get(i)))
      pushWall(out, at(from), at(to), 0, height, [nx, 0, nz], modules * to / length, 0, height / storey, kind, seed, tint, modules * from / length);
  }
  if (roof) pushCap(out, points, height, seed, roofTint);
  return out;
}
export function bufferGeometry(out) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('facade', new THREE.Float32BufferAttribute(out.facade, 4));
  geometry.setAttribute('facadeTint', new THREE.Float32BufferAttribute(out.tint, 3));
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();
  return geometry;
}
// Contact shade (12/7): a soft dark skirt on the ground around a footprint, the ambient occlusion a wall
// casts on the paving beside it. Fixed geometry, so it costs nothing per frame. Convex corners get one wedge;
// at concave corners the skirts overlap and come out darker, as they do in life.
// items: [{points, width, alpha}] with width in metres and alpha at the wall, or [{disc: [x, z, radius], alpha}]
// for the shade under a tree crown.
export function contactShadeGeometry(items, y = .13) {
  const position = [], color = [];
  const push = (x, z, alpha) => { position.push(x, y, z); color.push(.05, .06, .05, alpha); };
  for (const { points, width, alpha, disc } of items) {
    if (disc) {
      const [x, z, radius] = disc;
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2;
        push(x, z, alpha); push(x + Math.cos(a) * radius, z + Math.sin(a) * radius, 0); push(x + Math.cos(b) * radius, z + Math.sin(b) * radius, 0); }
      continue;
    }
    const n = points.length, sign = Math.sign(signedArea(points)) || 1, normals = [];
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
      normals.push([dz / length * sign, -dx / length * sign]);
    }
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n], [nx, nz] = normals[i], [mx, mz] = normals[(i + 1) % n];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05) continue;
      push(a[0], a[1], alpha); push(b[0], b[1], alpha); push(b[0] + nx * width, b[1] + nz * width, 0);
      push(a[0], a[1], alpha); push(b[0] + nx * width, b[1] + nz * width, 0); push(a[0] + nx * width, a[1] + nz * width, 0);
      if ((nx * mz - nz * mx) * sign > 1e-6) { push(b[0], b[1], alpha); push(b[0] + nx * width, b[1] + nz * width, 0); push(b[0] + mx * width, b[1] + mz * width, 0); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  geometry.computeBoundingSphere();
  return geometry;
}
export function contactShadeMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
}

export function shellGeometry(part, storey, palette, seed = 0, cuts = null) {
  return bufferGeometry(appendPrism(facadeBuffer(), part.footprint_m, { height: part.height_m, storey, seed, cuts, kindFor: (nx, nz, length) => edgeKind(nx, nz, length, palette.style) }));
}

// Balcony slab edges and rooftop parapets, crowns and stair cores. Slabs stay inside the surveyed
// height; rooftop structures sit on the roof (crown up to 4 m, cores 4.2 m).
export function createFacade(record, materials, palette = SITE_PALETTES['acro-river-park'], seed = 0) {
  const storey = record.height_m / record.levels;
  const slabs = facadeBuffer(), roofs = facadeBuffer(), white = [1, 1, 1];
  let windowCount = 0;
  const covered = (part, point, y) => record.parts.some(other => other !== part && other.height_m >= y - .1 && inside(point, other.footprint_m));
  for (const part of record.parts) {
    const points = part.footprint_m, sign = Math.sign(signedArea(points)) || 1, tall = part.levels >= 20;
    for (let edge = 0; edge < points.length; edge++) {
      const [ax, az] = points[edge], [bx, bz] = points[(edge + 1) % points.length];
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
      if (length < 1.2) continue;
      const ux = dx / length, uz = dz / length, nx = uz * sign, nz = -ux * sign;
      const kind = edgeKind(nx, nz, length, palette.style), bays = Math.max(1, Math.floor(length / 2.7));
      const at = t => [ax + dx * t + nx * .15, az + dz * t + nz * .15];
      const depth = kind === K.balcony ? .34 : kind === K.curtain ? .12 : 0;
      for (let level = 0; level < part.levels; level++) {
        const bottom = level * storey, top = Math.min((level + 1) * storey, part.height_m);
        if (top - bottom < 1.5) continue;
        // Window count keeps the 2.7 m bay rule: bays hidden by a taller adjoining part do not count.
        for (let col = 0; col < bays; col++) if (!covered(part, at((col + .5) / bays), top)) windowCount++;
        if (!depth || level === 0 || covered(part, at(.5), top)) continue;
        const a = [ax - ux * depth, az - uz * depth], b = [bx + ux * depth, bz + uz * depth];
        const ao = [a[0] + nx * depth, a[1] + nz * depth], bo = [b[0] + nx * depth, b[1] + nz * depth], y0 = bottom - .11, y1 = bottom + .11;
        pushWall(slabs, ao, bo, y0, y1, [nx, 0, nz], 1, 0, 0, K.plain, seed, white);
        pushQuad(slabs, [[a[0], y1, a[1]], [b[0], y1, b[1]], [bo[0], y1, bo[1]], [ao[0], y1, ao[1]]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 1, 0], K.plain, seed, white);
        pushQuad(slabs, [[a[0], y0, a[1]], [b[0], y0, b[1]], [bo[0], y0, bo[1]], [ao[0], y0, ao[1]]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0, -1, 0], K.plain, seed, white);
      }
      // Parapet or crown along roof edges that no taller part covers.
      if (!covered(part, at(.5), part.height_m + .5)) {
        const crown = tall ? 4 : 1.1, crownKind = tall ? K.crown : K.plain;
        pushWall(roofs, [ax, az], [bx, bz], part.height_m, part.height_m + crown, [nx, 0, nz], Math.max(1, Math.round(length / MODULE_M[crownKind])), .02, tall ? 1 : .3, crownKind, seed, white);
      }
    }
    // One stair and lift core on each sizeable roof.
    const area = Math.abs(signedArea(points)) / 2;
    if (area > 150 && part.levels >= 5) {
      const cx = points.reduce((s, p) => s + p[0], 0) / points.length, cz = points.reduce((s, p) => s + p[1], 0) / points.length;
      let longest = 0, angle = 0;
      for (let i = 0; i < points.length; i++) { const [px, pz] = points[i], [qx, qz] = points[(i + 1) % points.length], l = Math.hypot(qx - px, qz - pz); if (l > longest) { longest = l; angle = Math.atan2(qz - pz, qx - px); } }
      const w = Math.min(9, Math.max(4, Math.sqrt(area) * .3)) / 2, d = w * .75, c = Math.cos(angle), s = Math.sin(angle);
      const corners = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
      if (corners.every(p => inside(p, points)) && !record.parts.some(other => other !== part && other.height_m > part.height_m && inside([cx, cz], other.footprint_m))) {
        const core = facadeBuffer();
        appendPrism(core, corners, { height: 4.2, storey: 4.2, seed, kindFor: () => K.plain });
        for (let i = 1; i < core.position.length; i += 3) core.position[i] += part.height_m;
        for (const key of Object.keys(roofs)) roofs[key].push(...core[key]);
      }
    }
  }
  const group = new THREE.Group(); group.name = 'Illustrative facade / balcony slabs and rooftop structures';
  const slabMesh = new THREE.Mesh(bufferGeometry(slabs), materials.slab); slabMesh.name = 'Facade balcony slabs'; slabMesh.receiveShadow = true;
  const roofMesh = new THREE.Mesh(bufferGeometry(roofs), materials.roof); roofMesh.name = 'Rooftop parapets, crowns and cores'; roofMesh.receiveShadow = roofMesh.castShadow = true;
  group.add(slabMesh, roofMesh);
  group.userData.windowCount = windowCount;
  return group;
}
