// Point d'entrée : relie le moteur de jeu, l'interface et les sauvegardes.
import { GameEngine } from './game/engine.js';
import { LEVELS } from './game/levels.js';
import { sound } from './audio.js';
import { ACHIEVEMENTS, AchievementTracker, unlockedCount } from './achievements.js';
import { clearScores, getBest, qualifies, resetAchievements, saveScore } from './storage.js';
import { $, $$, esc, fmt, hydrateIcons } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { closeModal, initModal, isModalOpen, openModal } from './ui/modal.js';
import { achievementToast } from './ui/toast.js';
import { achievementsHTML, howToHTML, leaderboardHTML, settingsHTML } from './ui/panels.js';
import { renderHud, resetHud, setHudBest } from './ui/hud.js';

const params = new URLSearchParams(window.location.search);
const NAME_KEY = 'web-breaker:name';

let engine = null;
let lastResult = null;
const resizeObserver = new ResizeObserver(() => engine?.resize());

const tracker = new AchievementTracker((a) => {
  sound.achievement();
  achievementToast(a);
  refreshMenu();
});

/* ------------------------------ Écrans ------------------------------ */

function showScreen(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  document.body.classList.toggle('on-menu', id === 'screen-menu');
  window.scrollTo(0, 0);
}

function refreshMenu() {
  $('#menu-best').textContent = fmt(getBest());
  $('#menu-ach').textContent = `${unlockedCount()}/${ACHIEVEMENTS.length}`;
}

function goMenu() {
  destroyEngine();
  closeModal();
  refreshMenu();
  showScreen('screen-menu');
  sound.duck(false);
  sound.setMusicMode('menu');
  $('#screen-menu [data-action="play"]').focus();
}

/* ------------------------------ Partie ------------------------------ */

function destroyEngine() {
  if (!engine) return;
  resizeObserver.disconnect();
  engine.destroy();
  engine = null;
}

function hideOverlays() {
  $('#overlay-pause').classList.add('hidden');
  $('#overlay-level').classList.add('hidden');
  syncPauseButton(false);
}

function startGame() {
  sound.unlock();
  closeModal();
  destroyEngine();
  showScreen('screen-game');
  hideOverlays();
  tracker.reset();
  resetHud();
  setHudBest(getBest());
  engine = new GameEngine(
    $('#game-canvas'),
    {
      onHud,
      onPauseChange,
      onLevelComplete,
      onGameOver: endGame,
      onVictory: endGame,
      onEvent,
    },
    { debug: params.has('debug'), autopilot: params.has('autopilot') },
  );
  resizeObserver.observe($('.canvas-wrap'));
  engine.newGame();
  sound.duck(false);
  sound.startMusic('game');
  sound.setMusicMode('game');
}

function restartGame() {
  if (!engine) return;
  hideOverlays();
  tracker.reset();
  resetHud();
  sound.duck(false);
  engine.newGame();
}

function onHud(h) {
  renderHud(h);
  tracker.checkScore(h.score);
}

function onEvent(name, data) {
  tracker.handle(name, data);
  if (name === 'levelStart') sound.setMusicMode(data.boss ? 'boss' : 'game');
}

function onPauseChange(paused) {
  $('#overlay-pause').classList.toggle('hidden', !paused);
  syncPauseButton(paused);
  sound.duck(paused);
  if (paused) $('#overlay-pause [data-action="resume"]').focus();
}

function syncPauseButton(paused) {
  const b = $('#btn-pause');
  b.innerHTML = icon(paused ? 'play' : 'pause');
  b.setAttribute('aria-label', paused ? 'Reprendre' : 'Pause');
  b.title = paused ? 'Reprendre (P)' : 'Pause (P)';
}

function onLevelComplete(info) {
  $('#lvl-done').textContent = `Niveau ${info.level} démoli`;
  $('#lvl-name').textContent = info.name;
  $('#lvl-bonus').textContent = `+${fmt(info.bonus)}`;
  $('#lvl-score').textContent = fmt(info.score);
  $('#lvl-next-num').textContent = `Prochaine cible · niveau ${info.level + 1}${info.level + 1 === LEVELS.length ? ' · BOSS' : ''}`;
  $('#lvl-next-name').textContent = info.nextName;
  $('#lvl-next-sub').textContent = info.nextSubtitle;
  $('#overlay-level').classList.remove('hidden');
  $('#overlay-level [data-action="next-level"]').focus();
}

function nextLevel() {
  const overlay = $('#overlay-level');
  if (overlay.classList.contains('hidden') || !engine) return;
  overlay.classList.add('hidden');
  engine.nextLevel();
}

