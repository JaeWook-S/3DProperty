// Each modal gets one entry above its opening screen. Its controls, Escape and
// browser Back all return to that entry, leaving the underlying editor mounted.
export function createDialogHistory(dialog, { onOpen, urlFor } = {}) {
  const id = dialog.id;
  let closing = null;
  let finishClose;

  function show(data) {
    onOpen?.(data);
    if (!dialog.open) dialog.showModal();
  }

  function open(data = null) {
    if (closing) return;
    if (history.state?.cortexDialog?.id === id) {
      if (!dialog.open) show(history.state.cortexDialog.data);
      return;
    }
    window.dispatchEvent(new Event('cortex:before-dialog-navigation'));
    // A direct registration link opens above the same home's overview.
    if (urlFor) history.replaceState(history.state, '', urlFor(false));
    history.pushState({ ...history.state, cortexDialog: { id, data } }, '', urlFor?.(true) ?? location.href);
    show(data);
    window.dispatchEvent(new Event('cortex:dialog-navigation'));
  }

  function close() {
    if (closing) return closing;
    if (history.state?.cortexDialog?.id !== id) {
      if (dialog.open) dialog.close();
      return Promise.resolve();
    }
    closing = new Promise(resolve => { finishClose = resolve; });
    history.back();
    return closing;
  }

  function restore() {
    const route = history.state?.cortexDialog;
    if (route?.id === id) {
      if (!dialog.open) show(route.data);
    } else if (dialog.open) dialog.close();
  }
  window.addEventListener('popstate', () => {
    const wasOpen = dialog.open || closing;
    restore();
    if (wasOpen || dialog.open) window.dispatchEvent(new Event('cortex:dialog-navigation'));
    finishClose?.();
    closing = finishClose = null;
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  // Native close buttons and form method="dialog" also consume the modal entry.
  dialog.addEventListener('close', () => { if (!dialog.open && history.state?.cortexDialog?.id === id) close(); });
  return { open, close, restore };
}
