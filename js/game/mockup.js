// Dessine le « vrai » site web caché derrière le mur de briques.
// Les briques HTML détruites révèlent la portion du site qui se trouve dessous.
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function buildSiteMockup(w, h, ratio) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * ratio));
  cv.height = Math.max(1, Math.round(h * ratio));
  const g = cv.getContext('2d');
  g.scale(ratio, ratio);
  g.textBaseline = 'middle';

  // fond
  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, w, h);

  // en-tête
  const hb = Math.max(24, h * 0.13);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, hb);
  g.fillStyle = '#e2e8f0';
  g.fillRect(0, hb - 1, w, 1);
  g.fillStyle = '#0f172a';
  g.font = `800 ${hb * 0.45}px Inter, sans-serif`;
  g.fillText('◆ MonSite', 12, hb / 2);
  g.font = `600 ${hb * 0.32}px Inter, sans-serif`;
  let x = w - 12;
  ['Contact', 'Blog', 'Produits', 'Accueil'].forEach((item, i) => {
    const tw = g.measureText(item).width;
    x -= tw;
    if (i === 0) {
      g.fillStyle = '#f97316';
      roundRect(g, x - 8, hb * 0.22, tw + 16, hb * 0.56, 6);
      g.fill();
      g.fillStyle = '#fff';
    } else g.fillStyle = '#334155';
    g.fillText(item, x, hb / 2);
    x -= i === 0 ? 28 : 20;
  });

  // héros
  const heroTop = hb + h * 0.07;
  const fs = Math.min(34, h * 0.1);
  g.font = `800 ${fs}px Inter, sans-serif`;
  g.fillStyle = '#0f172a';
  g.fillText('Le site le plus', 18, heroTop + fs * 0.5);
  g.fillStyle = '#f97316';
  g.fillText('solide du web.', 18, heroTop + fs * 1.6);
  g.fillStyle = '#cbd5e1';
  const lineY = heroTop + fs * 2.5;
  [0.42, 0.36, 0.3].forEach((p, i) => {
    roundRect(g, 18, lineY + i * fs * 0.42, w * p, fs * 0.2, 3);
    g.fill();
  });
  const by = lineY + fs * 1.4;
  g.fillStyle = '#f97316';
  roundRect(g, 18, by, fs * 3.6, fs * 0.85, 8);
  g.fill();
  g.fillStyle = '#fff';
  g.font = `700 ${fs * 0.36}px Inter, sans-serif`;
  g.fillText('Commencer', 18 + fs * 0.6, by + fs * 0.43);
  g.strokeStyle = '#0f172a';
  g.lineWidth = 1.5;
  roundRect(g, 18 + fs * 3.9, by, fs * 3.6, fs * 0.85, 8);
  g.stroke();
  g.fillStyle = '#0f172a';
  g.fillText('En savoir plus', 18 + fs * 4.3, by + fs * 0.43);

  // grande image
  const ix = w * 0.58;
  const iy = hb + h * 0.05;
  const iw = w * 0.38;
  const ih = h * 0.4;
  g.save();
  roundRect(g, ix, iy, iw, ih, 10);
  g.clip();
  const sky = g.createLinearGradient(0, iy, 0, iy + ih);
  sky.addColorStop(0, '#7dd3fc');
  sky.addColorStop(1, '#c4b5fd');
  g.fillStyle = sky;
  g.fillRect(ix, iy, iw, ih);
  g.fillStyle = '#fde047';
  g.beginPath();
  g.arc(ix + iw * 0.75, iy + ih * 0.3, ih * 0.13, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#6d28d9';
  g.beginPath();
  g.moveTo(ix, iy + ih);
  g.lineTo(ix + iw * 0.3, iy + ih * 0.45);
  g.lineTo(ix + iw * 0.55, iy + ih);
  g.fill();
  g.fillStyle = '#4c1d95';
  g.beginPath();
  g.moveTo(ix + iw * 0.35, iy + ih);
  g.lineTo(ix + iw * 0.7, iy + ih * 0.35);
  g.lineTo(ix + iw, iy + ih * 0.8);
  g.lineTo(ix + iw, iy + ih);
  g.fill();
  g.restore();

  // cartes produits
  const cy = h * 0.6;
  const cw = (w - 12 * 5) / 4;
  const ch = h * 0.27;
  const tints = [['#fdba74', '#f97316'], ['#93c5fd', '#3b82f6'], ['#86efac', '#16a34a'], ['#f0abfc', '#c026d3']];
  const names = ['Pack Pro', 'Cloud Infini', 'IA Magique', 'Support 24/7'];
  for (let i = 0; i < 4; i++) {
    const cx = 12 + i * (cw + 12);
    g.fillStyle = '#ffffff';
    roundRect(g, cx, cy, cw, ch, 8);
    g.fill();
    g.strokeStyle = '#e2e8f0';
    g.lineWidth = 1;
    g.stroke();
    const grad = g.createLinearGradient(cx, cy, cx + cw, cy + ch);
    grad.addColorStop(0, tints[i][0]);
    grad.addColorStop(1, tints[i][1]);
    g.fillStyle = grad;
    roundRect(g, cx + 6, cy + 6, cw - 12, ch * 0.45, 6);
    g.fill();
    g.fillStyle = '#0f172a';
    g.font = `700 ${Math.min(14, ch * 0.14)}px Inter, sans-serif`;
    g.fillText(names[i], cx + 8, cy + ch * 0.64);
    g.fillStyle = '#f97316';
    g.font = `700 ${Math.min(12, ch * 0.12)}px Inter, sans-serif`;
    g.fillText(`${[29, 49, 99, 19][i]},99 €`, cx + 8, cy + ch * 0.84);
  }

  // pied de page
  const fy = h * 0.92;
  g.fillStyle = '#0f172a';
  g.fillRect(0, fy, w, h - fy);
  g.fillStyle = '#94a3b8';
  g.font = `500 ${Math.max(8, (h - fy) * 0.45)}px Inter, sans-serif`;
  g.fillText('© 2026 MonSite — Tous droits réservés', 12, fy + (h - fy) / 2);

  return cv;
}
