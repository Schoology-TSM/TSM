// Procedural weapon skin textures drawn to canvas.

import * as THREE from '../../vendor/three/three.module.js';
import { SKIN_BY_ID, qualityById } from '../config/skins.js';
import { makeRng } from './geo.js';

const SIZE = 256;
const canvasCache = new Map();
const textureCache = new Map();

function blob(ctx, rng, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const pts = 9;
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const rr = r * (0.6 + rng() * 0.6);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr * 0.7;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

const PATTERNS = {
  solid(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rng() < 0.5 ? c[1] : c[0];
      ctx.fillRect(rng() * SIZE, rng() * SIZE, 2, 2);
    }
    ctx.globalAlpha = 1;
  },
  camo(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let layer = 1; layer < c.length; layer++) {
      for (let i = 0; i < 14; i++) blob(ctx, rng, rng() * SIZE, rng() * SIZE, 18 + rng() * 26, c[layer]);
    }
  },
  noise(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = c[1 + Math.floor(rng() * (c.length - 1))];
      ctx.globalAlpha = 0.2 + rng() * 0.5;
      const s = 2 + rng() * 6;
      ctx.fillRect(rng() * SIZE, rng() * SIZE, s, s);
    }
    ctx.globalAlpha = 1;
  },
  stripes(ctx, c) {
    ctx.fillStyle = c[1];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = c[0];
    ctx.save();
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.rotate(Math.PI / 4);
    for (let i = -SIZE; i < SIZE; i += 40) ctx.fillRect(i, -SIZE, 20, SIZE * 2);
    ctx.restore();
  },
  digital(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    const s = 8;
    for (let layer = 1; layer < c.length; layer++) {
      for (let i = 0; i < 60; i++) {
        const x = Math.floor(rng() * (SIZE / s)) * s;
        const y = Math.floor(rng() * (SIZE / s)) * s;
        ctx.fillStyle = c[layer];
        const w = (1 + Math.floor(rng() * 4)) * s;
        const h = (1 + Math.floor(rng() * 3)) * s;
        ctx.fillRect(x, y, w, h);
      }
    }
  },
  tiger(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = c[1];
    for (let i = 0; i < 16; i++) {
      const y = rng() * SIZE;
      ctx.beginPath();
      ctx.moveTo(0, y);
      const w = 6 + rng() * 10;
      for (let x = 0; x <= SIZE; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 10 + (rng() - 0.5) * 8);
      for (let x = SIZE; x >= 0; x -= 16) ctx.lineTo(x, y + w + Math.sin(x * 0.05 + i) * 10 * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  },
  carbon(ctx, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    const s = 8;
    for (let y = 0; y < SIZE; y += s) {
      for (let x = 0; x < SIZE; x += s) {
        const alt = ((x + y) / s) % 2 === 0;
        const g = ctx.createLinearGradient(x, y, alt ? x + s : x, alt ? y : y + s);
        g.addColorStop(0, c[1]);
        g.addColorStop(1, c[0]);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, s - 1, s - 1);
      }
    }
  },
  gradient(ctx, c) {
    const g = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    c.forEach((col, i) => g.addColorStop(i / (c.length - 1), col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  },
  grid(ctx, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineWidth = 2;
    for (let i = 0; i <= SIZE; i += 32) {
      ctx.strokeStyle = c[1];
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, SIZE);
      ctx.stroke();
      ctx.strokeStyle = c[2];
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(SIZE, i);
      ctx.stroke();
    }
  },
  hex(ctx, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = c[1];
    ctx.lineWidth = 3;
    const r = 16;
    const h = Math.sqrt(3) * r;
    for (let row = -1; row < SIZE / h + 1; row++) {
      for (let col = -1; col < SIZE / (r * 1.5) + 1; col++) {
        const x = col * r * 1.5;
        const y = row * h + (col % 2 ? h / 2 : 0);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = x + Math.cos(a) * (r - 2);
          const py = y + Math.sin(a) * (r - 2);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  },
  drip(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = c[1];
    ctx.fillRect(0, 0, SIZE, 40);
    for (let i = 0; i < 26; i++) {
      const x = rng() * SIZE;
      const len = 30 + rng() * 150;
      const w = 5 + rng() * 10;
      ctx.fillRect(x, 30, w, len);
      ctx.beginPath();
      ctx.arc(x + w / 2, 30 + len, w / 2 + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  waves(ctx, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 14; i++) {
      ctx.strokeStyle = c[1 + (i % (c.length - 1))];
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 0; x <= SIZE; x += 4) {
        const y = i * 20 + Math.sin(x * 0.06 + i * 0.7) * 8;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },
  gold(ctx, c) {
    const g = ctx.createLinearGradient(0, 0, SIZE, SIZE * 0.6);
    g.addColorStop(0, c[1]);
    g.addColorStop(0.35, c[0]);
    g.addColorStop(0.5, c[2]);
    g.addColorStop(0.65, c[0]);
    g.addColorStop(1, c[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = 'rgba(120,80,0,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < SIZE; i += 24) {
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, i, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
  galaxy(ctx, c, rng) {
    const g = ctx.createRadialGradient(SIZE * 0.4, SIZE * 0.5, 10, SIZE / 2, SIZE / 2, SIZE * 0.8);
    g.addColorStop(0, c[2]);
    g.addColorStop(0.35, c[1]);
    g.addColorStop(1, c[0]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = c[3];
      ctx.globalAlpha = 0.3 + rng() * 0.7;
      const s = rng() < 0.9 ? 1.5 : 3;
      ctx.fillRect(rng() * SIZE, rng() * SIZE, s, s);
    }
    ctx.globalAlpha = 1;
  },
  fire(ctx, c, rng) {
    const g = ctx.createLinearGradient(0, SIZE, 0, 0);
    g.addColorStop(0, c[2]);
    g.addColorStop(0.35, c[1]);
    g.addColorStop(1, c[0]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = c[0];
    for (let i = 0; i < 12; i++) {
      const x = rng() * SIZE;
      ctx.beginPath();
      ctx.moveTo(x - 20, 0);
      ctx.quadraticCurveTo(x + (rng() - 0.5) * 40, 80 + rng() * 60, x + 20, 0);
      ctx.fill();
    }
  },
  ice(ctx, c, rng) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = c[1];
    ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      let x = rng() * SIZE;
      let y = rng() * SIZE;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rng() - 0.5) * 60;
        y += (rng() - 0.5) * 60;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = c[2];
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 10; i++) blob(ctx, rng, rng() * SIZE, rng() * SIZE, 20 + rng() * 20, c[2]);
    ctx.globalAlpha = 1;
  },
  scales(ctx, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, SIZE, SIZE);
    const r = 14;
    for (let row = 0; row < SIZE / (r * 0.8) + 2; row++) {
      for (let col = -1; col < SIZE / (r * 2) + 1; col++) {
        const x = col * r * 2 + (row % 2 ? r : 0);
        const y = row * r * 0.8;
        const g = ctx.createRadialGradient(x, y + r * 0.5, 2, x, y, r);
        g.addColorStop(0, c[2]);
        g.addColorStop(0.6, c[1]);
        g.addColorStop(1, c[0]);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI);
        ctx.fill();
      }
    }
  },
};

function drawWear(ctx, wear, rng) {
  if (wear <= 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(210,210,200,0.55)';
  ctx.lineWidth = 1;
  const scratches = Math.floor(wear * 90);
  for (let i = 0; i < scratches; i++) {
    const x = rng() * SIZE;
    const y = rng() * SIZE;
    const a = rng() * Math.PI;
    const l = 4 + rng() * 22;
    ctx.globalAlpha = 0.3 + rng() * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  // chipped paint showing dark metal
  ctx.fillStyle = '#2a2b2e';
  const chips = Math.floor(wear * wear * 60);
  for (let i = 0; i < chips; i++) {
    ctx.globalAlpha = 0.6 + rng() * 0.4;
    blob(ctx, rng, rng() * SIZE, rng() * SIZE, 2 + rng() * 7 * wear, '#2a2b2e');
  }
  ctx.globalAlpha = wear * 0.25;
  ctx.fillStyle = '#6b6152';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();
}

export function skinCanvas(skinId, qualityId = 'flawless') {
  const key = `${skinId}:${qualityId}`;
  if (canvasCache.has(key)) return canvasCache.get(key);
  const skin = SKIN_BY_ID[skinId] || SKIN_BY_ID.default;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  let seed = 0;
  for (const ch of skin.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rng = makeRng(seed);
  (PATTERNS[skin.pattern] || PATTERNS.solid)(ctx, skin.colors, rng);
  drawWear(ctx, qualityById(qualityId).wear, makeRng(seed + 99));
  canvasCache.set(key, canvas);
  return canvas;
}

export function skinTexture(skinId, qualityId) {
  const key = `${skinId}:${qualityId}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = new THREE.CanvasTexture(skinCanvas(skinId, qualityId));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

const urlCache = new Map();
export function skinDataUrl(skinId, qualityId) {
  const key = `${skinId}:${qualityId}`;
  if (!urlCache.has(key)) urlCache.set(key, skinCanvas(skinId, qualityId).toDataURL('image/png'));
  return urlCache.get(key);
}
