import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOURS } from '../../src/house-tours/tours.js';

// Inline the same first paint in both apps so it can render before either JS bundle arrives.
export function entryShell() {
  const files = Object.fromEntries(['bootstrap.js', 'shell.css', 'shell.html'].map(name =>
    [name, fileURLToPath(new URL('../../src/entry-shell/' + name, import.meta.url))]));
  return {
    name: 'cortex-entry-shell',
    buildStart() {
      for (const path of Object.values(files)) this.addWatchFile(path);
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes('<!-- entry-head -->')) return html;
        const script = readFileSync(files['bootstrap.js'], 'utf8')
          .replace('/* TOUR_IDS */ []', JSON.stringify(TOURS.map(tour => tour.id)));
        return html.replace('<!-- entry-head -->', () =>
          '<style>' + readFileSync(files['shell.css'], 'utf8') + '</style>\n<script>' + script + '</script>')
          .replace('<!-- entry-body -->', () => readFileSync(files['shell.html'], 'utf8'));
      },
    },
  };
}
