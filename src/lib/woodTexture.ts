// A procedural hardwood texture for countertops and desk tops: glued-up strips with
// long, wavy grain, tinted from one base colour. Imported only from lazily loaded
// three.js code.

import * as THREE from 'three';

const W = 1024;
const H = 512;
const cache = new Map<number, THREE.CanvasTexture>();

/** Small seeded PRNG so a colour always draws the same board. */
function random(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(color: number, amount: number): string {
  const c = new THREE.Color(color);
  const target = amount < 0 ? new THREE.Color(0x140a04) : new THREE.Color(0xfff4e0);
  c.lerp(target, Math.abs(amount));
  return `#${c.getHexString()}`;
}

/**
 * The grain runs along the texture's width, which a box's top face maps to its length.
 * Shared and cached by colour; callers don't dispose it.
 */
export function woodTexture(base: number): THREE.CanvasTexture {
  const hit = cache.get(base);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rand = random(base);

  ctx.fillStyle = shade(base, 0);
  ctx.fillRect(0, 0, W, H);

  // Glued-up strips, each a little lighter or darker than its neighbours.
  const strips = 7;
  const stripH = H / strips;
  for (let s = 0; s < strips; s++) {
    const tone = (rand() - 0.5) * 0.22;
    ctx.fillStyle = shade(base, tone);
    ctx.fillRect(0, s * stripH, W, stripH);

    // Grain lines: long, gently wandering, darker than the strip.
    const lines = 16 + Math.floor(rand() * 10);
    for (let l = 0; l < lines; l++) {
      const y0 = s * stripH + rand() * stripH;
      const amp = 1 + rand() * 4;
      const freq = (0.5 + rand() * 2) * Math.PI * 2 / W;
      const phase = rand() * Math.PI * 2;
      ctx.strokeStyle = shade(base, rand() < 0.75 ? -(0.15 + rand() * 0.35) : 0.12 + rand() * 0.15);
      ctx.globalAlpha = 0.18 + rand() * 0.35;
      ctx.lineWidth = 0.6 + rand() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = y0 + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 3.1 + phase * 2) * amp * 0.3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // A cathedral figure now and then: nested arches along the strip.
    if (rand() < 0.5) {
      const cx = rand() * W;
      const cy = s * stripH + stripH / 2;
      ctx.strokeStyle = shade(base, -0.3);
      for (let r = 0; r < 6; r++) {
        ctx.globalAlpha = 0.12 + rand() * 0.12;
        ctx.lineWidth = 1 + rand() * 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 60 + r * 38, stripH * (0.14 + r * 0.06), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // The glue line.
    ctx.fillStyle = shade(base, -0.35);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, s * stripH, W, 1);
    ctx.globalAlpha = 1;
  }

  // Pores: fine dark flecks.
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = shade(base, -0.45);
    ctx.globalAlpha = 0.08 + rand() * 0.18;
    ctx.fillRect(rand() * W, rand() * H, 2 + rand() * 6, 1);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set(base, texture);
  return texture;
}
