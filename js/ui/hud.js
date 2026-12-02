import { $, fmt } from './dom.js';
import { icon } from './icons.js';

const EFFECTS = [
  { key: 'laser', icon: 'crosshair', label: 'Laser', color: '#ff3ea5' },
  { key: 'shield', icon: 'shield', label: 'Bouclier', color: '#34d399' },
  { key: 'slow', icon: 'hourglass', label: 'Ralenti', color: '#a855f7' },
  { key: 'glitch', icon: 'spark', label: 'Score ×2', color: '#facc15' },
  { key: 'overdrive', icon: 'flame', label: 'while(true)', color: '#ff3355' },
  { key: 'shrink', icon: 'skull', label: 'Raquette corrompue', color: '#ff3355' },
];

let best = 0;
let lastLives = -1;

export function setHudBest(value) {
  best = value;
}

export function renderHud(h) {
  $('#hud-level-num').textContent = `Niveau ${h.level}/${h.levels}`;
  $('#hud-level-name').textContent = h.levelName;
  $('#hud-progress').style.width = `${h.totalBricks ? (1 - h.bricksLeft / h.totalBricks) * 100 : 0}%`;
  $('#hud-score').textContent = fmt(h.score);
  $('#hud-best').textContent = fmt(Math.max(best, h.score));

  if (h.lives !== lastLives) {
    lastLives = h.lives;
    $('#hud-lives').innerHTML = Array.from({ length: Math.max(3, h.lives) }, (_, i) =>
      icon('heart', `ic${i < h.lives ? ' on' : ''}`),
    ).join('');
    $('#hud-lives').setAttribute('aria-label', `${h.lives} vies`);
  }

  const chips = [];
  if (h.balls > 1) chips.push(`<span class="chip" style="background:#22e6ff22;color:#22e6ff">${icon('balls')}${h.balls} balles</span>`);
  if (h.combo >= 3) chips.push(`<span class="chip" style="background:#facc1522;color:#facc15">Combo ×${h.combo}</span>`);
  for (const e of EFFECTS) {
    if (h.effects[e.key] > 0) {
      chips.push(`<span class="chip" style="background:${e.color}22;color:${e.color}">${icon(e.icon)}${e.label} ${h.effects[e.key]} s</span>`);
    }
  }
  $('#hud-effects').innerHTML = chips.join('');
}

export function resetHud() {
  lastLives = -1;
}
