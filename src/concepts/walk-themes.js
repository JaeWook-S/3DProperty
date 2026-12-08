// Theme switcher shown while walking (W7-06): try the recommended concepts and their
// colors from inside the unit. A small bar shows the current theme and color; number
// keys switch themes and C the color without opening anything, and T (or a click) opens
// the full list. Walking by touch, the bar sits top-left and the list opens below it.

function element(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) if (child !== null && child !== undefined) node.append(child);
  return node;
}

const dots = (colors) => element('span', { class: 'wt-dots', 'aria-hidden': 'true' },
  ['fabric', 'wood', 'accent'].map((slot) => element('i', { style: `background:${colors[slot]}` })));

// `concepts`: the themes offered ({ id, short, palettes }); `known`: others that may be applied
// already (shown by name, not offered).
export function createWalkThemes({ hooks, concepts, known = [], palettes, applied, choose, choosePalette }) {
  // `pending`: a 집들이 chosen while its furniture still loads; it is applied a moment later.
  let open = false, flashTimer, pending = null;
  const root = element('section', { id: 'walk-themes', 'aria-label': '테마', hidden: true });
  const toggle = element('button', { type: 'button', class: 'wt-toggle', 'aria-keyshortcuts': 'T', 'aria-expanded': 'false', 'aria-controls': 'wt-body', onclick: () => setOpen(!open) });
  const cycle = element('button', { type: 'button', class: 'wt-cycle', 'aria-keyshortcuts': 'C', onclick: () => cyclePalette() });
  const bar = element('div', { class: 'wt-bar' }, toggle, cycle);
  const body = element('div', { id: 'wt-body', class: 'wt-body' });
  const flash = element('p', { class: 'wt-flash', role: 'status', 'aria-live': 'polite' });
  root.append(flash, body, bar);
  // Above the touch-walking layer (z-index 30) and the minimap so taps reach the buttons.
  document.body.append(root);

  const find = (id) => concepts.find((c) => c.id === id) ?? known.find((c) => c.id === id) ?? null;
  const name = (id) => (id ? find(id)?.short ?? '테마' : '기본 배치');

  function setOpen(next) {
    open = next;
    root.dataset.open = String(open);
    toggle.setAttribute('aria-expanded', String(open));
  }

  function select(conceptId) {
    if ((applied()?.concept ?? null) === conceptId) return;
    choose(conceptId);
    // Announced once it is on (render() catches the late apply), never the theme it replaces.
    if ((applied()?.concept ?? null) === conceptId) { pending = null; say(); }
    else { pending = conceptId; say(`${name(conceptId)} 불러오는 중…`, 8000); }
  }
  function cyclePalette() {
    const now = applied();
    if (!now) return;
    const list = find(now.concept)?.palettes ?? [];
    if (!list.length) return;
    choosePalette(list[(list.indexOf(now.palette) + 1) % list.length]);
    say();
  }
  function say(text = null, hold = 1800) {
    const now = applied();
    flash.textContent = text ?? (now ? `${name(now.concept)} ${palettes[now.palette].name}` : '기본 배치로 돌아왔어요');
    flash.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => flash.classList.remove('show'), hold);
  }

  function render() {
    const now = applied();
    const current = now?.concept ?? null;
    if (pending !== null && current === pending) { pending = null; say(); }
    toggle.replaceChildren(element('span', { class: 'wt-label', text: '테마' }), element('strong', { text: name(current) }));
    cycle.disabled = !now;
    cycle.setAttribute('aria-label', now ? `색감 바꾸기 (지금 ${palettes[now.palette].name})` : '색감');
    cycle.replaceChildren(...(now ? [dots(palettes[now.palette].colors), element('kbd', { text: 'C' })] : []));
    const options = [null, ...concepts.map((c) => c.id)].map((id, index) => element('button', {
      type: 'button', role: 'radio', class: 'wt-theme', 'data-theme': id ?? 'base', 'aria-checked': String(id === current),
      onclick: () => select(id) },
    index < 9 ? element('kbd', { text: String(index + 1) }) : null, element('span', { text: name(id) })));
    const list = now ? find(now.concept)?.palettes ?? [] : [];
    // No 색감 row without a theme: a bare null would show as the text "null".
    body.replaceChildren(...[
      element('div', { class: 'wt-head' },
        element('strong', { text: '테마' }),
        element('button', { type: 'button', class: 'wt-close', 'aria-label': '테마 닫기', onclick: () => setOpen(false), text: '✕' })),
      element('div', { class: 'wt-themes', role: 'radiogroup', 'aria-label': '테마' }, options),
      list.length ? element('div', { class: 'wt-palettes', role: 'radiogroup', 'aria-label': '색감' },
        element('span', { class: 'wt-label' }, '색감 ', element('kbd', { text: 'C' })),
        list.map((id) => element('button', {
          type: 'button', role: 'radio', class: 'wt-palette', 'aria-checked': String(id === now.palette), title: palettes[id].name,
          'aria-label': palettes[id].name, 'data-palette': id, onclick: () => { choosePalette(id); say(); } }, dots(palettes[id].colors)))) : null,
      element('button', { type: 'button', class: 'wt-resume', onclick: () => hooks.resume(), text: '이어서 걷기' })].filter(Boolean));
  }

  document.addEventListener('keydown', (event) => {
    if (document.body.dataset.materialEditing === 'true') return;
    if (root.hidden || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.('input, select, textarea')) return;
    const digit = /^Digit(\d)$/.exec(event.code)?.[1];
    if (digit && Number(digit) >= 1 && Number(digit) <= Math.min(9, concepts.length + 1)) {
      event.preventDefault();
      select(digit === '1' ? null : concepts[Number(digit) - 2].id);
    } else if (event.code === 'KeyC') {
      event.preventDefault();
      cyclePalette();
    } else if (event.code === 'KeyT') {
      event.preventDefault();
      setOpen(!open);
    }
  });

  return {
    render,
    onMode(mode) {
      root.hidden = mode !== 'tour';
      setOpen(false);
      if (!root.hidden) render();
    },
  };
}
