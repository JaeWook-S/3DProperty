import form from './furniture-form.html?raw';
import './furniture-dialog.css';
import './furniture-form.css';
import { furnitureFormMarkup, setupFurnitureRegistrationForm } from './furniture-registration.js';

// The dialog keeps its long-standing ids, so existing links and selectors still reach it.
export const DIALOG_FORM_IDS = {
  pick: 'register-furniture', input: 'furniture-image-file', preview: 'furniture-image-preview', name: 'furniture-image-name',
  metadata: 'furniture-image-metadata', dimensions: 'furniture-dimensions', submit: 'submit-furniture', status: 'furniture-image-status',
};

/** The elements of a form made by furnitureFormMarkup(ids), for setupFurnitureRegistrationForm. */
export function bindFurnitureForm(root, ids) {
  const $ = id => root.querySelector('#' + id);
  return { pick: $(ids.pick), input: $(ids.input), preview: $(ids.preview), previewImage: $(ids.preview).querySelector('img'),
    name: $(ids.name), metadata: $(ids.metadata), dimensions: $(ids.dimensions), submit: $(ids.submit), status: $(ids.status) };
}

/** 가구 등록: a photo and optional dimensions; the piece is then made in the background (가구 처리). */
export function createFurnitureDialog({ onSubmitted = () => {} } = {}) {
  const dialog = document.createElement('dialog');
  dialog.id = 'furniture-panel';
  dialog.setAttribute('aria-labelledby', 'furniture-title');
  dialog.innerHTML = form.replace('<!-- furniture form -->', furnitureFormMarkup(DIALOG_FORM_IDS));
  document.body.append(dialog);
  dialog.querySelector('#close-furniture-registration').onclick = () => dialog.close();
  setupFurnitureRegistrationForm(bindFurnitureForm(dialog, DIALOG_FORM_IDS), { onSubmitted });
  return dialog;
}
