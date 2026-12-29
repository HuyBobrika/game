import * as THREE from 'three';

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, seed = 17) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Периодический гладкий шум для бесшовных луж и вариации керамики
function tileNoise(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const mod = (n) => ((n % freq) + freq) % freq;
  const n00 = hash2(mod(xi), mod(yi), seed);
  const n10 = hash2(mod(xi + 1), mod(yi), seed);
  const n01 = hash2(mod(xi), mod(yi + 1), seed);
  const n11 = hash2(mod(xi + 1), mod(yi + 1), seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmTile(u, v, seed) {
  return (
    tileNoise(u, v, 3, seed) * 0.55 +
    tileNoise(u, v, 6, seed + 13) * 0.30 +
    tileNoise(u, v, 12, seed + 31) * 0.15
  );
}

function finalizeTexture(canvas, isColor = false, maxAniso = 4) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Генерирует бесшовный PBR-набор квадратной плитки/мозаики:
 * albedo (map), normalMap, roughnessMap.
 * Размер ячейки в мире задаётся в materials.js через metersPerTileSet.
 */
export function createGridTileSet({
  size = 512,
  tiles = 8,
  groutPx = 3,
  baseRGB = [234, 238, 239],
  groutRGB = [176, 184, 186],
  colorJitter = 12,
  tintRGB = [0, 8, 10],
  tileRoughness = 0.13,
  groutRoughness = 0.84,
  wetPuddles = false,
  seed = 101,
  maxAniso = 4,
}) {
  const rng = mulberry32(seed);
  const cAlbedo = makeCanvas(size);
  const cRough = makeCanvas(size);
  const cHeight = new Float32Array(size * size);
  const ctxA = cAlbedo.getContext('2d');
  const ctxR = cRough.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  const cell = size / tiles;
  const tileMeta = [];
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      tileMeta.push({
        j: (rng() - 0.5) * 2 * colorJitter,
        tintMix: rng(),
        tiltX: (rng() - 0.5) * 0.14,
        tiltY: (rng() - 0.5) * 0.14,
        roughJ: (rng() - 0.5) * 0.08,
      });
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ty = Math.min(tiles - 1, Math.floor(y / cell));
    const ly = y - ty * cell;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tx = Math.min(tiles - 1, Math.floor(x / cell));
      const lx = x - tx * cell;
      const idx = y * size + x;
      const p = idx * 4;

      const distEdge = Math.min(lx, cell - lx, ly, cell - ly);
      const halfGrout = groutPx * 0.5;
      const bevelW = groutPx * 1.15;

      // 0 = дно шва, 1 = глянцевая поверхность плитки
      let h = 1.0;
      let isGrout = 0.0;
      if (distEdge <= halfGrout) {
        isGrout = 1.0;
        h = 0.18 + 0.08 * (distEdge / Math.max(0.5, halfGrout));
      } else if (distEdge < halfGrout + bevelW) {
        const t = (distEdge - halfGrout) / bevelW;
        h = 0.26 + 0.74 * (t * (2 - t));
      }

      const meta = tileMeta[ty * tiles + tx];
      const cxN = lx / cell - 0.5;
      const cyN = ly / cell - 0.5;
      const macro = fbmTile(u, v, seed + 7);
      const micro = (tileNoise(u, v, 32, seed + 29) - 0.5) * 0.06;

      h += (cxN * meta.tiltX + cyN * meta.tiltY) * (1 - isGrout) + micro * 0.2;
      cHeight[idx] = h;

      // Лёгкая влажность и лужи на полу
      let wet = 0.0;
      if (wetPuddles) {
        const n = fbmTile(u, v, seed + 99);
        wet = THREE.MathUtils.smoothstep(n, 0.44, 0.62);
      }

      // Цвет плитки
      const shade = 0.96 + macro * 0.07;
      let r = baseRGB[0] + meta.j + tintRGB[0] * meta.tintMix;
      let g = baseRGB[1] + meta.j + tintRGB[1] * meta.tintMix;
      let b = baseRGB[2] + meta.j + tintRGB[2] * meta.tintMix;
      // Едва заметное потемнение краёв плитки у фаски
      const edgeAO = 0.88 + 0.12 * h;
      r *= shade * edgeAO;
      g *= shade * edgeAO;
      b *= shade * edgeAO;

      // Смешивание со швом
      const gr = groutRGB[0] * (0.94 + macro * 0.1);
      const gg = groutRGB[1] * (0.94 + macro * 0.1);
      const gb = groutRGB[2] * (0.94 + macro * 0.1);
      const gm = isGrout * 0.92 + (1 - h) * 0.18;
      const k = Math.min(1, gm);
      r = r * (1 - k) + gr * k;
      g = g * (1 - k) + gg * k;
      b = b * (1 - k) + gb * k;

      // Влажное потемнение
      const wetDark = 1.0 - wet * 0.10;
      imgA.data[p] = Math.max(0, Math.min(255, r * wetDark));
      imgA.data[p + 1] = Math.max(0, Math.min(255, g * wetDark));
      imgA.data[p + 2] = Math.max(0, Math.min(255, b * wetDark));
      imgA.data[p + 3] = 255;

      // Шероховатость
      let rough = tileRoughness + meta.roughJ + (macro - 0.5) * 0.08;
      rough = rough * (1 - isGrout) + groutRoughness * isGrout;
      rough = rough * (1 - wet * 0.78) + 0.03 * (wet * 0.78);
      const rv = Math.max(8, Math.min(250, Math.round(rough * 255)));
      imgR.data[p] = rv;
      imgR.data[p + 1] = rv;
      imgR.data[p + 2] = rv;
      imgR.data[p + 3] = 255;
    }
  }

  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  // Нормаль из карты высот (центральные разности, бесшовный wrap)
  const cNorm = makeCanvas(size);
  const ctxN = cNorm.getContext('2d');
  const imgN = ctxN.createImageData(size, size);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (cHeight[y * size + xp] - cHeight[y * size + xm]) * strength;
      const dy = (cHeight[yp * size + x] - cHeight[ym * size + x]) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const p = (y * size + x) * 4;
      imgN.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      imgN.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      imgN.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      imgN.data[p + 3] = 255;
    }
  }
  ctxN.putImageData(imgN, 0, 0);

  return {
    map: finalizeTexture(cAlbedo, true, maxAniso),
    normalMap: finalizeTexture(cNorm, false, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, maxAniso),
  };
}

