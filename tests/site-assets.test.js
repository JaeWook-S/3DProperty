import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from 'esbuild';

const root = new URL('../', import.meta.url);
const cssFiles = (dir) => readdirSync(new URL(dir, root), { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => join(dir, f));

// A stylesheet esbuild warns about has a rule the browser drops (2026-12-08: a touch-screen rule in
// concepts.css lost its declarations and was ignored); the build prints the same warning.
test('every stylesheet of the viewer and the map service parses without warnings', () => {
  const files = [...cssFiles('src'), ...cssFiles('apps/web/src')];
  assert.ok(files.length > 20);
  for (const file of files) {
    const { warnings } = transformSync(readFileSync(new URL(file, root), 'utf8'), { loader: 'css' });
    assert.deepEqual(warnings.map((w) => `${w.location?.line}: ${w.text}`), [], file);
  }
});

// Without an icon the browser asks for /favicon.ico on every page and logs a 404.
test('the viewer and the map service each name a site icon that is served', () => {
  for (const app of ['', 'apps/web/']) {
    const html = readFileSync(new URL(`${app}index.html`, root), 'utf8');
    const href = html.match(/<link[^>]+rel="icon"[^>]+href="([^"]+)"/)?.[1];
    assert.ok(href, `${app}index.html has <link rel="icon">`);
    assert.ok(href.startsWith('data:') || existsSync(new URL(`${app}public/${href.replace(/^\.?\//, '')}`, root)), `${app}public has ${href}`);
  }
});