/* --------------------------- Fin de partie --------------------------- */

function formatTime(s) {
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

function endGame(result) {
  lastResult = result;
  destroyEngine();
  sound.duck(false);
  sound.setMusicMode('menu');
  const win = result.victory;

  $('#end-icon').innerHTML = icon(win ? 'crown' : 'skull');
  $('#end-icon').style.color = win ? '#facc15' : '#ff3355';
  const title = $('#end-title');
  title.textContent = win ? 'WEB DÉMOLI !' : 'GAME OVER';
  title.className = `end-title ${win ? 'neon' : 'lose'}`;
  $('#end-text').textContent = win
    ? 'MegaCorp.com est hors ligne et les 5 sites sont en ruines. L’apocalypse numérique est complète.'
    : `Le site « ${result.levelName} » a survécu au niveau ${result.level}. Il se croit déjà incassable…`;

  const stats = [
    ['Score', fmt(result.score), true],
    ['Niveau atteint', `${result.level} · ${result.levelName}`],
    ['Briques détruites', result.bricks],
    ['Balises récupérées', result.elements],
    ['Meilleur combo', `×${result.maxCombo}`],
    ['Temps de jeu', formatTime(result.time)],
  ];
  $('#end-stats').innerHTML = stats
    .map(([k, v, big]) => `<div class="${big ? 'big' : ''}"><dt>${esc(k)}</dt><dd class="${big ? 'neon' : ''}">${esc(v)}</dd></div>`)
    .join('');

  const got = tracker.session;
  $('#end-achievements').innerHTML = got.length
    ? `<div class="unlocked-list"><h3>Succès débloqués pendant cette partie</h3><ul class="ach-chips">${got
        .map((a) => `<li title="${esc(a.desc)}">${icon(a.icon)}${esc(a.name)}</li>`)
        .join('')}</ul></div>`
    : '';

  const canSave = qualifies(result.score);
  $('#save-form').classList.toggle('hidden', !canSave);
  $('#save-msg').textContent = canSave ? '' : 'Pas encore assez pour entrer dans le top 10… la prochaine sera la bonne.';
  $('#save-msg').style.color = canSave ? '' : 'var(--muted)';
  try {
    $('#player-name').value = localStorage.getItem(NAME_KEY) || '';
  } catch {
    $('#player-name').value = '';
  }
  $('#end-leaderboard').innerHTML = leaderboardHTML(null, 5);

  const confetti = $('#confetti');
  confetti.innerHTML = win
    ? Array.from({ length: 50 }, (_, i) => {
        const c = ['#22e6ff', '#3b82ff', '#a855f7', '#ff3ea5', '#facc15', '#34d399'][i % 6];
        const size = 6 + Math.random() * 8;
        return `<span style="left:${Math.random() * 100}%;width:${size}px;height:${size / 2}px;background:${c};box-shadow:0 0 8px ${c};animation-duration:${2.6 + Math.random() * 2.4}s;animation-delay:${Math.random() * 3}s"></span>`;
      }).join('')
    : '';

  showScreen('screen-end');
  (canSave ? $('#player-name') : $('#screen-end [data-action="play"]')).focus();
}

function onSaveScore(e) {
  e.preventDefault();
  if (!lastResult) return;
  const name = $('#player-name').value;
  const { entry, rank } = saveScore({ name, score: lastResult.score, level: lastResult.level, victory: lastResult.victory });
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {
    /* ignore */
  }
  $('#save-form').classList.add('hidden');
  $('#save-msg').style.color = '';
  $('#save-msg').textContent = `Score enregistré : tu es ${rank === 1 ? '1er' : `${rank}e`} du classement !`;
  $('#end-leaderboard').innerHTML = leaderboardHTML(entry.id, 5);
  refreshMenu();
}

/* ------------------------------ Son ------------------------------ */

function syncSoundButtons() {
  const { sfx, music } = sound.settings;
  const bs = $('#btn-sfx');
  bs.innerHTML = icon(sfx ? 'volume' : 'mute');
  bs.classList.toggle('off', !sfx);
  bs.setAttribute('aria-pressed', String(sfx));
  const bm = $('#btn-music');
  bm.innerHTML = icon(music ? 'music' : 'musicOff');
  bm.classList.toggle('off', !music);
  bm.setAttribute('aria-pressed', String(music));
  $$('#modal-body .switch').forEach((sw) => {
    sw.setAttribute('aria-checked', String(sw.dataset.setting === 'sfx' ? sfx : music));
  });
}

/* ------------------------------ Fenêtres ------------------------------ */

function openSettings() {
  openModal('Options', settingsHTML());
}

function bindSettings() {
  const body = $('#modal-body');
  body.addEventListener('input', (e) => {
    const setting = e.target.dataset.setting;
    if (setting !== 'volume' && setting !== 'sfxVolume') return;
    const value = Number(e.target.value);
    if (setting === 'volume') {
      sound.setMusicVolume(value);
    } else {
      sound.unlock();
      sound.setSfxVolume(value);
    }
    const label = body.querySelector(`[data-volume-label="${setting}"]`);
    if (label) label.textContent = `${Math.round(value * 100)} %`;
  });
  // Petit son d'essai quand on relâche le curseur des effets.
  body.addEventListener('change', (e) => {
    if (e.target.dataset.setting === 'sfxVolume') sound.collect();
  });
  body.addEventListener('click', (e) => {
    const sw = e.target.closest('.switch');
    if (sw) {
      sound.unlock();
      if (sw.dataset.setting === 'sfx') sound.toggle();
      else sound.toggleMusic();
      return;
    }
    const reset = e.target.closest('[data-reset]');
    if (!reset) return;
    if (reset.dataset.armed !== '1') {
      reset.dataset.armed = '1';
      reset.lastChild.textContent = 'Confirmer ?';
      return;
    }
    if (reset.dataset.reset === 'scores') clearScores();
    else resetAchievements();
    reset.dataset.armed = '';
    reset.lastChild.textContent = 'Fait';
    reset.disabled = true;
    refreshMenu();
  });
}

/* ------------------------------ Démarrage ------------------------------ */

const ACTIONS = {
  play: startGame,
  howto: () => openModal('Comment jouer', howToHTML()),
  achievements: () => openModal('Succès', achievementsHTML()),
  leaderboard: () => openModal('Classement', leaderboardHTML()),
  settings: openSettings,
  resume: () => engine?.resume(),
  restart: restartGame,
  quit: goMenu,
  menu: goMenu,
  'next-level': nextLevel,
};

function init() {
  hydrateIcons();
  initModal();
  bindSettings();

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !ACTIONS[el.dataset.action]) return;
    sound.unlock();
    sound.click();
    ACTIONS[el.dataset.action]();
  });

  $('#btn-pause').addEventListener('click', () => engine?.togglePause());
  $('#btn-restart').addEventListener('click', restartGame);
  $('#btn-sfx').addEventListener('click', () => {
    sound.unlock();
    sound.toggle();
  });
  $('#btn-music').addEventListener('click', () => {
    sound.unlock();
    sound.toggleMusic();
  });
  $('#save-form').addEventListener('submit', onSaveScore);

  // Entrée / Espace pour passer au niveau suivant (sans relancer la balle dans la foulée).
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !$('#overlay-level').classList.contains('hidden')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      nextLevel();
    }
  });

  // La musique démarre à la première interaction (exigence des navigateurs).
  const firstInteraction = () => {
    sound.unlock();
    sound.startMusic(engine ? 'game' : 'menu');
  };
  window.addEventListener('pointerdown', firstInteraction, { once: true });
  window.addEventListener('keydown', firstInteraction, { once: true });

  sound.subscribe(syncSoundButtons);
  syncSoundButtons();
  syncPauseButton(false);

  const floaters = [
    ['<div>', '#22e6ff', 'left:6%;top:16%', '-8deg', '0s'],
    ['.css', '#a855f7', 'right:7%;top:20%', '6deg', '1.2s'],
    ['fn()', '#facc15', 'left:9%;bottom:22%', '10deg', '2.1s'],
    ['SQL', '#34d399', 'right:12%;bottom:18%', '-5deg', '.6s'],
    ['404', '#ff3355', 'left:44%;top:5%', '4deg', '3s'],
    ['API', '#fb923c', 'right:36%;bottom:6%', '-12deg', '1.8s'],
  ];
  if (window.innerWidth > 900) {
    $('#floaters').innerHTML = floaters
      .map(([t, c, pos, r, d]) => `<span style="${pos};--r:${r};animation-delay:${d};border-color:${c};background:${c}22;box-shadow:0 0 22px ${c}55">${esc(t)}</span>`)
      .join('');
  }

  document.body.classList.add('on-menu');
  refreshMenu();
  if (params.has('autostart')) startGame();
}

init();

// Pratique pour tester : ?debug expose quelques fonctions dans la console.
if (params.has('debug')) window.__webBreaker = { startGame, goMenu, isModalOpen, tracker };
