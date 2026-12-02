// Meilleurs scores en localStorage (aucun backend).
const KEY = 'web-breaker:scores';
const MAX = 10;

const isEntry = (e) =>
  e && typeof e.name === 'string' && Number.isFinite(e.score) && typeof e.id === 'string';

export function getScores() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(isEntry).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function getBest() {
  return getScores()[0]?.score ?? 0;
}

export function qualifies(score) {
  if (score <= 0) return false;
  const list = getScores();
  return list.length < MAX || score > list[list.length - 1].score;
}

export function saveScore({ name, score, level, victory }) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: (name || '').trim().slice(0, 16) || 'Anonyme',
    score: Math.round(score),
    level,
    victory: Boolean(victory),
    date: new Date().toISOString(),
  };
  const list = [...getScores(), entry].sort((a, b) => b.score - a.score).slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* stockage indisponible : le score reste affiché mais n'est pas gardé */
  }
  return { entry, rank: list.findIndex((e) => e.id === entry.id) + 1 };
}

export function clearScores() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* rien à faire */
  }
}

/* ----------------------------- succès ----------------------------- */
const ACH_KEY = 'web-breaker:achievements';

export function getUnlocked() {
  try {
    const obj = JSON.parse(localStorage.getItem(ACH_KEY) || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

export function unlock(id) {
  const all = getUnlocked();
  if (all[id]) return false;
  all[id] = new Date().toISOString();
  try {
    localStorage.setItem(ACH_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
  return true;
}

export function resetAchievements() {
  try {
    localStorage.removeItem(ACH_KEY);
  } catch {
    /* ignore */
  }
}
