// Review pages have ordinary links so a bookmark or a new tab has a usable
// destination. In the same tab, return to the originating app entry instead.
export function bindReturnLink(link) {
  const from = document.referrer ? new URL(document.referrer).origin : null;
  const fromApp = from === location.origin || from === new URL(link.href).origin;
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (fromApp && history.length > 1) history.back();
    else location.replace(link.href);
  });
}
