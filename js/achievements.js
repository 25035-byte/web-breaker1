import { getUnlocked, unlock } from './storage.js';

export const ACHIEVEMENTS = [
  { id: 'first', icon: 'spark', name: 'Premier coup', desc: 'Détruire une première brique.' },
  { id: 'combo10', icon: 'chain', name: 'Réaction en chaîne', desc: 'Atteindre un combo ×10.' },
  { id: 'css', icon: 'brush', name: 'Feuille blanche', desc: 'Retirer le CSS de 15 briques en une partie.' },
  { id: 'db', icon: 'db', name: 'DROP DATABASE', desc: 'Détruire 5 bases de données en une partie.' },
  { id: 'firewall', icon: 'lock', name: 'Pare-feu percé', desc: 'Détruire 10 briques de sécurité en une partie.' },
  { id: 'collector', icon: 'tag', name: 'Collectionneur de balises', desc: 'Récupérer 10 balises HTML en une partie.' },
  { id: 'chaos', icon: 'balls', name: 'Chaos total', desc: 'Avoir 6 balles en jeu en même temps.' },
  { id: 'arsenal', icon: 'bolt', name: 'Arsenal complet', desc: 'Attraper les 4 power-ups différents en une partie.' },
  { id: 'flawless', icon: 'shield', name: 'Sans faute', desc: 'Terminer un niveau sans perdre de vie.' },
  { id: 'boss', icon: 'skull', name: 'MegaCorp.com hors ligne', desc: 'Vaincre le boss.' },
  { id: 'victory', icon: 'crown', name: 'Apocalypse numérique', desc: 'Terminer les 5 niveaux.' },
  { id: 'score', icon: 'star', name: 'Hacker d’élite', desc: 'Dépasser 30 000 points.' },
];

/**
 * Suit les événements du moteur pendant une partie et débloque les succès.
 * onUnlock(achievement) est appelé une seule fois par succès (sauvegardé en localStorage).
 */
export class AchievementTracker {
  constructor(onUnlock) {
    this.onUnlock = onUnlock;
    this.reset();
  }

  reset() {
    this.counts = { css: 0, db: 0, security: 0, element: 0 };
    this.powerups = new Set();
    this.session = [];
  }

  _give(id) {
    if (!unlock(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    this.session.push(a);
    this.onUnlock?.(a);
  }

  handle(name, data) {
    switch (name) {
      case 'brick':
        this._give('first');
        if (data.combo >= 10) this._give('combo10');
        if (data.type === 'db' && ++this.counts.db >= 5) this._give('db');
        if (data.type === 'security' && ++this.counts.security >= 10) this._give('firewall');
        break;
      case 'unstyled':
        if (++this.counts.css >= 15) this._give('css');
        break;
      case 'element':
        if (data.count >= 10) this._give('collector');
        break;
      case 'balls':
        if (data.count >= 6) this._give('chaos');
        break;
      case 'powerup':
        this.powerups.add(data.type);
        if (this.powerups.size >= 4) this._give('arsenal');
        break;
      case 'levelCleared':
        if (data.flawless) this._give('flawless');
        if (data.last) this._give('victory');
        break;
      case 'boss':
        this._give('boss');
        break;
      default:
        break;
    }
  }

  checkScore(score) {
    if (score >= 30000) this._give('score');
  }
}

export function unlockedCount() {
  const u = getUnlocked();
  return ACHIEVEMENTS.filter((a) => u[a.id]).length;
}
