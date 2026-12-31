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

function finalizeTexture(canvas, isColor = false, maxAniso = 4, wrap = THREE.RepeatWrapping) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.anisotropy = maxAniso;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function heightToNormal(cHeight, size, strength, maxAniso) {
  const cNorm = makeCanvas(size);
  const ctxN = cNorm.getContext('2d');
  const imgN = ctxN.createImageData(size, size);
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
      nx *= inv; ny *= inv; nz *= inv;
      const p = (y * size + x) * 4;
      imgN.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      imgN.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      imgN.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      imgN.data[p + 3] = 255;
    }
  }
  ctxN.putImageData(imgN, 0, 0);
  return finalizeTexture(cNorm, false, maxAniso);
}

/**
 * Бесшовная квадратная плитка / мозаика / потолочная сетка.
 */
export function createGridTileSet({
  size = 256,
  tiles = 8,
  groutPx = 2.4,
  baseRGB = [232, 237, 238],
  groutRGB = [170, 179, 182],
  tintRGB = [0, 6, 8],
  colorJitter = 10,
  tileRoughness = 0.14,
  groutRoughness = 0.85,
  wetPuddles = false,
  normalStrength = 2.4,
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
  const metaList = [];
  for (let i = 0; i < tiles * tiles; i++) {
    metaList.push({
      j: (rng() - 0.5) * 2 * colorJitter,
      tintMix: rng(),
      tiltX: (rng() - 0.5) * 0.14,
      tiltY: (rng() - 0.5) * 0.14,
      roughJ: (rng() - 0.5) * 0.08,
    });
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
      const halfG = groutPx * 0.5;
      const bevelW = groutPx * 1.15;

      let h = 1.0;
      let isGrout = 0.0;
      if (distEdge <= halfG) {
        isGrout = 1.0;
        h = 0.18 + 0.08 * (distEdge / Math.max(0.5, halfG));
      } else if (distEdge < halfG + bevelW) {
        const t = (distEdge - halfG) / bevelW;
        h = 0.26 + 0.74 * (t * (2 - t));
      }

      const meta = metaList[ty * tiles + tx];
      const macro = fbmTile(u, v, seed + 7);
      const micro = (tileNoise(u, v, 24, seed + 29) - 0.5) * 0.05;
      h += ((lx / cell - 0.5) * meta.tiltX + (ly / cell - 0.5) * meta.tiltY) * (1 - isGrout) + micro * 0.2;
      cHeight[idx] = h;

      let wet = 0.0;
      if (wetPuddles) {
        wet = THREE.MathUtils.smoothstep(fbmTile(u, v, seed + 99), 0.44, 0.62);
      }

      const shade = 0.96 + macro * 0.07;
      const edgeAO = 0.88 + 0.12 * h;
      let r = (baseRGB[0] + meta.j + tintRGB[0] * meta.tintMix) * shade * edgeAO;
      let g = (baseRGB[1] + meta.j + tintRGB[1] * meta.tintMix) * shade * edgeAO;
      let b = (baseRGB[2] + meta.j + tintRGB[2] * meta.tintMix) * shade * edgeAO;

      const k = Math.min(1, isGrout * 0.92 + (1 - h) * 0.18);
      r = r * (1 - k) + groutRGB[0] * (0.94 + macro * 0.1) * k;
      g = g * (1 - k) + groutRGB[1] * (0.94 + macro * 0.1) * k;
      b = b * (1 - k) + groutRGB[2] * (0.94 + macro * 0.1) * k;

      const wetDark = 1.0 - wet * 0.10;
      imgA.data[p] = Math.max(0, Math.min(255, r * wetDark));
      imgA.data[p + 1] = Math.max(0, Math.min(255, g * wetDark));
      imgA.data[p + 2] = Math.max(0, Math.min(255, b * wetDark));
      imgA.data[p + 3] = 255;

      let rough = tileRoughness + meta.roughJ + (macro - 0.5) * 0.08;
      rough = rough * (1 - isGrout) + groutRoughness * isGrout;
      rough = rough * (1 - wet * 0.78) + 0.03 * (wet * 0.78);
      const rv = Math.max(8, Math.min(250, Math.round(rough * 255)));
      imgR.data[p] = rv; imgR.data[p + 1] = rv; imgR.data[p + 2] = rv; imgR.data[p + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  return {
    map: finalizeTexture(cAlbedo, true, maxAniso),
    normalMap: heightToNormal(cHeight, size, normalStrength, maxAniso),
    roughnessMap: finalizeTexture(cRough, false, maxAniso),
  };
}

/**
 * Плитка «кабанчик» (со сдвигом рядов 50%).
 */
export function createBrickTileSet({
  size = 256,
  cols = 4,
  rows = 8,
  groutPx = 2.4,
  baseRGB = [235, 239, 240],
  groutRGB = [175, 182, 184],
  tintRGB = [0, 5, 7],
  colorJitter = 10,
  tileRoughness = 0.12,
  groutRoughness = 0.85,
  seed = 211,
  maxAniso = 4,
}) {
  const rng = mulberry32(seed);
  const cA = makeCanvas(size);
  const cR = makeCanvas(size);
  const cH = new Float32Array(size * size);
  const ctxA = cA.getContext('2d');
  const ctxR = cR.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  const cellW = size / cols;
  const cellH = size / rows;
  const meta = [];
  for (let i = 0; i < (cols + 1) * rows; i++) {
    meta.push({ j: (rng() - 0.5) * 2 * colorJitter, mix: rng(), rj: (rng() - 0.5) * 0.08 });
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ry = Math.min(rows - 1, Math.floor(y / cellH));
    const ly = y - ry * cellH;
    const xShift = (ry % 2 === 1) ? cellW * 0.5 : 0;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sx = (x + xShift) % size;
      const rx = Math.floor(sx / cellW) % cols;
      const lx = sx - Math.floor(sx / cellW) * cellW;
      const idx = y * size + x;
      const p = idx * 4;

      const d = Math.min(lx, cellW - lx, ly, cellH - ly);
      const halfG = groutPx * 0.5;
      const bevelW = groutPx * 1.1;
      let h = 1.0;
      let isG = 0.0;
      if (d <= halfG) {
        isG = 1.0;
        h = 0.2;
      } else if (d < halfG + bevelW) {
        const t = (d - halfG) / bevelW;
        h = 0.2 + 0.8 * (t * (2 - t));
      }
      cH[idx] = h;

      const m = meta[ry * cols + rx];
      const macro = fbmTile(u, v, seed + 17);
      let r = (baseRGB[0] + m.j + tintRGB[0] * m.mix) * (0.94 + macro * 0.08) * (0.88 + 0.12 * h);
      let g = (baseRGB[1] + m.j + tintRGB[1] * m.mix) * (0.94 + macro * 0.08) * (0.88 + 0.12 * h);
      let b = (baseRGB[2] + m.j + tintRGB[2] * m.mix) * (0.94 + macro * 0.08) * (0.88 + 0.12 * h);
      const k = Math.min(1, isG * 0.92 + (1 - h) * 0.16);
      r = r * (1 - k) + groutRGB[0] * k;
      g = g * (1 - k) + groutRGB[1] * k;
      b = b * (1 - k) + groutRGB[2] * k;

      imgA.data[p] = Math.max(0, Math.min(255, r));
      imgA.data[p + 1] = Math.max(0, Math.min(255, g));
      imgA.data[p + 2] = Math.max(0, Math.min(255, b));
      imgA.data[p + 3] = 255;

      const rough = Math.max(0.04, Math.min(0.95, (tileRoughness + m.rj) * (1 - isG) + groutRoughness * isG));
      const rv = Math.round(rough * 255);
      imgR.data[p] = rv; imgR.data[p + 1] = rv; imgR.data[p + 2] = rv; imgR.data[p + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  return {
    map: finalizeTexture(cA, true, maxAniso),
    normalMap: heightToNormal(cH, size, 2.5, maxAniso),
    roughnessMap: finalizeTexture(cR, false, maxAniso),
  };
}

export function createPuddleMaskTexture(size = 256, seed = 777) {
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbmTile(x / size, y / size, seed);
      const val = Math.round(THREE.MathUtils.smoothstep(n, 0.42, 0.64) * 255);
      const p = (y * size + x) * 4;
      img.data[p] = val; img.data[p + 1] = val; img.data[p + 2] = val; img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(c, false, 2);
}

export function createPlasterSet(size = 256, seed = 313) {
  const cA = makeCanvas(size);
  const cR = makeCanvas(size);
  const ctxA = cA.getContext('2d');
  const ctxR = cR.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbmTile(x / size, y / size, seed);
      const micro = tileNoise(x / size, y / size, 24, seed + 5);
      const lum = Math.round(226 + (n - 0.5) * 18 + (micro - 0.5) * 6);
      const rv = Math.round(145 + (n - 0.5) * 35);
      const p = (y * size + x) * 4;
      imgA.data[p] = Math.min(255, lum);
      imgA.data[p + 1] = Math.min(255, lum + 2);
      imgA.data[p + 2] = Math.min(255, lum + 3);
      imgA.data[p + 3] = 255;
      imgR.data[p] = Math.max(80, Math.min(220, rv));
      imgR.data[p + 1] = imgR.data[p]; imgR.data[p + 2] = imgR.data[p]; imgR.data[p + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  return {
    map: finalizeTexture(cA, true, 4),
    roughnessMap: finalizeTexture(cR, false, 4),
  };
}

/** Перфорированная решётка напольного дренажного трапа */
export function createDrainGrateTexture(size = 256, maxAniso = 4) {
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#aeb6b9';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#151c1e';
  const cols = 8;
  const rows = 4;
  const pad = 6;
  const sw = (size - pad * (cols + 1)) / cols;
  const sh = (size - pad * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillRect(pad + col * (sw + pad), pad + r * (sh + pad), sw, sh);
    }
  }
  return finalizeTexture(c, true, maxAniso);
}

/** Прямоугольная табличка правил бассейна */
export function createSignTexture(title, sub = '') {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f4f2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#c83228';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);

  // Запрещающий круг сверху
  ctx.beginPath();
  ctx.arc(128, 92, 50, 0, Math.PI * 2);
  ctx.strokeStyle = '#c83228';
  ctx.lineWidth = 11;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(92, 128);
  ctx.lineTo(164, 56);
  ctx.stroke();

  ctx.fillStyle = '#1c2426';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 182);
  if (sub) {
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(sub, 128, 216);
  }
  return finalizeTexture(c, true, 4, THREE.ClampToEdgeWrapping);
}

/** Круглый синий знак пловца (как в галерее пловца) */
export function createSwimmerSignTexture() {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#1670b8';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#f4f9fc';
  ctx.fillStyle = '#f4f9fc';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Голова
  ctx.beginPath();
  ctx.arc(170, 96, 17, 0, Math.PI * 2);
  ctx.fill();

  // Тело и рука
  ctx.beginPath();
  ctx.moveTo(74, 134);
  ctx.lineTo(132, 108);
  ctx.lineTo(154, 134);
  ctx.moveTo(112, 118);
  ctx.lineTo(134, 78);
  ctx.lineTo(166, 78);
  ctx.stroke();

  // Волны
  for (const wy of [162, 190]) {
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let x = 52; x <= 204; x += 6) {
      const y = wy + Math.sin((x - 52) * 0.12) * 7;
      if (x === 52) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return finalizeTexture(c, true, 4, THREE.ClampToEdgeWrapping);
}

/** Классические настенные часы бассейна */
export function createClockFaceTexture() {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f3ef';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2d3538';
  ctx.lineWidth = 8;
  ctx.stroke();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const r0 = isHour ? 92 : 104;
    const r1 = 112;
    ctx.strokeStyle = '#1f2628';
    ctx.lineWidth = isHour ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }
  // Застывшее время 5:41
  ctx.strokeStyle = '#1a2022';
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + 38, 128 + 46); ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 - 68, 128 + 42); ctx.stroke();
  ctx.fillStyle = '#b9362f';
  ctx.beginPath(); ctx.arc(128, 128, 7, 0, Math.PI * 2); ctx.fill();
  return finalizeTexture(c, true, 4, THREE.ClampToEdgeWrapping);
}
