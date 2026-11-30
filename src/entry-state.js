// The HTML owns first paint; reveal the application as soon as its first view is usable.
export function completeEntry() {
  document.documentElement.dataset.entryState = 'ready';
  document.getElementById('entry-shell')?.remove();
}

export function failEntry() {
  document.documentElement.dataset.entryState = 'error';
  document.getElementById('entry-shell')?.setAttribute('aria-busy', 'false');
}
