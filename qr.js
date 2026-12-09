/* Zeste : QR code de la Zeste party (lien d'invitation), dessiné en SVG.
   Encodeur réduit au nécessaire : mode octets, correction d'erreur M (15 %), versions 1 à 10 (jusqu'à 213 octets ;
   le lien d'une party en fait une soixantaine). D'après la norme ISO/IEC 18004 et l'implémentation de référence de Nayuki (MIT).
   Pas de bibliothèque externe : quelques Ko au lieu de 50, et rien à charger depuis un autre site. */
'use strict';

const QR_EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // octets de correction par bloc, niveau M, versions 1 à 10
const QR_BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];        // nombre de blocs, niveau M

/* Multiplication dans GF(256), polynôme 0x11D. */
function qrMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
  return z;
}
function qrDivisor(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1;
  let root = 1;
  for (let i = 0; i < deg; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = qrMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    root = qrMul(root, 2);
  }
  return r;
}
function qrRemainder(data, div) {
  const r = div.map(() => 0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= qrMul(c, f); }); }
  return r;
}
/* Nombre de modules de données (hors motifs fixes) d'une version. */
function qrRawModules(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
}
function qrAlignPos(v, size) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6];
  for (let p = size - 7; r.length < n; p -= step) r.splice(1, 0, p);
  return r;
}

/* Matrice du QR code : tableau de lignes de booléens (true = module foncé). null si le texte est trop long. */
function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1;
  const dataCap = x => Math.floor(qrRawModules(x) / 8) - QR_EC[x - 1] * QR_BLOCKS[x - 1];
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataCap(v) * 8) v++;
  if (v > 10) return null;
  const cap = dataCap(v), bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0));
  for (let p = 0xEC; data.length < cap; p ^= 0xEC ^ 0x11) data.push(p);

  // Blocs et correction d'erreur, puis entrelacement.
  const nb = QR_BLOCKS[v - 1], ec = QR_EC[v - 1], raw = Math.floor(qrRawModules(v) / 8);
  const nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = qrDivisor(ec), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = data.slice(k, k + shortLen - ec + (i < nShort ? 0 : 1)); k += d.length;
    const e = qrRemainder(d, div); if (i < nShort) d.push(0);
    blocks.push(d.concat(e));
  }
  const words = [];
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ec || j >= nShort) words.push(b[i]); });

  // Motifs fixes.
  const size = v * 4 + 17, M = [], F = [];
  for (let y = 0; y < size; y++) { M.push(new Array(size).fill(false)); F.push(new Array(size).fill(false)); }
  const fn = (x, y, on) => { M[y][x] = on; F[y][x] = true; };
  for (let i = 0; i < size; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
  [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([cx, cy]) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < size && y >= 0 && y < size) fn(x, y, d !== 2 && d !== 4);
    }
  });
  const al = qrAlignPos(v, size), last = al.length - 1;
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = mask => {
    const d = (0 << 3) | mask; // niveau M = 00
    let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) fn(8, i, bit(i));
    fn(8, 7, bit(6)); fn(8, 8, bit(7)); fn(7, 8, bit(8));
    for (let i = 9; i < 15; i++) fn(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) fn(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) fn(8, size - 15 + i, bit(i));
    fn(8, size - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const on = ((b >>> i) & 1) === 1, a = size - 11 + i % 3, c = Math.floor(i / 3); fn(a, c, on); fn(c, a, on); }
  }

  // Données, en zigzag depuis le coin inférieur droit.
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!F[y][x] && i < words.length * 8) { M[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }

  // Masque : les 8 sont essayés, le moins pénalisé est gardé (lecture plus sûre).
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
  const applyMask = m => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!F[y][x] && MASKS[m](x, y)) M[y][x] = !M[y][x]; };
  let best = 0, bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m); format(m);
    const s = qrPenalty(M, size);
    if (s < bestScore) { best = m; bestScore = s; }
    applyMask(m); // le masque est son propre inverse
  }
  applyMask(best); format(best);
  return M;
}
function qrPenalty(M, size) {
  let score = 0, dark = 0;
  const hist = (h, run) => { if (h[0] === 0) run += size; h.pop(); h.unshift(run); };
  const count = h => { const n = h[1], core = n > 0 && h[2] === n && h[3] === n * 3 && h[4] === n && h[5] === n; return (core && h[0] >= n * 4 && h[6] >= n ? 1 : 0) + (core && h[6] >= n * 4 && h[0] >= n ? 1 : 0); };
  const line = get => {
    let color = false, run = 0; const h = [0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < size; k++) {
      if (get(k) === color) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
      else { hist(h, run); if (!color) score += count(h) * 40; color = get(k); run = 1; }
    }
    if (color) { hist(h, run); run = 0; }
    run += size; hist(h, run); score += count(h) * 40;
  };
  for (let y = 0; y < size; y++) line(x => M[y][x]);
  for (let x = 0; x < size; x++) line(y => M[y][x]);
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) score += 3; }
  M.forEach(r => r.forEach(c => { if (c) dark++; }));
  const total = size * size;
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return score;
}
/* SVG : un seul tracé, marge de 4 modules (zone de silence exigée par la norme). Toujours foncé sur blanc, même en thème sombre. */
function qrSVG(text, label) {
  const M = qrMatrix(text); if (!M) return '';
  const n = M.length, q = 4; let d = '';
  M.forEach((row, y) => { for (let x = 0; x < n; x++) { if (!row[x]) continue; let w = 1; while (x + w < n && row[x + w]) w++; d += `M${x + q} ${y + q}h${w}v1h-${w}z`; x += w - 1; } });
  return `<svg class="qr" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" role="img" aria-label="${esc(label || 'QR code')}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
