import { $, esc } from './dom.js';
import { icon } from './icons.js';

export function achievementToast(a) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="card-icon">${icon(a.icon)}</span><div><small>Succès débloqué</small><b>${esc(a.name)}</b></div>`;
  const box = $('#toasts');
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 400);
  }, 3600);
}
