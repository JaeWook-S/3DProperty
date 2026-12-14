// Renders the 인테리어 → 가구 list thumbnails ahead (2026-12-13, iPad). The list used to download
// every 집들이 GLB and render each thumbnail in the page (a second WebGL context and a PNG encode
// per piece: 92 MB and ~7 s on an iPad-speed CPU). This renders the same picture with the same
// function (src/walkthrough/furniture-thumbnail.js) and saves small WebPs:
//   assets/house-tours/thumbnails/<kind>.webp                 each listed 집들이 piece (full GLBs)
//   assets/furniture/plan-thumbnails/<variant>/<kind>.webp    the furniture a plan's own model has
//                                                             (112A, 168C: sofa, coffee table, ...)
//
// Usage (dev server running: npm run dev):
//   node tools/house-tours/render-furniture-thumbnails.mjs [--base http://127.0.0.1:5173] [--only kind,kind] [--plans-only | --tours-only]
// PW_EXECUTABLE=/path/to/chrome picks a browser other than Playwright's own (a cloud container).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'assets/house-tours/thumbnails'), plansOut = path.join(root, 'assets/furniture/plan-thumbnails');
// The plans whose own model carries furniture the list offers (staging_kind in the GLB).
const PLANS = ['112a-basic-archisketch', '112a-expanded-archisketch', '168c-basic-archisketch', '168c-expanded-archisketch'];
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const BASE = option('base', 'http://127.0.0.1:5173');
const only = option('only', '')?.split(',').filter(Boolean) ?? [];
// 300×200: three cards across the iPad's sidebar at 2× pixels; the 3:2 frame of the live thumbnails.
const SIZE = { width: 300, height: 200, type: 'image/webp', quality: 0.82 };

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
// A blank page on the dev server's origin, so the modules below load through Vite.
await page.route(`${BASE}/__furniture-thumbnails`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>thumbnails</title>' }));
await page.goto(`${BASE}/__furniture-thumbnails`);
const images = args.includes('--plans-only') ? {} : await page.evaluate(async ({ size, only }) => {
  const { TOUR_MODELS, LISTED_PARTS, tourCatalogKind, loadTourFurniture, installTourTemplates } = await import('/src/concepts/tour-furniture.js');
  const { createFurnitureThumbnail } = await import('/src/walkthrough/furniture-thumbnail.js');
  // 12/14: frames, the wall shelf and pendants are listed too (LISTED_PARTS).
  const kinds = [...Object.keys(TOUR_MODELS).filter((kind) => tourCatalogKind(kind) === kind), ...Object.keys(LISTED_PARTS)].filter((kind) => !only.length || only.includes(kind));
  await loadTourFurniture(undefined, kinds, { assets: 'full' });
  const groups = new Map();
  installTourTemplates({ addTemplate: (kind, { group }) => groups.set(kind, group) });
  const render = createFurnitureThumbnail(size), result = {};
  for (const kind of kinds) result[kind] = render(groups.get(kind));
  return result;
}, { size: SIZE, only });
function save(dir, images) {
  fs.mkdirSync(dir, { recursive: true });
  let bytes = 0;
  for (const [kind, url] of Object.entries(images)) {
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (!url.startsWith('data:image/webp')) throw new Error(`${kind}: the browser did not encode WebP`);
    fs.writeFileSync(path.join(dir, `${kind}.webp`), data);
    bytes += data.length;
  }
  console.log(`${Object.keys(images).length} thumbnails, ${(bytes / 1024).toFixed(0)} KB → ${path.relative(root, dir)}`);
}
if (!args.includes('--plans-only')) save(out, images);
// A plan's own pieces: the templates its model registers (src/walkthrough/staging-assets.js); the
// ones added in code (kit, 집들이, catalog pieces) have ids starting with 'template-'.
for (const plan of args.includes('--tours-only') ? [] : PLANS) {
  const viewer = await browser.newPage();
  viewer.on('pageerror', (error) => console.error(plan, error.message));
  await viewer.routeWebSocket('**/*', (socket) => socket.close());
  await viewer.goto(`${BASE}/?studio=1&test=1&quality=light&entry=overview&variant=${plan}`);
  await viewer.waitForFunction((key) => window.__surfaceMaterials && window.__walkthrough?.getState().variant === key && document.body.dataset.loadState === 'ready', plan, { timeout: 180000 });
  const own = await viewer.evaluate(async ({ size, only }) => {
    const { createFurnitureThumbnail } = await import('/src/walkthrough/furniture-thumbnail.js');
    const render = createFurnitureThumbnail(size), result = {};
    for (const [kind, template] of window.__surfaceMaterials.getActive().staging.templates) {
      if (!template.id.startsWith('template-') && (!only.length || only.includes(kind))) result[kind] = render(template.group);
    }
    return result;
  }, { size: SIZE, only });
  save(path.join(plansOut, plan), own);
  await viewer.close();
}
await browser.close();
