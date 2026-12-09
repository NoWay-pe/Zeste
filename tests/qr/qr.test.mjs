// Vérifie l'encodeur QR de qr.js : chaque code produit est relu par jsQR (décodeur indépendant).
// Lancer : node tests/qr/qr.test.mjs (jsQR installé à côté : npm i jsqr, voir tests/qr/README.md).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(process.env.JSQR_DIR ? path.join(process.env.JSQR_DIR, 'x.js') : import.meta.url);
const jsQR = require('jsqr');
const ctx = { TextEncoder, esc: s => String(s) }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(here, '../../qr.js'), 'utf8'), ctx);
const decode = M => {
  const q = 4, s = 4, n = M.length, W = (n + 2 * q) * s, px = new Uint8ClampedArray(W * W * 4).fill(255);
  M.forEach((row, y) => row.forEach((on, x) => { if (!on) return; for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) { const i = (((y + q) * s + dy) * W + (x + q) * s + dx) * 4; px[i] = px[i + 1] = px[i + 2] = 0; } }));
  const r = jsQR(px, W, W); return r && r.data;
};
let ok = 0, bad = 0; const sizes = new Set();
const chk = (t, label) => { const M = ctx.qrMatrix(t); sizes.add(M && M.length); const got = M && decode(M); if (got === t) ok++; else { bad++; console.log('ÉCHEC', label, JSON.stringify(t).slice(0, 80), '→', got); } };
chk('https://zeste-cocktail.fr/#/party/AbCdEfGhIjKlMnOpQrStUv', 'lien de party');
const al = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_/:.#?é';
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let len = 1; len <= 213; len += (len < 30 ? 1 : 3)) for (let k = 0; k < 2; k++) chk(Array.from({ length: len }, () => al[Math.floor(rnd() * 66)]).join('').slice(0, len), 'long. ' + len);
console.log(ctx.qrMatrix('x'.repeat(214)) === null ? 'trop long refusé : ok' : 'ÉCHEC : texte trop long accepté');
console.log(`${ok} codes relus, ${bad} échecs ; tailles ${[...sizes].sort((a, b) => a - b).join(', ')}`);
process.exit(bad ? 1 : 0);
