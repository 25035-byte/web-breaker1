import { $, hydrateIcons } from './dom.js';

const modal = () => $('#modal');
let lastFocus = null;
let onCloseCb = null;

export function openModal(title, html, onClose) {
  lastFocus = document.activeElement;
  onCloseCb = onClose || null;
  $('#modal-title').textContent = title;
  const body = $('#modal-body');
  body.innerHTML = html;
  hydrateIcons(body);
  modal().classList.remove('hidden');
  $('#modal [data-action="close-modal"]').focus();
  return body;
}

export function closeModal() {
  if (modal().classList.contains('hidden')) return;
  modal().classList.add('hidden');
  $('#modal-body').innerHTML = '';
  onCloseCb?.();
  lastFocus?.focus?.();
}

export function isModalOpen() {
  return !modal().classList.contains('hidden');
}

export function initModal() {
  modal().addEventListener('click', (e) => {
    if (e.target === modal() || e.target.closest('[data-action="close-modal"]')) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isModalOpen()) closeModal();
  });
}
