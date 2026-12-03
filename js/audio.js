// Sons et musique synthétisés avec la Web Audio API : aucun fichier audio à charger.
const KEY = 'web-breaker:settings';

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Progression synthwave en la mineur : Am – F – C – G (une mesure chacun).
const CHORDS = [
  { root: 45, third: 3 },
  { root: 41, third: 4 },
  { root: 48, third: 4 },
  { root: 43, third: 4 },
];

const MODES = {
  menu: { bpm: 96, kick: false, arp: 'slow', lead: false },
  game: { bpm: 116, kick: true, arp: 'fast', lead: false },
  boss: { bpm: 134, kick: true, arp: 'fast', lead: true },
};

class SoundManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.noiseBuffer = null;
    this.listeners = new Set();
    this.settings = { sfx: true, music: true, musicVolume: 0.5, sfxVolume: 1 };
    try {
      Object.assign(this.settings, JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch {
      /* réglages par défaut */
    }
    this.musicMode = 'menu';
    this.musicTimer = null;
    this.step = 0;
    this.nextTime = 0;
    this.ducked = false;
  }

  get muted() {
    return !this.settings.sfx;
  }

  get musicOn() {
    return this.settings.music;
  }

  /** Les navigateurs exigent une interaction avant de jouer du son. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this._sfxLevel();
        this.master.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this._musicLevel();
        this.musicGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {
      /* son indisponible */
    }
  }

  _save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.listeners.forEach((fn) => fn(this.settings));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  toggle() {
    this.settings.sfx = !this.settings.sfx;
    this._save();
    return this.settings.sfx;
  }

  toggleMusic() {
    this.setMusic(!this.settings.music);
    return this.settings.music;
  }

  setMusic(on) {
    this.settings.music = on;
    this._save();
    if (on) this.startMusic(this.musicMode);
    else this.stopMusic();
  }

  setMusicVolume(v) {
    this.settings.musicVolume = Math.max(0, Math.min(1, v));
    this._applyMusicGain();
    this._save();
  }

  setSfxVolume(v) {
    this.settings.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.setTargetAtTime(this._sfxLevel(), this.ctx.currentTime, 0.02);
    this._save();
  }

  _sfxLevel() {
    // 0.55 était le niveau fixe d'origine : 100 % garde le même rendu qu'avant.
    return 0.55 * this.settings.sfxVolume;
  }

  duck(on) {
    this.ducked = on;
    this._applyMusicGain();
  }

  _musicLevel() {
    return this.settings.musicVolume * 0.35 * (this.ducked ? 0.35 : 1);
  }

  _applyMusicGain() {
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(this._musicLevel(), this.ctx.currentTime, 0.1);
  }

  /* ------------------------------ musique ------------------------------ */

  startMusic(mode = this.musicMode) {
    this.musicMode = mode;
    if (!this.settings.music || !this.ctx || this.musicTimer) return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.musicTimer = setInterval(() => this._schedule(), 25);
  }

  setMusicMode(mode) {
    this.musicMode = mode;
    if (this.settings.music && this.ctx && !this.musicTimer) this.startMusic(mode);
  }

  stopMusic() {
    clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  _schedule() {
    if (!this.ctx) return;
    const mode = MODES[this.musicMode] || MODES.menu;
    const stepDur = 60 / mode.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this._playStep(this.step, this.nextTime, mode, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  _voice(freq, t, dur, { type = 'sawtooth', vol = 0.1, cutoff = 1200 } = {}) {
    const o = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  _playStep(step, t, mode, stepDur) {
    const chord = CHORDS[Math.floor(step / 16) % CHORDS.length];
    const s = step % 16;
    // basse
    if (s % 2 === 0) {
      const n = chord.root + (s % 4 === 2 ? 12 : 0);
      this._voice(midi(n), t, stepDur * 1.8, { vol: 0.22, cutoff: 520 });
    }
    // arpège
    const tones = [0, chord.third, 7, 12];
    if (mode.arp === 'fast' || s % 2 === 0) {
      const n = chord.root + 24 + tones[(mode.arp === 'fast' ? s : s / 2) % 4];
      this._voice(midi(n), t, stepDur * 1.5, { type: 'square', vol: 0.05, cutoff: 2400 });
    }
    // lead du boss
    if (mode.lead && s % 8 === 0) {
      const n = chord.root + 36 + (s === 0 ? 0 : 7);
      this._voice(midi(n), t, stepDur * 6, { vol: 0.06, cutoff: 3200 });
    }
    // batterie
    if (mode.kick && s % 4 === 0) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(this.musicGain);
      o.start(t);
      o.stop(t + 0.2);
    }
    if (mode.kick && s % 4 === 2) this._noiseTo(this.musicGain, t, 0.04, 0.12, 7000, 'highpass');
    if (mode.lead && (s === 4 || s === 12)) this._noiseTo(this.musicGain, t, 0.12, 0.2, 1800, 'bandpass');
  }

  /* ---------------------------- effets sonores --------------------------- */

  _noiseBuf() {
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  _noiseTo(dest, t, dur, vol, freq, type = 'lowpass') {
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf();
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  tone(freq, dur, { type = 'square', vol = 0.12, slide = 0, delay = 0 } = {}) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise(dur, vol = 0.2, { delay = 0, filter = 1500 } = {}) {
    if (this.muted || !this.ctx) return;
    this._noiseTo(this.master, this.ctx.currentTime + delay, dur, vol, filter);
  }

  click() { this.tone(660, 0.05, { type: 'triangle', vol: 0.08 }); }
  paddle() { this.tone(220, 0.09, { type: 'triangle', vol: 0.2, slide: 140 }); }
  wall() { this.tone(170, 0.04, { type: 'sine', vol: 0.08 }); }
  hit(combo = 0) { this.tone(380 + Math.min(combo, 14) * 45, 0.06, { vol: 0.07 }); }
  armor() {
    this.tone(900, 0.05, { vol: 0.06 });
    this.tone(1350, 0.05, { vol: 0.05, delay: 0.03 });
  }
  brick() {
    this.noise(0.12, 0.16, { filter: 2400 });
    this.tone(150, 0.12, { type: 'sawtooth', vol: 0.05, slide: -90 });
  }
  explosion() {
    this.noise(0.6, 0.35, { filter: 800 });
    this.tone(90, 0.55, { type: 'sawtooth', vol: 0.12, slide: -60 });
  }
  powerup() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.09, { type: 'triangle', vol: 0.12, delay: i * 0.06 }));
  }
  achievement() {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, { type: 'triangle', vol: 0.12, delay: i * 0.08 }));
  }
  collect() { this.tone(880, 0.08, { type: 'triangle', vol: 0.1, slide: 440 }); }
  laser() { this.tone(1500, 0.07, { type: 'sawtooth', vol: 0.03, slide: -1000 }); }
  launch() { this.tone(500, 0.12, { type: 'triangle', vol: 0.12, slide: 320 }); }
  lose() { this.tone(440, 0.55, { type: 'sawtooth', vol: 0.12, slide: -380 }); }
  shield() { this.tone(300, 0.2, { type: 'sine', vol: 0.18, slide: 600 }); }
  glitch() {
    for (let i = 0; i < 6; i++) this.tone(200 + Math.random() * 1600, 0.05, { vol: 0.05, delay: i * 0.04 });
  }
  level() {
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.15, { vol: 0.07, delay: i * 0.09 }));
  }
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.32, { type: 'triangle', vol: 0.14, delay: i * 0.2 }));
  }
  victory() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.2, { vol: 0.07, delay: i * 0.11 }));
  }
}

export const sound = new SoundManager();