/** Маска мокрых луж для планарного отражения пола (высокое качество) */
export function createPuddleMaskTexture(size = 256, seed = 777) {
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbmTile(u, v, seed);
      const puddle = THREE.MathUtils.smoothstep(n, 0.42, 0.64);
      const val = Math.round(puddle * 255);
      const p = (y * size + x) * 4;
      img.data[p] = val;
      img.data[p + 1] = val;
      img.data[p + 2] = val;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, false, 2);
}

/** Лёгкая матовая штукатурка / окрашенный бетон для световых колодцев и потолка */
export function createPlasterSet(size = 256, seed = 313) {
  const cA = makeCanvas(size);
  const cR = makeCanvas(size);
  const ctxA = cA.getContext('2d');
  const ctxR = cR.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbmTile(u, v, seed);
      const micro = tileNoise(u, v, 24, seed + 5);
      const lum = Math.round(226 + (n - 0.5) * 18 + (micro - 0.5) * 6);
      const rv = Math.round(145 + (n - 0.5) * 35);
      const p = (y * size + x) * 4;
      imgA.data[p] = Math.min(255, lum);
      imgA.data[p + 1] = Math.min(255, lum + 2);
      imgA.data[p + 2] = Math.min(255, lum + 3);
      imgA.data[p + 3] = 255;
      imgR.data[p] = Math.max(80, Math.min(220, rv));
      imgR.data[p + 1] = imgR.data[p];
      imgR.data[p + 2] = imgR.data[p];
      imgR.data[p + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  return {
    map: finalizeTexture(cA, true, 4),
    roughnessMap: finalizeTexture(cR, false, 4),
  };
}
