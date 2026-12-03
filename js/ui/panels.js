// Contenus des fenêtres : comment jouer, succès, classement, options.
import { esc, fmt } from './dom.js';
import { icon } from './icons.js';
import { BRICK_LIST } from '../game/bricks.js';
import { POWERUPS } from '../game/powerups.js';
import { ACHIEVEMENTS } from '../achievements.js';
import { getScores, getUnlocked } from '../storage.js';
import { sound } from '../audio.js';

const BRICK_ICON = { html: 'code', css: 'brush', js: 'braces', img: 'image', db: 'db', api: 'globe', security: 'lock', nav: 'menu', boss: 'skull' };
const POWER_ICON = { multi: 'balls', laser: 'crosshair', shield: 'shield', slow: 'hourglass' };

const iconBox = (name, color) =>
  `<span class="card-icon" style="background:${color}22;color:${color};box-shadow:0 0 18px ${color}44">${icon(name)}</span>`;

export function howToHTML() {
  const bricks = BRICK_LIST.map(
    (t) => `<article class="card">
      <span class="badge" style="color:${t.color};border-color:${t.color}66">${t.hp} ${t.hp > 1 ? 'coups' : 'coup'}${t.key === 'security' ? '+' : ''}</span>
      ${iconBox(BRICK_ICON[t.key], t.color)}
      <h3>${esc(t.name)}</h3><p>${esc(t.effect)}</p></article>`,
  ).join('');
  const powers = Object.entries(POWERUPS)
    .map(([k, p]) => `<article class="card">${iconBox(POWER_ICON[k], p.color)}<h3>${esc(p.name)}</h3><p>${esc(p.description)}</p></article>`)
    .join('');
  return `
    <h3 class="h3">Objectif</h3>
    <p>Détruis tous les composants du site fictif avec la balle. 5 niveaux : landing page, blog, e-commerce,
    banque en ligne, puis le boss <b>MegaCorp.com</b>, qui se déplace et te tire dessus. Tu as 3 vies.</p>
    <h3 class="h3">Contrôles</h3>
    <div class="grid-cards">
      <article class="card">${iconBox('mouse', '#22e6ff')}<h3>Souris</h3><p>Bouge la raquette ; clic pour lancer la balle.</p></article>
      <article class="card">${iconBox('keyboard', '#3b82ff')}<h3>Clavier</h3><p><kbd>←</kbd> <kbd>→</kbd> (ou Q/A, D) · <kbd>Espace</kbd> lancer · <kbd>P</kbd> pause · <kbd>M</kbd> effets · <kbd>N</kbd> musique</p></article>
      <article class="card">${iconBox('phone', '#a855f7')}<h3>Tactile</h3><p>Glisse le doigt sur la zone de jeu ; touche pour lancer.</p></article>
    </div>
    <h3 class="h3">Les briques</h3><div class="grid-cards">${bricks}</div>
    <h3 class="h3">Power-ups</h3><p class="muted" style="margin-bottom:10px">Ils tombent des briques : attrape-les avec la raquette.</p>
    <div class="grid-cards">${powers}</div>
    <h3 class="h3">Astuces</h3>
    <p>• Le point d’impact sur la raquette décide de l’angle : vise avec les bords.<br>
    • Enchaîne les briques sans toucher la raquette pour faire monter le combo (jusqu’à ×2).<br>
    • Les balises qui tombent des briques HTML valent 50 points chacune.<br>
    • Esquive les erreurs 404 du boss : elles rétrécissent ta raquette pendant 5 s.</p>`;
}

export function achievementsHTML() {
  const unlocked = getUnlocked();
  const n = ACHIEVEMENTS.filter((a) => unlocked[a.id]).length;
  const cards = ACHIEVEMENTS.map((a) => {
    const when = unlocked[a.id];
    return `<article class="card ach ${when ? '' : 'locked'}">
      ${iconBox(a.icon, '#facc15')}
      <h3>${esc(a.name)}</h3><p>${esc(a.desc)}</p>
      ${when ? `<small>Débloqué le ${new Date(when).toLocaleDateString('fr-FR')}</small>` : ''}
    </article>`;
  }).join('');
  return `<p class="ach-summary">${n} / ${ACHIEVEMENTS.length} succès débloqués
    <span class="ach-bar"><span style="width:${(n / ACHIEVEMENTS.length) * 100}%"></span></span></p>
    <div class="grid-cards">${cards}</div>`;
}

export function leaderboardHTML(highlightId = null, limit = 10) {
  const rows = getScores().slice(0, limit);
  if (!rows.length) return '<p class="empty">Aucun score pour l’instant. Le premier démolisseur prendra la première place.</p>';
  return `<ol class="board">${rows
    .map(
      (s, i) => `<li class="${s.id === highlightId ? 'me' : ''}">
        <span class="rank ${i === 0 ? 'gold' : i < 3 ? 'top' : ''}">${i === 0 ? icon('crown', 'ic') : i + 1}</span>
        <span class="who"><b>${esc(s.name)}${s.id === highlightId ? ' (toi)' : ''}</b>
        <small>${s.victory ? 'Web démoli' : `Niveau ${Number(s.level) || 1}`} · ${new Date(s.date).toLocaleDateString('fr-FR')}</small></span>
        <span class="pts">${fmt(s.score)}</span></li>`,
    )
    .join('')}</ol>`;
}

export function settingsHTML() {
  const s = sound.settings;
  return `
    <div class="setting"><div><b>Effets sonores</b><small>Raccourci : M</small></div>
      <button class="switch" role="switch" aria-checked="${s.sfx}" data-setting="sfx" aria-label="Effets sonores"></button></div>
    <div class="setting"><div><b>Musique</b><small>Synthwave générée en direct · raccourci : N</small></div>
      <button class="switch" role="switch" aria-checked="${s.music}" data-setting="music" aria-label="Musique"></button></div>
    <div class="setting"><div><b>Volume des effets</b><small data-volume-label="sfxVolume">${Math.round(s.sfxVolume * 100)} %</small></div>
      <input type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" data-setting="sfxVolume" aria-label="Volume des effets sonores"></div>
    <div class="setting"><div><b>Volume de la musique</b><small data-volume-label="volume">${Math.round(s.musicVolume * 100)} %</small></div>
      <input type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" data-setting="volume" aria-label="Volume de la musique"></div>
    <div class="setting"><div><b>Classement</b><small>Efface les meilleurs scores de ce navigateur</small></div>
      <button class="btn danger" data-reset="scores"><span data-icon="trash"></span>Effacer</button></div>
    <div class="setting"><div><b>Succès</b><small>Verrouille à nouveau tous les succès</small></div>
      <button class="btn danger" data-reset="achievements"><span data-icon="trash"></span>Réinitialiser</button></div>`;
}
