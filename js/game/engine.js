import { LEVELS } from './levels.js';
import { BRICK_TYPES } from './bricks.js';
import { POWERUPS, POWERUP_KEYS } from './powerups.js';
import { sound } from '../audio.js';
import { buildSiteMockup } from './mockup.js';

const COLS = 12;
const BALL_R = 8;
const MAX_BALLS = 12;
const ELEMENTS = ['<button>', '<img>', '<h1>', '<nav>', '<form>', '<footer>', '<video>', '<input>', '<table>', '<a href>'];
const JS_EFFECTS = ['explode', 'glitch', 'random', 'overdrive', 'clone'];
const CODE_GLYPHS = ['{', '}', '</>', ';', '()', '=>', '0', '1', '[]', '&&', '!=', '#', '$'];
const BOSS_SHOTS = ['404', '500', 'POP-UP', 'ERR', 'NaN', 'null'];
const NO_EFFECTS = () => ({ laser: 0, slow: 0, shield: 0, glitch: 0, overdrive: 0, shrink: 0 });
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const FONT_DISPLAY = 'Orbitron, "Inter", sans-serif';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function roundRectPath(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function makeCracks() {
  // 3 fissures en coordonnées normalisées (0..1) dessinées selon les dégâts.
  return Array.from({ length: 3 }, () => {
    const pts = [[rand(0.2, 0.8), rand(0.2, 0.8)]];
    for (let i = 0; i < 3; i++) {
      const [px, py] = pts[pts.length - 1];
      pts.push([clamp(px + rand(-0.3, 0.3), 0, 1), clamp(py + rand(-0.5, 0.5), 0, 1)]);
    }
    return pts;
  });
}

/**
 * Moteur du casse-briques. Toute la simulation et le rendu se font sur le canvas ;
 * React ne reçoit que des événements (HUD, fin de niveau, game over, victoire).
 */
export class GameEngine {
  constructor(canvas, callbacks = {}, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks;
    this.opts = options;

    this.W = 960;
    this.H = 640;
    this.portrait = false;
    this.pxRatio = 1;
    this.grid = null;

    this.keys = { left: false, right: false };
    this.pointerX = null;
    this.autopilot = Boolean(options.autopilot);

    this.state = 'idle'; // idle | ready | playing | paused | levelComplete | over
    this.prevState = 'ready';
    this.levelIndex = 0;
    this.score = 0;
    this.lives = 3;
    this.combo = 0;
    this.stats = { bricks: 0, elements: 0, maxCombo: 0, powerups: 0, time: 0 };

    this.bricks = [];
    this.balls = [];
    this.drops = [];
    this.lasers = [];
    this.packets = [];
    this.elements = [];
    this.reveals = [];
    this.particles = [];
    this.texts = [];
    this.rings = [];
    this.bullets = [];
    this.effects = NO_EFFECTS();
    this.laserCd = 0;
    this.livesLostLevel = 0;

    this.paddle = { x: 480, y: 594, w: 124, h: 14, targetX: 480, bump: 0 };
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '255,255,255';
    this.time = 0;
    this.levelTime = 0;
    this.pending = null;
    this.lastHud = '';
    this.hudTimer = 0;
    this.sprites = new Map();
    this.bg = null;
    this.mockup = null;

    this._bind();
    this.resize();
    document.fonts?.ready?.then(() => this.sprites.clear());

    this.last = performance.now();
    this.destroyed = false;
    this.raf = requestAnimationFrame(this._frame);
    if (options.debug) window.__casseSite = this;
  }

  /* ------------------------------------------------------------------ */
  /* Cycle de vie                                                        */
  /* ------------------------------------------------------------------ */

  _bind() {
    this._frame = (now) => {
      if (this.destroyed) return;
      const dt = Math.min((now - this.last) / 1000, 1 / 30);
      this.last = now;
      if (this.state !== 'paused') this.step(dt);
      this.render();
      this.raf = requestAnimationFrame(this._frame);
    };
    this._onPointerMove = (e) => {
      if (e.pointerType === 'touch' && e.target !== this.canvas) return;
      this.pointerX = this._toLocal(e.clientX);
    };
    this._onPointerDown = (e) => {
      sound.unlock();
      this.pointerX = this._toLocal(e.clientX);
      if (this.state === 'ready') this.launch();
    };
    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (e.target instanceof HTMLInputElement) return;
      if (k === 'arrowleft' || k === 'a' || k === 'q') {
        this.keys.left = true;
        this.pointerX = null;
      } else if (k === 'arrowright' || k === 'd') {
        this.keys.right = true;
        this.pointerX = null;
      } else if (k === ' ' || k === 'arrowup') {
        if (this.state === 'ready' || this.state === 'playing') {
          e.preventDefault();
          sound.unlock();
          if (this.state === 'ready') this.launch();
        }
      } else if (k === 'p' || k === 'escape') {
        if (['ready', 'playing', 'paused'].includes(this.state)) {
          e.preventDefault();
          this.togglePause();
        }
      } else if (k === 'm') {
        sound.toggle();
      } else if (k === 'n') {
        sound.unlock();
        sound.toggleMusic();
      }
    };
    this._onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a' || k === 'q') this.keys.left = false;
      if (k === 'arrowright' || k === 'd') this.keys.right = false;
    };
    this._onVisibility = () => {
      if (document.hidden && (this.state === 'playing' || this.state === 'ready')) this.pause();
    };
    window.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (window.__casseSite === this) delete window.__casseSite;
  }

  _event(name, data = {}) {
    this.cb.onEvent?.(name, data);
  }

  _toLocal(clientX) {
    const r = this.canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * this.W;
  }

  /** Adapte la taille du canvas au conteneur (paysage ou portrait). */
  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const cw = parent.clientWidth;
    const ch = parent.clientHeight;
    if (!cw || !ch) return;
    const portrait = ch > cw * 1.15;
    const oldW = this.W;
    const oldH = this.H;
    this.portrait = portrait;
    this.W = portrait ? 600 : 960;
    this.H = portrait ? 880 : 640;
    const s = Math.min(cw / this.W, ch / this.H);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.floor(this.W * s);
    const cssH = Math.floor(this.H * s);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.pxRatio = this.canvas.width / this.W;
    this.sprites.clear();
    this.bg = null;

    if (oldW !== this.W || oldH !== this.H) {
      const fx = this.W / oldW;
      const fy = this.H / oldH;
      for (const list of [this.balls, this.drops, this.elements]) {
        for (const o of list) {
          o.x *= fx;
          o.y *= fy;
        }
      }
      this.paddle.x *= fx;
      this.paddle.targetX *= fx;
      this.lasers = [];
      this.packets = [];
      this.reveals = [];
    }
    this.layout();
  }

  layout() {
    const portrait = this.portrait;
    const m = portrait ? 14 : 22;
    const gap = portrait ? 4 : 6;
    const bw = (this.W - 2 * m - gap * (COLS - 1)) / COLS;
    const bh = portrait ? 24 : 26;
    const top = portrait ? 64 : 52;
    this.grid = { m, gap, bw, bh, top };
    for (const b of this.bricks) this._place(b);

    const p = this.paddle;
    p.baseW = portrait ? 104 : 124;
    p.w = p.baseW;
    p.h = 14;
    p.y = this.H - (portrait ? 74 : 46);
    p.x = clamp(p.x, p.w / 2, this.W - p.w / 2);

    const rows = LEVELS[this.levelIndex].map.length;
    const areaH = rows * (bh + gap);
    this.mockup = buildSiteMockup(this.W - 2 * m, areaH, this.pxRatio);
    this.mockupOrigin = { x: m, y: top };
  }

  _place(b) {
    const { m, gap, bw, bh, top } = this.grid;
    b.x = m + b.col * (bw + gap);
    b.y = top + b.row * (bh + gap);
    b.w = bw * b.span + gap * (b.span - 1);
    b.h = bh * b.rows + gap * (b.rows - 1);
  }

  /* ------------------------------------------------------------------ */
  /* Contrôle de partie (appelé par React)                               */
  /* ------------------------------------------------------------------ */

  newGame() {
    this.score = 0;
    this.lives = 3;
    this.stats = { bricks: 0, elements: 0, maxCombo: 0, powerups: 0, time: 0 };
    this.loadLevel(0);
  }

  loadLevel(index) {
    this.levelIndex = index;
    const L = LEVELS[index];
    this.bricks = [];
    L.map.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const T = BRICK_TYPES[ch];
        if (!T) return;
        const boss = T.key === 'boss';
        const hp = T.hp + (T.key === 'security' && index >= 3 ? 1 : 0);
        this.bricks.push({
          type: T,
          col: c,
          row: r,
          span: boss ? 5 : 1,
          rows: boss ? 3 : 1,
          phase: 0,
          fireCd: 2.5,
          enraged: false,
          hp,
          maxHp: hp,
          alive: true,
          label: pick(T.labels),
          unstyled: false,
          flash: 0,
          cracks: makeCracks(),
          x: 0,
          y: 0,
          w: 0,
          h: 0,
        });
      });
    });
    this.totalBricks = this.bricks.length;
    this.drops = [];
    this.lasers = [];
    this.packets = [];
    this.elements = [];
    this.reveals = [];
    this.particles = [];
    this.texts = [];
    this.rings = [];
    this.bullets = [];
    this.effects = NO_EFFECTS();
    this.livesLostLevel = 0;
    this.levelTime = 0;
    this.combo = 0;
    this.pending = null;
    this.baseSpeed = (this.portrait ? 400 : 370) + index * 42;
    this.layout();
    this.paddle.x = this.paddle.targetX = this.W / 2;
    this._resetBalls();
    this.state = 'ready';
    this._text(this.W / 2, this.H * 0.62, `NIVEAU ${index + 1} — ${L.name.toUpperCase()}`, '#22e6ff', 22, 2.2);
    if (L.boss) this._text(this.W / 2, this.H * 0.68, 'BOSS : MEGACORP.COM', '#f0abfc', 18, 2.4);
    this._event('levelStart', { level: index + 1, boss: Boolean(L.boss) });
    this._emitHud(true);
  }

  nextLevel() {
    if (this.levelIndex + 1 < LEVELS.length) this.loadLevel(this.levelIndex + 1);
  }

  pause() {
    if (this.state !== 'playing' && this.state !== 'ready') return;
    this.prevState = this.state;
    this.state = 'paused';
    this.keys.left = this.keys.right = false;
    this.cb.onPauseChange?.(true);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = this.prevState;
    this.last = performance.now();
    this.cb.onPauseChange?.(false);
  }

  togglePause() {
    if (this.state === 'paused') this.resume();
    else this.pause();
  }

  launch() {
    if (this.state !== 'ready') return;
    this.state = 'playing';
    for (const b of this.balls) {
      if (!b.stuck) continue;
      b.stuck = false;
      const a = rand(-0.35, 0.35);
      b.dx = Math.sin(a);
      b.dy = -Math.cos(a);
    }
    sound.launch();
  }

  _resetBalls() {
    this.balls = [this._ball(this.paddle.x, this.paddle.y - BALL_R - 1, 0, -1, true)];
  }

  _ball(x, y, dx, dy, stuck = false) {
    return { x, y, dx, dy, stuck, trail: [], dead: false };
  }

  get ballSpeed() {
    let s = this.baseSpeed * (1 + Math.min(this.levelTime / 80, 0.3));
    if (this.effects.slow > 0) s *= 0.55;
    if (this.effects.overdrive > 0) s *= 1.3;
    return s;
  }

  result(victory) {
    return {
      victory,
      score: this.score,
      level: this.levelIndex + 1,
      levelName: LEVELS[this.levelIndex].name,
      bricks: this.stats.bricks,
      elements: this.stats.elements,
      maxCombo: this.stats.maxCombo,
      powerups: this.stats.powerups,
      time: Math.round(this.stats.time),
    };
  }

  /* ------------------------------------------------------------------ */
  /* Simulation                                                          */
  /* ------------------------------------------------------------------ */

  step(dt) {
    this.time += dt;
    this._updateFx(dt);

    if (this.pending) {
      this.pending.t -= dt;
      if (this.pending.t <= 0) {
        const fire = this.pending.fire;
        this.pending = null;
        fire();
      }
    }
    if (this.state !== 'ready' && this.state !== 'playing') return;

    this._updatePaddle(dt);

    if (this.state === 'ready') {
      for (const b of this.balls) {
        b.x = this.paddle.x;
        b.y = this.paddle.y - BALL_R - 1;
      }
      if (this.autopilot) {
        this.readyTimer = (this.readyTimer || 0) + dt;
        if (this.readyTimer > 0.3) {
          this.readyTimer = 0;
          this.launch();
        }
      }
      return;
    }

    this.levelTime += dt;
    this.stats.time += dt;
    for (const k in this.effects) this.effects[k] = Math.max(0, this.effects[k] - dt);

    // le boss se déplace de gauche à droite
    for (const b of this.bricks) if (b.alive && b.type.key === 'boss') this._updateBoss(b, dt);

    this._updateBalls(dt);
    if (this.state !== 'playing') return;
    this._updateLasers(dt);
    this._updateDrops(dt);
    this._updateElements(dt);
    this._updatePackets(dt);
    this._updateBullets(dt);

    if (!this.bricks.some((b) => b.alive)) this._levelCleared();

    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      this._emitHud();
    }
  }

  _updatePaddle(dt) {
    const p = this.paddle;
    const speed = this.W * 1.15;
    if (this.autopilot) {
      const ball = this.balls.filter((b) => b.dy > 0).sort((a, b) => b.y - a.y)[0] || this.balls[0];
      if (ball) p.targetX = ball.x + Math.sin(this.time * 1.7) * p.w * 0.3;
    } else if (this.keys.left || this.keys.right) {
      p.x += ((this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0)) * speed * dt;
      p.targetX = p.x;
    } else if (this.pointerX != null) {
      p.targetX = this.pointerX;
    }
    p.targetX = clamp(p.targetX, p.w / 2, this.W - p.w / 2);
    p.x = clamp(p.x + (p.targetX - p.x) * Math.min(1, dt * 25), p.w / 2, this.W - p.w / 2);
    const targetW = p.baseW * (this.effects.shrink > 0 ? 0.6 : 1);
    p.w += (targetW - p.w) * Math.min(1, dt * 8);
    p.bump = Math.max(0, p.bump - dt * 6);
  }

  _updateBalls(dt) {
    const sp = this.ballSpeed;
    for (const b of this.balls) {
      if (b.stuck) continue;
      b.trail.push(b.x, b.y);
      if (b.trail.length > 20) b.trail.splice(0, 2);
      const dist = sp * dt;
      const steps = Math.max(1, Math.ceil(dist / 3));
      const st = dist / steps;
      for (let i = 0; i < steps && !b.dead; i++) {
        b.x += b.dx * st;
        b.y += b.dy * st;
        this._collideWalls(b);
        this._collidePaddle(b);
        this._collideBricks(b);
        if (b.y - BALL_R > this.H) b.dead = true;
        if (this.state !== 'playing') return;
      }
      // jamais de trajectoire trop horizontale
      if (Math.abs(b.dy) < 0.28) b.dy = b.dy < 0 ? -0.28 : 0.28;
      const n = Math.hypot(b.dx, b.dy) || 1;
      b.dx /= n;
      b.dy /= n;
    }
    this.balls = this.balls.filter((b) => !b.dead);
    if (!this.balls.length) this._loseLife();
  }

  _collideWalls(b) {
    if (b.x < BALL_R) {
      b.x = BALL_R;
      b.dx = Math.abs(b.dx);
      sound.wall();
    } else if (b.x > this.W - BALL_R) {
      b.x = this.W - BALL_R;
      b.dx = -Math.abs(b.dx);
      sound.wall();
    }
    if (b.y < BALL_R) {
      b.y = BALL_R;
      b.dy = Math.abs(b.dy);
      sound.wall();
    }
    const shieldY = this.H - 10;
    if (this.effects.shield > 0 && b.dy > 0 && b.y + BALL_R >= shieldY) {
      b.y = shieldY - BALL_R;
      b.dy = -Math.abs(b.dy);
      this.effects.shield = 0;
      this._ring(b.x, shieldY, '#34d399', 90);
      this._text(b.x, shieldY - 30, 'BOUCLIER !', '#34d399', 16);
      sound.shield();
    }
  }

  _collidePaddle(b) {
    const p = this.paddle;
    if (
      b.dy > 0 &&
      b.y + BALL_R >= p.y &&
      b.y - BALL_R <= p.y + p.h &&
      b.x >= p.x - p.w / 2 - BALL_R &&
      b.x <= p.x + p.w / 2 + BALL_R
    ) {
      const rel = clamp((b.x - p.x) / (p.w / 2), -1, 1);
      const a = rel * 1.05; // jusqu'à ~60° selon le point d'impact
      b.dx = Math.sin(a);
      b.dy = -Math.cos(a);
      b.y = p.y - BALL_R;
      if (this.combo >= 5) this._text(p.x, p.y - 34, `COMBO ×${this.combo}`, '#facc15', 15);
      this.combo = 0;
      p.bump = 1;
      sound.paddle();
    }
  }

  _collideBricks(b) {
    for (const k of this.bricks) {
      if (!k.alive) continue;
      if (b.x + BALL_R < k.x || b.x - BALL_R > k.x + k.w || b.y + BALL_R < k.y || b.y - BALL_R > k.y + k.h) continue;
      // test précis cercle / rectangle
      const cx = clamp(b.x, k.x, k.x + k.w);
      const cy = clamp(b.y, k.y, k.y + k.h);
      const ddx = b.x - cx;
      const ddy = b.y - cy;
      if (ddx * ddx + ddy * ddy > BALL_R * BALL_R) continue;
      // rebond sur l'axe de plus faible pénétration, puis on sort la balle
      const ox = Math.min(b.x + BALL_R - k.x, k.x + k.w - (b.x - BALL_R));
      const oy = Math.min(b.y + BALL_R - k.y, k.y + k.h - (b.y - BALL_R));
      if (ox < oy) {
        const left = b.x < k.x + k.w / 2;
        b.dx = left ? -Math.abs(b.dx) : Math.abs(b.dx);
        b.x += left ? -ox : ox;
      } else {
        const above = b.y < k.y + k.h / 2;
        b.dy = above ? -Math.abs(b.dy) : Math.abs(b.dy);
        b.y += above ? -oy : oy;
      }
      this.damage(k, 1, 'ball', b);
      return;
    }
  }

  _updateLasers(dt) {
    if (this.effects.laser > 0) {
      this.laserCd -= dt;
      if (this.laserCd <= 0) {
        this.laserCd = 0.28;
        const p = this.paddle;
        this.lasers.push({ x: p.x - p.w / 2 + 8, y: p.y }, { x: p.x + p.w / 2 - 8, y: p.y });
        sound.laser();
      }
    }
    for (const l of this.lasers) {
      l.y -= 950 * dt;
      for (const k of this.bricks) {
        if (k.alive && l.x >= k.x && l.x <= k.x + k.w && l.y >= k.y && l.y <= k.y + k.h) {
          l.dead = true;
          this.damage(k, 1, 'laser');
          this._sparks(l.x, k.y + k.h, '#ff3ea5', 4);
          break;
        }
      }
    }
    this.lasers = this.lasers.filter((l) => !l.dead && l.y > -20);
  }

  _caught(x, y, halfW) {
    const p = this.paddle;
    return y + 10 >= p.y && y - 10 <= p.y + p.h && Math.abs(x - p.x) < p.w / 2 + halfW;
  }

  _updateDrops(dt) {
    for (const d of this.drops) {
      d.y += 150 * dt;
      d.t += dt;
      if (this._caught(d.x, d.y, 34)) {
        d.dead = true;
        this.applyPowerup(d.type);
      }
    }
    this.drops = this.drops.filter((d) => !d.dead && d.y < this.H + 20);
  }

  _updateElements(dt) {
    for (const e of this.elements) {
      e.y += 130 * dt;
      e.rot += e.vr * dt;
      if (this._caught(e.x, e.y, 30)) {
        e.dead = true;
        this.stats.elements++;
        this._event('element', { count: this.stats.elements });
        this._addScore(50, e.x, e.y - 20, `${e.label} récupéré +`);
        sound.collect();
      }
    }
    this.elements = this.elements.filter((e) => !e.dead && e.y < this.H + 20);
  }

  _updatePackets(dt) {
    for (const p of this.packets) {
      p.t += dt;
      const k = p.target;
      const tx = k.x + k.w / 2;
      const ty = k.y + k.h / 2;
      const u = Math.min(1, p.t / p.dur);
      p.x = p.sx + (tx - p.sx) * u;
      p.y = p.sy + (ty - p.sy) * u - Math.sin(u * Math.PI) * 60;
      if (u >= 1) {
        p.dead = true;
        if (k.alive) this.damage(k, 1, 'packet');
        this._sparks(tx, ty, '#fb923c', 6);
      }
    }
    this.packets = this.packets.filter((p) => !p.dead);
  }

  _updateBoss(b, dt) {
    const { m } = this.grid;
    if (!b.enraged && b.hp <= b.maxHp / 2) {
      b.enraged = true;
      this._text(this.W / 2, b.y + b.h + 40, 'MEGACORP.COM EST EN COLÈRE !', '#ff3355', 18, 1.8);
      this.shake = 12;
      sound.explosion();
      this._event('bossEnraged');
    }
    b.phase += dt * (b.enraged ? 1.5 : 0.8);
    b.x = m + (this.W - 2 * m - b.w) * (0.5 + 0.5 * Math.sin(b.phase));
    b.fireCd -= dt;
    if (b.fireCd <= 0) {
      b.fireCd = b.enraged ? 1.2 : 2.2;
      const sx = b.x + b.w / 2;
      const sy = b.y + b.h;
      const dx = this.paddle.x - sx;
      const dy = this.paddle.y - sy;
      const n = Math.hypot(dx, dy) || 1;
      const speed = b.enraged ? 260 : 210;
      this.bullets.push({ x: sx, y: sy, vx: (dx / n) * speed, vy: (dy / n) * speed, label: pick(BOSS_SHOTS) });
      sound.laser();
    }
  }

  _updateBullets(dt) {
    const p = this.paddle;
    for (const s of this.bullets) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y + 10 >= p.y && s.y - 10 <= p.y + p.h && Math.abs(s.x - p.x) < p.w / 2 + 14) {
        s.dead = true;
        this.effects.shrink = 5;
        this._text(p.x, p.y - 36, 'RAQUETTE CORROMPUE', '#ff3355', 15);
        this._ring(p.x, p.y, '#ff3355', 70);
        this.shake = Math.min(14, this.shake + 6);
        sound.armor();
        this._event('bossHit');
      }
    }
    this.bullets = this.bullets.filter((s) => !s.dead && s.y < this.H + 20 && s.x > -40 && s.x < this.W + 40);
  }

  _updateFx(dt) {
    for (const p of this.particles) {
      p.vy += (p.g ?? 900) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot = (p.rot || 0) + (p.vr || 0) * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0 && p.y < this.H + 40);
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < t.life);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 0.6);
    for (const r of this.reveals) r.t += dt;
    for (const b of this.bricks) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }

  /* ------------------------------------------------------------------ */
  /* Briques, effets et bonus                                            */
  /* ------------------------------------------------------------------ */

  damage(k, amount, source, ball) {
    if (!k.alive) return;
    k.hp -= amount;
    k.flash = 0.12;
    if (k.hp <= 0) {
      this._destroyBrick(k, source, ball);
      return;
    }
    const key = k.type.key;
    if (key === 'security' || key === 'boss') {
      sound.armor();
      if (key === 'boss') this._text(k.x + k.w / 2, k.y + k.h + 14, `${k.hp} PV`, '#f0abfc', 12, 0.6);
      else if (Math.random() < 0.5) this._text(k.x + k.w / 2, k.y - 4, 'ACCESS DENIED', '#ff3355', 11, 0.7);
      this.shake = Math.min(12, this.shake + (key === 'boss' ? 3 : 1));
    } else {
      sound.hit(this.combo);
    }
    this._sparks(k.x + k.w / 2, k.y + k.h / 2, k.type.color, 5);
  }

  _destroyBrick(k, source, ball) {
    k.alive = false;
    this.stats.bricks++;
    this.combo++;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    const T = k.type;
    this._event('brick', { type: T.key, combo: this.combo, source });
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    this._addScore(T.points, cx, cy);
    this._debris(k, ball);
    this.shake = Math.min(12, this.shake + 2.5);
    sound.brick();

    switch (T.key) {
      case 'html':
        this.reveals.push({ x: k.x, y: k.y, w: k.w, h: k.h, t: 0 });
        this.elements.push({ x: cx, y: cy, label: pick(ELEMENTS), rot: 0, vr: rand(-1, 1) });
        break;
      case 'css':
        this._cssCascade(k);
        break;
      case 'js':
        this._jsEffect(k);
        break;
      case 'img':
        this._pixelShatter(k);
        break;
      case 'db':
        this._addScore(T.bonus, cx, cy - 18, 'DROP TABLE +', '#34d399', 16);
        for (let i = 0; i < 14; i++) {
          this.particles.push({ kind: 'txt', text: pick(['0', '1', 'NULL', 'id', '{}']), x: cx, y: cy, vx: rand(-160, 160), vy: rand(-260, -60), life: 1.2, color: '#34d399', size: 11 });
        }
        break;
      case 'api':
        this._apiPackets(k);
        break;
      case 'security':
        this._text(cx, cy - 6, 'PARE-FEU DÉSACTIVÉ', '#ff3355', 13);
        this._ring(cx, cy, '#ff3355', 70);
        break;
      case 'nav':
        ['Accueil', 'Contact', 'Blog', 'À propos'].forEach((w) => {
          this.particles.push({ kind: 'txt', text: w, x: cx, y: cy, vx: rand(-120, 120), vy: rand(-200, -40), vr: rand(-4, 4), life: 1.4, color: '#93c5fd', size: 12 });
        });
        break;
      case 'boss':
        this.flash = 1;
        this.flashColor = '240,171,252';
        this.shake = 22;
        sound.explosion();
        for (let i = 0; i < 3; i++) this._ring(cx, cy, '#f0abfc', 160 + i * 90);
        this._sparks(cx, cy, '#f0abfc', 120);
        this._text(cx, cy, 'MEGACORP.COM HORS LIGNE', '#f0abfc', 22, 2);
        this._codeBurst(cx, cy, '#f0abfc', 60);
        this.bullets = [];
        this._event('boss');
        break;
      default:
        break;
    }
    if (T.drop && Math.random() < T.drop) this._spawnDrop(cx, cy);
    this._emitHud();
  }

  _cssCascade(k) {
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    const radius = this.grid.bw * 1.8;
    let count = 0;
    for (const o of this.bricks) {
      if (!o.alive || o.unstyled || o.type.key === 'security' || o.type.key === 'boss') continue;
      if (Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) < radius) {
        o.unstyled = true;
        o.hp = Math.min(o.hp, 1);
        count++;
        this._event('unstyled');
      }
    }
    this._ring(cx, cy, '#a855f7', radius);
    this._text(cx, cy - 8, count ? 'style.css supprimé' : '{ display: none }', '#c084fc', 12);
  }

  _jsEffect(k) {
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    const effect = pick(JS_EFFECTS);
    this._event('js', { effect });
    if (effect === 'explode') {
      this._text(cx, cy - 10, 'explode();', '#facc15', 15);
      const radius = this.grid.bw * 1.9;
      this._ring(cx, cy, '#facc15', radius);
      this._sparks(cx, cy, '#facc15', 40);
      sound.explosion();
      this.shake = Math.min(16, this.shake + 8);
      const victims = this.bricks.filter(
        (o) => o.alive && Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) < radius,
      );
      this._codeBurst(cx, cy, '#facc15', 30);
      victims.forEach((o) => this.damage(o, o.type.key === 'boss' ? 3 : 1, 'explosion'));
    } else if (effect === 'glitch') {
      this.effects.glitch = 5;
      this._text(cx, cy - 10, 'glitch(); // score ×2', '#facc15', 14);
      sound.glitch();
    } else if (effect === 'random') {
      this._text(cx, cy - 10, 'Math.random();', '#facc15', 14);
      this._spawnDrop(cx, cy);
    } else if (effect === 'overdrive') {
      this.effects.overdrive = 4;
      this._text(cx, cy - 10, 'while (true) { }', '#facc15', 14);
    } else {
      this._text(cx, cy - 10, 'new Ball();', '#facc15', 14);
      if (this.balls.length < MAX_BALLS && this.state === 'playing') {
        const a = rand(-0.6, 0.6);
        this.balls.push(this._ball(cx, k.y + k.h + BALL_R + 1, Math.sin(a), Math.cos(a)));
        this._event('balls', { count: this.balls.length });
      }
    }
  }

  _pixelShatter(k) {
    const cols = ['#ff3ea5', '#f472b6', '#fbcfe8', '#a855f7', '#22e6ff'];
    for (let i = 0; i < 42; i++) {
      this.particles.push({ kind: 'sq', x: k.x + Math.random() * k.w, y: k.y + Math.random() * k.h, vx: rand(-220, 220), vy: rand(-320, 0), size: rand(3, 6), color: pick(cols), life: 1.3 });
    }
  }

  _apiPackets(k) {
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    const targets = this.bricks.filter((o) => o.alive).sort(() => Math.random() - 0.5).slice(0, 3);
    targets.forEach((target, i) => {
      this.packets.push({ sx: cx, sy: cy, x: cx, y: cy, target, t: -i * 0.12, dur: rand(0.5, 0.8) });
    });
    this._text(cx, cy - 10, 'fetch() → 500', '#fb923c', 13);
  }

  _spawnDrop(x, y) {
    this.drops.push({ x, y, type: pick(POWERUP_KEYS), t: 0 });
  }

  applyPowerup(type) {
    const P = POWERUPS[type];
    this.stats.powerups++;
    sound.powerup();
    this._text(this.paddle.x, this.paddle.y - 40, P.name.toUpperCase(), P.color, 16);
    this._ring(this.paddle.x, this.paddle.y, P.color, 80);
    if (type === 'multi') {
      if (this.state === 'ready') this.launch();
      const added = [];
      for (const b of this.balls) {
        for (const a of [-0.45, 0.45]) {
          if (this.balls.length + added.length >= MAX_BALLS) break;
          const c = Math.cos(a);
          const s = Math.sin(a);
          added.push(this._ball(b.x, b.y, b.dx * c - b.dy * s, b.dx * s + b.dy * c));
        }
      }
      this.balls.push(...added);
      this._event('balls', { count: this.balls.length });
    } else {
      this.effects[type] = P.duration;
      if (type === 'laser') this.laserCd = 0;
    }
    this._event('powerup', { type });
    this._emitHud();
  }

  _addScore(points, x, y, prefix = '+', color = '#e2e8f0', size = 13) {
    const mult = (1 + Math.min(this.combo, 10) * 0.1) * (this.effects.glitch > 0 ? 2 : 1);
    const v = Math.round(points * mult);
    this.score += v;
    this._text(x, y, `${prefix}${v}`, color, size, 0.9);
    return v;
  }

  _levelCleared() {
    const last = this.levelIndex === LEVELS.length - 1;
    const bonus = this.lives * 100 + (this.levelIndex + 1) * 200;
    this.score += bonus;
    this.state = 'levelComplete';
    this.balls = [];
    this.drops = [];
    this.lasers = [];
    this.packets = [];
    this.effects = NO_EFFECTS();
    this._text(this.W / 2, this.H * 0.55, last ? 'WEB DÉMOLI !' : 'NIVEAU TERMINÉ !', '#22e6ff', 30, 1.4);
    if (last) sound.victory();
    else sound.level();
    const index = this.levelIndex;
    this.bullets = [];
    this._event('levelCleared', { level: index + 1, flawless: this.livesLostLevel === 0, last });
    this.pending = {
      t: 1.3,
      fire: () => {
        if (last) this.cb.onVictory?.(this.result(true));
        else
          this.cb.onLevelComplete?.({
            level: index + 1,
            name: LEVELS[index].name,
            nextName: LEVELS[index + 1].name,
            nextSubtitle: LEVELS[index + 1].subtitle,
            bonus,
            score: this.score,
            lives: this.lives,
          });
      },
    };
    this._emitHud(true);
  }

  _loseLife() {
    this.lives--;
    this.livesLostLevel++;
    this.bullets = [];
    this._event('lifeLost', { lives: this.lives });
    this.combo = 0;
    this.shake = 14;
    this.flash = 0.6;
    this.flashColor = '255,51,85';
    this.effects = NO_EFFECTS();
    this.drops = [];
    this.lasers = [];
    sound.lose();
    if (this.lives <= 0) {
      this.state = 'over';
      this.balls = [];
      this._text(this.W / 2, this.H * 0.55, 'GAME OVER', '#ff3355', 34, 1.5);
      sound.gameOver();
      this.pending = { t: 1.4, fire: () => this.cb.onGameOver?.(this.result(false)) };
    } else {
      this._resetBalls();
      this.state = 'ready';
      this._text(this.W / 2, this.H * 0.6, 'BALLE PERDUE !', '#ff3355', 22, 1.2);
    }
    this._emitHud(true);
  }

  _emitHud(force = false) {
    const e = this.effects;
    const hud = {
      score: this.score,
      lives: this.lives,
      level: this.levelIndex + 1,
      levels: LEVELS.length,
      levelName: LEVELS[this.levelIndex].name,
      combo: this.combo,
      bricksLeft: this.bricks.filter((b) => b.alive).length,
      totalBricks: this.totalBricks || 0,
      balls: this.balls.length,
      effects: {
        laser: Math.ceil(e.laser),
        slow: Math.ceil(e.slow),
        shield: Math.ceil(e.shield),
        glitch: Math.ceil(e.glitch),
        overdrive: Math.ceil(e.overdrive),
        shrink: Math.ceil(e.shrink),
      },
    };
    const key = JSON.stringify(hud);
    if (!force && key === this.lastHud) return;
    this.lastHud = key;
    this.cb.onHud?.(hud);
  }

  /* ------------------------------------------------------------------ */
  /* Particules                                                          */
  /* ------------------------------------------------------------------ */

  _text(x, y, text, color, size = 14, life = 1) {
    this.texts.push({ x, y, text, color, size, life, t: 0 });
  }

  _ring(x, y, color, maxR) {
    this.rings.push({ x, y, color, maxR, t: 0 });
  }

  _sparks(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      this.particles.push({ kind: 'spark', x, y, vx: rand(-320, 320), vy: rand(-320, 320), g: 300, life: rand(0.3, 0.7), color, size: rand(1.5, 3) });
    }
  }

  _codeBurst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(120, 420);
      this.particles.push({ kind: 'txt', text: pick(CODE_GLYPHS), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, vr: rand(-6, 6), g: 500, life: rand(0.7, 1.3), color, size: rand(11, 18) });
    }
  }

  _debris(k, ball) {
    // « Code Explosion » : la brique éclate en morceaux et en fragments de code
    for (let i = 0; i < 6; i++) {
      this.particles.push({ kind: 'txt', text: pick(CODE_GLYPHS), x: k.x + k.w / 2, y: k.y + k.h / 2, vx: rand(-230, 230) + (ball ? ball.dx * 120 : 0), vy: rand(-300, -60), vr: rand(-6, 6), life: rand(0.8, 1.3), color: k.unstyled ? '#cbd5e1' : k.type.color, size: rand(11, 16) });
    }
    const push = ball ? ball.dx * 160 : 0;
    const n = k.type.key === 'boss' ? 40 : 7;
    for (let i = 0; i < n; i++) {
      this.particles.push({
        kind: 'frag',
        x: k.x + Math.random() * k.w,
        y: k.y + Math.random() * k.h,
        vx: push + rand(-200, 200),
        vy: rand(-260, -40),
        vr: rand(-10, 10),
        w: rand(6, k.w / 3),
        h: rand(4, k.h / 2),
        life: 1.4,
        color: k.unstyled ? '#e5e5e5' : k.type.color,
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rendu                                                               */
  /* ------------------------------------------------------------------ */

  render() {
    const c = this.ctx;
    c.setTransform(this.pxRatio, 0, 0, this.pxRatio, 0, 0);
    c.save();
    if (this.shake > 0) c.translate(rand(-1, 1) * this.shake, rand(-1, 1) * this.shake);
    this._drawBackground(c);
    this._drawReveals(c);
    this._drawBricks(c);
    this._drawPackets(c);
    this._drawElements(c);
    this._drawDrops(c);
    this._drawLasers(c);
    this._drawBullets(c);
    this._drawShield(c);
    this._drawPaddle(c);
    this._drawBalls(c);
    this._drawParticles(c);
    this._drawRings(c);
    this._drawTexts(c);
    c.restore();
    if (this.effects.glitch > 0 && Math.random() < 0.6) this._drawGlitch();
    if (this.flash > 0) {
      c.fillStyle = `rgba(${this.flashColor},${this.flash * 0.35})`;
      c.fillRect(0, 0, this.W, this.H);
    }
    if (this.effects.slow > 0) {
      c.fillStyle = 'rgba(168,85,247,0.07)';
      c.fillRect(0, 0, this.W, this.H);
    }
    if (this.state === 'ready') this._drawHint(c);
  }

  _drawBackground(c) {
    if (!this.bg) {
      const cv = document.createElement('canvas');
      cv.width = this.canvas.width;
      cv.height = this.canvas.height;
      const g = cv.getContext('2d');
      g.scale(this.pxRatio, this.pxRatio);
      const grad = g.createLinearGradient(0, 0, 0, this.H);
      grad.addColorStop(0, '#060a22');
      grad.addColorStop(1, '#0b1238');
      g.fillStyle = grad;
      g.fillRect(0, 0, this.W, this.H);
      g.strokeStyle = 'rgba(34,230,255,0.05)';
      g.lineWidth = 1;
      for (let x = 0; x <= this.W; x += 32) {
        g.beginPath();
        g.moveTo(x + 0.5, 0);
        g.lineTo(x + 0.5, this.H);
        g.stroke();
      }
      for (let y = 0; y <= this.H; y += 32) {
        g.beginPath();
        g.moveTo(0, y + 0.5);
        g.lineTo(this.W, y + 0.5);
        g.stroke();
      }
      const v = g.createRadialGradient(this.W / 2, this.H / 2, this.H * 0.2, this.W / 2, this.H / 2, this.H);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = v;
      g.fillRect(0, 0, this.W, this.H);
      this.bg = cv;
    }
    c.drawImage(this.bg, -20, -20, this.W + 40, this.H + 40);
    // ligne de balayage
    const y = ((this.time * 60) % (this.H + 200)) - 100;
    const s = c.createLinearGradient(0, y - 60, 0, y + 60);
    s.addColorStop(0, 'rgba(34,230,255,0)');
    s.addColorStop(0.5, 'rgba(34,230,255,0.05)');
    s.addColorStop(1, 'rgba(34,230,255,0)');
    c.fillStyle = s;
    c.fillRect(0, y - 60, this.W, 120);
  }

  _drawReveals(c) {
    if (!this.mockup || !this.reveals.length) return;
    const r0 = this.pxRatio;
    const { x: ox, y: oy } = this.mockupOrigin;
    for (const r of this.reveals) {
      const p = Math.min(1, r.t / 0.45);
      const h = r.h * p;
      if (h <= 0) continue;
      c.drawImage(this.mockup, (r.x - ox) * r0, (r.y - oy) * r0, r.w * r0, h * r0, r.x, r.y, r.w, h);
      if (p < 1) {
        c.fillStyle = '#22e6ff';
        c.fillRect(r.x, r.y + h - 1, r.w, 2);
      }
    }
  }

  _sprite(k) {
    const key = `${k.type.key}|${k.unstyled ? 1 : 0}|${k.label}|${k.w.toFixed(1)}x${k.h.toFixed(1)}`;
    let s = this.sprites.get(key);
    if (s) return s;
    const pad = 10;
    const r = this.pxRatio;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((k.w + pad * 2) * r);
    cv.height = Math.ceil((k.h + pad * 2) * r);
    const g = cv.getContext('2d');
    g.scale(r, r);
    g.translate(pad, pad);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const fit = (font, size) => {
      let fs = size;
      let txt = k.label;
      g.font = font(fs);
      while (g.measureText(txt).width > k.w - 6 && fs > 7) {
        fs -= 0.5;
        g.font = font(fs);
      }
      if (g.measureText(txt).width > k.w - 4) txt = k.type.short;
      return txt;
    };
    if (k.unstyled) {
      // brique « sans CSS » : du HTML brut façon 1996
      g.fillStyle = '#f4f4f4';
      g.fillRect(0, 0, k.w, k.h);
      g.strokeStyle = '#111';
      g.lineWidth = 1;
      g.strokeRect(0.5, 0.5, k.w - 1, k.h - 1);
      const txt = fit((fs) => `${fs}px "Times New Roman", Times, serif`, Math.min(14, k.h * 0.55));
      g.fillStyle = '#0000ee';
      g.fillText(txt, k.w / 2, k.h / 2 + 1);
    } else {
      const col = k.type.color;
      roundRectPath(g, 0, 0, k.w, k.h, 6);
      g.shadowColor = col;
      g.shadowBlur = 10;
      g.fillStyle = '#0b1233';
      g.fill();
      g.shadowBlur = 0;
      const gr = g.createLinearGradient(0, 0, 0, k.h);
      gr.addColorStop(0, hexA(col, 0.45));
      gr.addColorStop(1, hexA(col, 0.12));
      g.fillStyle = gr;
      g.fill();
      if (k.type.key === 'security') {
        g.save();
        g.clip();
        g.strokeStyle = hexA(col, 0.28);
        g.lineWidth = 2;
        for (let x = -k.h; x < k.w; x += 8) {
          g.beginPath();
          g.moveTo(x, k.h);
          g.lineTo(x + k.h, 0);
          g.stroke();
        }
        g.restore();
        roundRectPath(g, 0, 0, k.w, k.h, 6);
        g.lineWidth = 2.5;
      } else g.lineWidth = 1.5;
      g.strokeStyle = col;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(5, 2, k.w - 10, 1.5);
      const txt = fit((fs) => `700 ${fs}px ${FONT_MONO}`, Math.min(13, k.h * 0.5));
      g.shadowColor = col;
      g.shadowBlur = 6;
      g.fillStyle = '#f8fafc';
      g.fillText(txt, k.w / 2, k.h / 2 + 1);
    }
    s = { cv, pad };
    this.sprites.set(key, s);
    return s;
  }

  _drawBricks(c) {
    for (const k of this.bricks) {
      if (!k.alive) continue;
      if (k.type.key === 'boss') {
        this._drawBoss(c, k);
        continue;
      }
      const s = this._sprite(k);
      c.drawImage(s.cv, k.x - s.pad, k.y - s.pad, k.w + s.pad * 2, k.h + s.pad * 2);
      if (k.hp < k.maxHp) {
        const n = Math.ceil((1 - k.hp / k.maxHp) * k.cracks.length);
        c.strokeStyle = k.unstyled ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.8)';
        c.lineWidth = 1;
        for (let i = 0; i < n; i++) {
          c.beginPath();
          k.cracks[i].forEach(([px, py], j) => {
            const X = k.x + px * k.w;
            const Y = k.y + py * k.h;
            if (j) c.lineTo(X, Y);
            else c.moveTo(X, Y);
          });
          c.stroke();
        }
      }
      if (k.type.key === 'security' && !k.unstyled) {
        for (let i = 0; i < k.hp; i++) {
          c.fillStyle = '#ffd1d9';
          c.fillRect(k.x + k.w - 6 - i * 5, k.y + 3, 3, 3);
        }
      }
      if (k.flash > 0) {
        c.fillStyle = `rgba(255,255,255,${k.flash * 5})`;
        roundRectPath(c, k.x, k.y, k.w, k.h, 6);
        c.fill();
      }
    }
  }

  _drawBoss(c, k) {
    // Le boss est un site web : MegaCorp.com, dans sa propre fenêtre de navigateur.
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (k.enraged ? 9 : 4));
    const accent = k.enraged ? '#ff3355' : '#f0abfc';
    const bar = Math.min(18, k.h * 0.2);
    c.save();
    c.shadowColor = accent;
    c.shadowBlur = 18 + pulse * 22;
    roundRectPath(c, k.x, k.y, k.w, k.h, 10);
    c.fillStyle = '#12061f';
    c.fill();
    c.shadowBlur = 0;
    c.save();
    c.clip();
    // barre d'adresse
    c.fillStyle = '#2b0f3f';
    c.fillRect(k.x, k.y, k.w, bar);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(k.x + 10 + i * 10, k.y + bar / 2, 3, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = 'rgba(255,255,255,.1)';
    roundRectPath(c, k.x + 44, k.y + 3, k.w - 52, bar - 6, 4);
    c.fill();
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = `700 ${Math.max(8, bar * 0.55)}px ${FONT_MONO}`;
    c.fillStyle = '#f5d0fe';
    c.fillText('https://megacorp.com', k.x + 50, k.y + bar / 2 + 1);
    // contenu du site : un visage fait d'interface
    const cy = k.y + bar + (k.h - bar) / 2;
    const cx = k.x + k.w / 2;
    const eyeR = Math.min(12, (k.h - bar) * 0.16);
    for (const sx of [-1, 1]) {
      const ex = cx + sx * k.w * 0.16;
      const ey = cy - eyeR * 0.8;
      c.strokeStyle = accent;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(ex, ey, eyeR, this.time * 6 * sx, this.time * 6 * sx + Math.PI * 1.4);
      c.stroke();
      if (k.enraged) {
        c.beginPath();
        c.moveTo(ex - eyeR * 1.3, ey - eyeR * 1.6 + (sx < 0 ? -3 : 3));
        c.lineTo(ex + eyeR * 1.3, ey - eyeR * 1.6 + (sx < 0 ? 3 : -3));
        c.stroke();
      }
    }
    c.font = `900 ${Math.min(15, k.h * 0.14)}px ${FONT_DISPLAY}`;
    c.textAlign = 'center';
    c.fillStyle = accent;
    c.fillText(k.enraged ? 'ERREUR FATALE' : 'TOUT VA BIEN', cx, cy + eyeR * 1.6);
    // lignes de glitch
    if (k.enraged || k.flash > 0) {
      for (let i = 0; i < 3; i++) {
        c.fillStyle = `rgba(255,51,85,${0.15 + Math.random() * 0.2})`;
        c.fillRect(k.x, k.y + bar + Math.random() * (k.h - bar), k.w, 2 + Math.random() * 4);
      }
    }
    c.restore();
    roundRectPath(c, k.x, k.y, k.w, k.h, 10);
    c.lineWidth = 2.5;
    c.strokeStyle = accent;
    c.stroke();
    // barre de vie
    const hx = k.x + 10;
    const hy = k.y + k.h - 10;
    const hw = k.w - 20;
    c.fillStyle = 'rgba(255,255,255,.15)';
    c.fillRect(hx, hy, hw, 5);
    c.fillStyle = accent;
    c.fillRect(hx, hy, hw * (k.hp / k.maxHp), 5);
    if (k.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${k.flash * 4})`;
      roundRectPath(c, k.x, k.y, k.w, k.h, 10);
      c.fill();
    }
    c.restore();
  }

  _drawPackets(c) {
    for (const p of this.packets) {
      if (p.t < 0) continue;
      c.fillStyle = '#fb923c';
      c.shadowColor = '#fb923c';
      c.shadowBlur = 12;
      c.beginPath();
      c.arc(p.x, p.y, 4, 0, Math.PI * 2);
      c.fill();
    }
    c.shadowBlur = 0;
  }

  _drawElements(c) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 12px ${FONT_MONO}`;
    for (const e of this.elements) {
      const w = c.measureText(e.label).width + 16;
      c.save();
      c.translate(e.x, e.y);
      c.rotate(Math.sin(e.rot) * 0.25);
      roundRectPath(c, -w / 2, -11, w, 22, 6);
      c.fillStyle = 'rgba(248,250,252,.95)';
      c.fill();
      c.strokeStyle = '#22e6ff';
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = '#0f172a';
      c.fillText(e.label, 0, 1);
      c.restore();
    }
  }

  _drawDrops(c) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const d of this.drops) {
      const P = POWERUPS[d.type];
      const bob = Math.sin(d.t * 8) * 2;
      c.save();
      c.translate(d.x, d.y + bob);
      c.shadowColor = P.color;
      c.shadowBlur = 16;
      roundRectPath(c, -36, -12, 72, 24, 12);
      c.fillStyle = hexA(P.color, 0.3);
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = P.color;
      c.stroke();
      c.shadowBlur = 0;
      c.font = `800 10px ${FONT_DISPLAY}`;
      c.fillStyle = '#fff';
      c.fillText(P.label, 0, 1);
      c.restore();
    }
  }

  _drawLasers(c) {
    c.fillStyle = '#ff3ea5';
    c.shadowColor = '#ff3ea5';
    c.shadowBlur = 10;
    for (const l of this.lasers) c.fillRect(l.x - 1.5, l.y - 14, 3, 14);
    c.shadowBlur = 0;
  }

  _drawBullets(c) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 11px ${FONT_MONO}`;
    for (const s of this.bullets) {
      const w = c.measureText(s.label).width + 12;
      c.save();
      c.shadowColor = '#ff3355';
      c.shadowBlur = 14;
      roundRectPath(c, s.x - w / 2, s.y - 9, w, 18, 5);
      c.fillStyle = '#2a0611';
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = '#ff3355';
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = '#ffd1d9';
      c.fillText(s.label, s.x, s.y + 1);
      c.restore();
    }
  }

  _drawShield(c) {
    const t = this.effects.shield;
    if (t <= 0) return;
    if (t < 3 && Math.sin(this.time * 20) < 0) return;
    const y = this.H - 10;
    c.save();
    c.shadowColor = '#34d399';
    c.shadowBlur = 14;
    c.fillStyle = 'rgba(52,211,153,.85)';
    c.fillRect(0, y, this.W, 3);
    c.fillStyle = 'rgba(52,211,153,.12)';
    c.fillRect(0, y - 8, this.W, 8);
    c.restore();
  }

  _drawPaddle(c) {
    if (this.state === 'over') return;
    const p = this.paddle;
    const squash = p.bump * 3;
    const x = p.x - p.w / 2;
    const y = p.y + squash / 2;
    const h = p.h - squash;
    c.save();
    c.shadowColor = '#22e6ff';
    c.shadowBlur = 18;
    const g = c.createLinearGradient(x, 0, x + p.w, 0);
    g.addColorStop(0, '#22e6ff');
    g.addColorStop(0.5, '#3b82ff');
    g.addColorStop(1, '#a855f7');
    roundRectPath(c, x, y, p.w, h, h / 2);
    c.fillStyle = g;
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,255,255,.45)';
    c.fillRect(x + 10, y + 2, p.w - 20, 2);
    if (this.effects.laser > 0) {
      c.fillStyle = '#ff3ea5';
      c.fillRect(x + 5, y - 6, 6, 8);
      c.fillRect(x + p.w - 11, y - 6, 6, 8);
    }
    c.restore();
  }

  _drawBalls(c) {
    const color = this.effects.overdrive > 0 ? '#ff3355' : this.effects.slow > 0 ? '#c084fc' : '#22e6ff';
    for (const b of this.balls) {
      for (let i = 0; i < b.trail.length; i += 2) {
        const a = i / b.trail.length;
        c.globalAlpha = a * 0.4;
        c.fillStyle = color;
        c.beginPath();
        c.arc(b.trail[i], b.trail[i + 1], BALL_R * a, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      c.shadowColor = color;
      c.shadowBlur = 18;
      const g = c.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, BALL_R);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, color);
      c.fillStyle = g;
      c.beginPath();
      c.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      c.fill();
      c.shadowBlur = 0;
    }
  }

  _drawParticles(c) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const p of this.particles) {
      c.globalAlpha = Math.min(1, p.life * 2);
      c.fillStyle = p.color;
      if (p.kind === 'frag') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        c.restore();
      } else if (p.kind === 'txt') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.font = `700 ${p.size}px ${FONT_MONO}`;
        c.fillText(p.text, 0, 0);
        c.restore();
      } else {
        c.fillRect(p.x, p.y, p.size, p.size);
      }
    }
    c.globalAlpha = 1;
  }

  _drawRings(c) {
    for (const r of this.rings) {
      const u = r.t / 0.6;
      c.globalAlpha = 1 - u;
      c.strokeStyle = r.color;
      c.lineWidth = 3 * (1 - u) + 0.5;
      c.beginPath();
      c.arc(r.x, r.y, r.maxR * (0.2 + 0.8 * u), 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  _drawTexts(c) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const t of this.texts) {
      const u = t.t / t.life;
      c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      c.font = `800 ${t.size}px ${t.size >= 18 ? FONT_DISPLAY : FONT_MONO}`;
      const y = t.y - u * (t.size >= 18 ? 12 : 30);
      c.strokeStyle = 'rgba(4,7,20,.85)';
      c.lineWidth = 4;
      c.strokeText(t.text, t.x, y);
      c.fillStyle = t.color;
      c.fillText(t.text, t.x, y);
    }
    c.globalAlpha = 1;
  }

  _drawGlitch() {
    const c = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < 4; i++) {
      const y = Math.random() * ch;
      const h = rand(4, 22) * this.pxRatio;
      const off = rand(-18, 18) * this.pxRatio;
      c.drawImage(this.canvas, 0, y, cw, h, off, y, cw, h);
    }
    c.globalCompositeOperation = 'screen';
    c.fillStyle = Math.random() < 0.5 ? 'rgba(255,62,165,.07)' : 'rgba(34,230,255,.07)';
    c.fillRect(0, 0, cw, ch);
    c.restore();
  }

  _drawHint(c) {
    c.save();
    c.globalAlpha = 0.55 + 0.45 * Math.sin(this.time * 4);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${this.portrait ? 15 : 16}px ${FONT_DISPLAY}`;
    c.fillStyle = '#22e6ff';
    c.fillText(this.portrait ? 'TOUCHE POUR LANCER' : 'CLIC OU ESPACE POUR LANCER', this.W / 2, this.paddle.y - 70);
    c.restore();
  }
}
