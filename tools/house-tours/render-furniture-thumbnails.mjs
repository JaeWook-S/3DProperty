// Renders the 인테리어 → 가구 list thumbnails of the 집들이 pieces ahead (2026-12-13, iPad).
// The list used to download every set GLB and render each thumbnail in the page (a second WebGL
// context and a PNG encode per piece: 92 MB and ~7 s on an iPad-speed CPU). This renders the same
// picture with the same function (src/walkthrough/furniture-thumbnail.js) from the full GLBs and
// saves a small WebP per listed kind to assets/house-tours/thumbnails/<kind>.webp.
//
// Usage (dev server running: npm run dev):
//   node tools/house-tours/render-furniture-thumbnails.mjs [--base http://127.0.0.1:5173] [--only kind,kind]
// PW_EXECUTABLE=/path/to/chrome picks a browser other than Playwright's own (a cloud container).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'assets/house-tours/thumbnails');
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
const images = await page.evaluate(async ({ size, only }) => {
  const { TOUR_MODELS, tourCatalogKind, loadTourFurniture, installTourTemplates } = await import('/src/concepts/tour-furniture.js');
  const { createFurnitureThumbnail } = await import('/src/walkthrough/furniture-thumbnail.js');
  const kinds = Object.keys(TOUR_MODELS).filter((kind) => tourCatalogKind(kind) === kind && (!only.length || only.includes(kind)));
  await loadTourFurniture(undefined, kinds, { assets: 'full' });
  const groups = new Map();
  installTourTemplates({ addTemplate: (kind, { group }) => groups.set(kind, group) });
  const render = createFurnitureThumbnail(size), result = {};
  for (const kind of kinds) result[kind] = render(groups.get(kind));
  return result;
}, { size: SIZE, only });
fs.mkdirSync(out, { recursive: true });
let bytes = 0;
for (const [kind, url] of Object.entries(images)) {
  const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  if (!url.startsWith('data:image/webp')) throw new Error(`${kind}: the browser did not encode WebP`);
  fs.writeFileSync(path.join(out, `${kind}.webp`), data);
  bytes += data.length;
}
console.log(`${Object.keys(images).length} thumbnails, ${(bytes / 1024).toFixed(0)} KB → ${path.relative(root, out)}`);
await browser.close();
