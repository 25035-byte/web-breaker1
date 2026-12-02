import { icon } from './icons.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Échappe une valeur avant de l'insérer dans du HTML (pseudos des joueurs, etc.). */
export const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const fmt = (n) => Math.round(n).toLocaleString('fr-FR');

/** Remplace chaque <span data-icon="nom"> par l'icône SVG correspondante. */
export function hydrateIcons(root = document) {
  $$('[data-icon]', root).forEach((el) => {
    el.outerHTML = icon(el.dataset.icon);
  });
}
