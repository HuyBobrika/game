import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldBoxUVs } from '../../render/materials.js';
import { ROOM_WALL_T } from '../../config.js';

// Масштаб плитки в метрах (реальный физический размер повтора текстуры)
export const TILE_SCALE = {
  whiteMosaic:  0.80,
  floorWalkway: 1.00,
  aquaMosaic:   0.60,
  creamLarge:   1.12,
  subwayWhite:  0.80,
  oliveSquare:  1.08,
  taupePool:    1.00,
  cobaltMicro:  0.55,
  emeraldBrick: 0.80,
  blackMosaic:  0.60,
  darkMicro:    0.50,
  acousticGrid: 2.40,
  ceilingPlaster: 1.40,
  columnGlossy: 1.00,
  chrome: 0.50,
  pipeMat: 1.00,
  ventDark: 1.00,
  woodBench: 1.00,
  blueLocker: 1.00,
  bluePlastic: 1.00,
  leatherDark: 1.00,
  whitePlastic: 1.00,
  yellowPartition: 1.00,
  drainGrate: 0.55,
  alcoveDeep: 1.00,
};

const VERTEX_COLOR_MATS = new Set([
  'whiteMosaic', 'floorWalkway', 'aquaMosaic', 'creamLarge', 'subwayWhite',
  'oliveSquare', 'taupePool', 'cobaltMicro', 'emeraldBrick', 'blackMosaic',
  'darkMicro', 'acousticGrid', 'ceilingPlaster', 'columnGlossy',
]);

export class RoomBuildContext {
  constructor(room, materials, shadowsEnabled = true) {
    this.room = room;
    this.materials = materials;
    this.shadowsEnabled = shadowsEnabled;
    this.group = new THREE.Group();
    this.group.name = `room-${room.id}`;

    this.buckets = {};
    this.colliderGeometries = [];
    this.emissiveMeshes = [];
    this.decalMeshes = [];
    this.shaftMeshes = [];
    this.lights = [];
    this.waterAreas = [];      // [{ roomId, x0, x1, z0, z1, waterY, floorY, shallowColor, deepColor }]
    this.wetFloorSlabs = [];   // [{ x0, x1, z0, z1, y }]
    this.disposables = [];

    // Аналитические центры яркого света для запекания в вершины (в локальных координатах комнаты)
    this.bakeLights = [];
  }

  wx(lx) { return this.room.cx + lx; }
  wy(ly) { return this.room.cy + ly; }
  wz(lz) { return this.room.cz + lz; }

  _bakeVertices(geom, tintRGB = [1, 1, 1]) {
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const { cx, cy, cz, w, l, h } = this.room;
    const hw = w * 0.5;
    const hl = l * 0.5;
    const lightCfg = this.room.light || {};
    const baseAmb = lightCfg.bakeAmbient ?? 0.56;
    const bounceTint = lightCfg.bounceRGB ?? [0.0, 0.14, 0.18];
    const waterLocalY = this.room.waterY != null ? this.room.waterY : -99;

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i) - cx;
      const ly = pos.getY(i) - cy;
      const lz = pos.getZ(i) - cz;
      const ny = norm.getY(i);

      const dWX = Math.max(0, hw - Math.abs(lx));
      const dWZ = Math.max(0, hl - Math.abs(lz));
      const dF = Math.max(0, Math.abs(ly));
      const dC = Math.max(0, Math.abs(h - ly));

      let ao = 1.0;
      const cornerXZ = Math.min(dWX, dWZ);
      ao *= 0.72 + 0.28 * THREE.MathUtils.smoothstep(cornerXZ, 0.0, 1.8);
      if (ly > -0.05) {
        ao *= 0.78 + 0.22 * THREE.MathUtils.smoothstep(Math.min(dWX, dWZ) + dF * 0.8, 0.0, 1.2);
        ao *= 0.76 + 0.24 * THREE.MathUtils.smoothstep(Math.min(dWX, dWZ) + dC * 0.8, 0.0, 1.2);
      }

      let glow = 0.0;
      for (const bl of this.bakeLights) {
        const dx = lx - bl.x;
        const dy = ly - bl.y;
        const dz = lz - bl.z;
        const dSq = dx * dx + dy * dy * 0.7 + dz * dz;
        glow += (bl.power) / (dSq + bl.soft);
      }
      const up = Math.max(0, ny) * 0.22 + 0.78;
      const lum = Math.min(1.22, (baseAmb + glow) * ao * up);

      let r = lum * tintRGB[0];
      let g = lum * tintRGB[1];
      let b = lum * tintRGB[2];

      if (waterLocalY > -50 && ly > waterLocalY - 0.1 && ny <= 0.25) {
        const bounce = (1.0 - THREE.MathUtils.smoothstep(Math.abs(ly - waterLocalY), 0.0, 2.8)) * 0.5;
        r += bounceTint[0] * bounce;
        g += bounceTint[1] * bounce;
        b += bounceTint[2] * bounce;
      }

      if (waterLocalY > -50 && ly > waterLocalY - 0.12 && ly < waterLocalY + 0.28) {
        const wl = 1.0 - THREE.MathUtils.smoothstep(Math.abs(ly - (waterLocalY + 0.04)), 0.0, 0.20);
        const m = 1.0 - wl * 0.22;
        r *= m; g *= m; b *= m;
      }

      colors[i * 3] = THREE.MathUtils.clamp(r, 0.14, 1.25);
      colors[i * 3 + 1] = THREE.MathUtils.clamp(g, 0.14, 1.25);
      colors[i * 3 + 2] = THREE.MathUtils.clamp(b, 0.14, 1.25);
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  _pushToBucket(matKey, localGeom, tileScale = null, tintRGB = null) {
    const g = localGeom.index ? localGeom.toNonIndexed() : localGeom.clone();
    g.translate(this.room.cx, this.room.cy, this.room.cz);
    g.computeVertexNormals();

    if (VERTEX_COLOR_MATS.has(matKey)) {
      applyWorldBoxUVs(g, tileScale || TILE_SCALE[matKey] || 1.0);
      this._bakeVertices(g, tintRGB || [1, 1, 1]);
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
      }
    } else {
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      }
    }
    if (!this.buckets[matKey]) this.buckets[matKey] = [];
    this.buckets[matKey].push(g);
  }

  addGeo(matKey, localGeom, tileScale = null, tintRGB = null) {
    this._pushToBucket(matKey, localGeom, tileScale, tintRGB);
  }

  addPropGeo(matKey, localGeom) {
    this._pushToBucket(matKey, localGeom, TILE_SCALE[matKey] || 1.0, null);
  }

  addBox(matKey, w, h, d, lx, ly, lz, collide = false, tileScale = null, tintRGB = null) {
    if (w <= 0.001 || h <= 0.001 || d <= 0.001) return;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(lx, ly, lz);
    this._pushToBucket(matKey, g, tileScale, tintRGB);
    if (collide) {
      this._pushCollider(g);
    }
    g.dispose();
  }

  addColliderBox(w, h, d, lx, ly, lz) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(lx, ly, lz);
    this._pushCollider(g);
    g.dispose();
  }

  addColliderGeo(localGeom) {
    this._pushCollider(localGeom);
  }

  _pushCollider(localGeom) {
    const g = localGeom.index ? localGeom.toNonIndexed() : localGeom.clone();
    g.translate(this.room.cx, this.room.cy, this.room.cz);
    g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    }
    this.colliderGeometries.push(g);
  }

  addEmissive(localGeom, matKey) {
    localGeom.translate(this.room.cx, this.room.cy, this.room.cz);
    const mat = this.materials[matKey] || this.materials.skylightGlow;
    const m = new THREE.Mesh(localGeom, mat);
    this.group.add(m);
    this.disposables.push(localGeom);
    this.emissiveMeshes.push(m);
  }

  addDecal(localGeom, matKey) {
    localGeom.translate(this.room.cx, this.room.cy, this.room.cz);
    const mat = this.materials[matKey];
    const m = new THREE.Mesh(localGeom, mat);
    this.group.add(m);
    this.disposables.push(localGeom);
    this.decalMeshes.push(m);
  }

  addLightShaft(lx, lyTop, lz, rTop, rBot, height) {
    const g = new THREE.CylinderGeometry(rTop, rBot, height, 24, 1, true);
    g.translate(this.wx(lx), this.wy(lyTop - height * 0.5), this.wz(lz));
    const m = new THREE.Mesh(g, this.materials.lightShaft);
    m.renderOrder = 3;
    this.group.add(m);
    this.disposables.push(g);
    this.shaftMeshes.push(m);
  }

  addPointLight(lx, ly, lz, color, intensity, distance = 14, decay = 1.7) {
    const pl = new THREE.PointLight(color, intensity, distance, decay);
    pl.position.set(this.wx(lx), this.wy(ly), this.wz(lz));
    this.group.add(pl);
    this.lights.push(pl);
    this.bakeLights.push({ x: lx, y: ly, z: lz, power: Math.min(8.5, intensity * 0.38), soft: 2.2 });
    return pl;
  }

  registerWater(lx0, lx1, lz0, lz1, waterLocalY, floorLocalY, shallowHex = 0x88e6e8, deepHex = 0x16808d) {
    this.waterAreas.push({
      roomId: this.room.id,
      x0: this.wx(Math.min(lx0, lx1)),
      x1: this.wx(Math.max(lx0, lx1)),
      z0: this.wz(Math.min(lz0, lz1)),
      z1: this.wz(Math.max(lz0, lz1)),
      waterY: this.wy(waterLocalY),
      floorY: this.wy(floorLocalY),
      shallowColor: shallowHex,
      deepColor: deepHex,
    });
  }

  registerWetFloor(lx0, lx1, lz0, lz1, ly = 0.0) {
    this.wetFloorSlabs.push({
      x0: this.wx(Math.min(lx0, lx1)),
      x1: this.wx(Math.max(lx0, lx1)),
      z0: this.wz(Math.min(lz0, lz1)),
      z1: this.wz(Math.max(lz0, lz1)),
      y: this.wy(ly),
    });
  }

  finalize() {
    for (const [matKey, list] of Object.entries(this.buckets)) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mat = this.materials[matKey] || this.materials.whiteMosaic;
      const mesh = new THREE.Mesh(merged, mat);
      const cast = this.shadowsEnabled && (matKey === 'columnGlossy' || matKey === 'chrome');
      mesh.castShadow = cast;
      mesh.receiveShadow = matKey !== 'ventDark';
      this.group.add(mesh);
      this.disposables.push(merged);
    }
    this.buckets = {};
    return {
      group: this.group,
      colliderGeometries: this.colliderGeometries,
      waterAreas: this.waterAreas,
      wetFloorSlabs: this.wetFloorSlabs,
      disposables: this.disposables,
      lights: this.lights,
    };
  }
}

/**
 * Строит все 4 внешние стены комнаты с точными вырезами дверей (0 перекрытий!)
 * и плиточными порогами/перемычками внутри проёмов толщиной ROOM_WALL_T.
 */
export function buildWallsWithDoors(ctx, wallMat, ceilY = null, floorBaseY = 0) {
  const { w, l, h, doors = [] } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;
  const topY = ceilY ?? h;
  const totalH = topY - floorBaseY;
  const T = ROOM_WALL_T;

  const bySide = { N: [], S: [], W: [], E: [] };
  for (const d of doors) {
    if (bySide[d.side]) bySide[d.side].push(d);
  }

  const buildOneWall = (side, span, fixedCoord, isZWall, outSign) => {
    const list = bySide[side].slice().sort((a, b) => (a.offset || 0) - (b.offset || 0));
    let cursor = -span * 0.5;

    const place = (u0, u1, y0, y1, matKey = wallMat, collide = true) => {
      const len = u1 - u0;
      const ht = y1 - y0;
      if (len <= 0.002 || ht <= 0.002) return;
      const uc = (u0 + u1) * 0.5;
      const yc = (y0 + y1) * 0.5;
      const fc = fixedCoord + outSign * T * 0.5;
      if (isZWall) {
        ctx.addBox(matKey, len, ht, T, uc, yc, fc, collide);
      } else {
        ctx.addBox(matKey, T, ht, len, fc, yc, uc, collide);
      }
    };

    for (const d of list) {
      const dw = d.width ?? 2.0;
      const dh = d.height ?? 2.6;
      const off = d.offset ?? 0;
      const dy0 = d.floorOffset ?? 0;
      const dy1 = dy0 + dh;
      const u0 = off - dw * 0.5;
      const u1 = off + dw * 0.5;

      // Простенок до проёма
      place(cursor, u0, floorBaseY, topY);
      // Перемычка над проёмом
      if (dy1 < topY - 0.01) place(u0, u1, dy1, topY);
      // Цоколь под приподнятым проёмом
      if (dy0 > floorBaseY + 0.01) place(u0, u1, floorBaseY, dy0);

      // Плита порога внутри толщины стены (чтобы стык между комнатами был идеально цельным)
      const floorMat = ctx.room.floorTile || 'floorWalkway';
      const thT = 0.22;
      const uc = (u0 + u1) * 0.5;
      const fc = fixedCoord + outSign * T * 0.5;
      if (isZWall) {
        ctx.addBox(floorMat, dw, thT, T + 0.02, uc, dy0 - thT * 0.5, fc, true);
      } else {
        ctx.addBox(floorMat, T + 0.02, thT, dw, fc, dy0 - thT * 0.5, uc, true);
      }

      // Если у двери низкая перемычка / «гильотина», добавим чёткий светлый косяк
      cursor = u1;
    }
    // Последний простенок
    place(cursor, span * 0.5, floorBaseY, topY);
  };

  buildOneWall('N', w + T * 2, -hl, true, -1);
  buildOneWall('S', w + T * 2,  hl, true,  1);
  buildOneWall('W', l, -hw, false, -1);
  buildOneWall('E', l,  hw, false,  1);
}

/**
 * Простой сплошной пол (для сухих комнат или залов с тонкой плёнкой воды).
 */
export function buildSolidFloor(ctx, floorMat, yTop = 0.0, thickness = 0.20, wet = true) {
  const { w, l } = ctx.room;
  ctx.addBox(floorMat, w, thickness, l, 0, yTop - thickness * 0.5, 0, true);
  if (wet) ctx.registerWetFloor(-w * 0.5, w * 0.5, -l * 0.5, l * 0.5, yTop);
}

/**
 * Пол с прямоугольным вырезом под бассейн + 4 внутренние стенки + нависающий бортик (0 z-fighting!).
 */
export function buildDeckWithPool(ctx, {
  px0, px1, pz0, pz1,
  floorMat, poolMat,
  deckY = 0.0, poolFloorY = -1.2, waterY = -0.14,
  wallT = 0.12, slabT = 0.20,
  shallowColor = 0x88e6e8, deepColor = 0x16808d,
  wet = true,
}) {
  const hw = ctx.room.w * 0.5;
  const hl = ctx.room.l * 0.5;
  const ox0 = px0 - wallT;
  const ox1 = px1 + wallT;
  const oz0 = pz0 - wallT;
  const oz1 = pz1 + wallT;

  const slab = (x0, x1, z0, z1) => {
    const sw = x1 - x0;
    const sd = z1 - z0;
    if (sw <= 0.002 || sd <= 0.002) return;
    ctx.addBox(floorMat, sw, slabT, sd, (x0 + x1) * 0.5, deckY - slabT * 0.5, (z0 + z1) * 0.5, true);
    if (wet) ctx.registerWetFloor(x0, x1, z0, z1, deckY);
  };

  slab(-hw, hw, -hl, oz0);
  slab(-hw, hw, oz1, hl);
  slab(-hw, ox0, oz0, oz1);
  slab(ox1, hw, oz0, oz1);

  const pw = px1 - px0;
  const pd = pz1 - pz0;
  const pcx = (px0 + px1) * 0.5;
  const pcz = (pz0 + pz1) * 0.5;

  // Дно бассейна строго под стенками
  ctx.addBox(poolMat, pw + wallT * 2, 0.22, pd + wallT * 2, pcx, poolFloorY - 0.11, pcz, true);

  // Внутренние стенки бассейна заканчиваются под бортиком (y = deckY - 0.018)
  const wTop = deckY - 0.018;
  const wH = wTop - poolFloorY;
  const wCY = poolFloorY + wH * 0.5;
  ctx.addBox(poolMat, pw + wallT * 2, wH, wallT, pcx, wCY, pz0 - wallT * 0.5, true);
  ctx.addBox(poolMat, pw + wallT * 2, wH, wallT, pcx, wCY, pz1 + wallT * 0.5, true);
  ctx.addBox(poolMat, wallT, wH, pd, px0 - wallT * 0.5, wCY, pcz, true);
  ctx.addBox(poolMat, wallT, wH, pd, px1 + wallT * 0.5, wCY, pcz, true);

  // Нависающий бортик (0 z-fighting с полом и стенкой!)
  const copH = 0.04;
  const copY = deckY + 0.002;
  const over = 0.028;
  const copW = wallT + over;
  ctx.addBox(floorMat, pw + wallT * 2, copH, copW, pcx, copY, pz0 - (wallT - over) * 0.5, true);
  ctx.addBox(floorMat, pw + wallT * 2, copH, copW, pcx, copY, pz1 + (wallT - over) * 0.5, true);
  ctx.addBox(floorMat, copW, copH, pd - over * 2, px0 - (wallT - over) * 0.5, copY, pcz, true);
  ctx.addBox(floorMat, copW, copH, pd - over * 2, px1 + (wallT - over) * 0.5, copY, pcz, true);

  ctx.registerWater(px0, px1, pz0, pz1, waterY, poolFloorY, shallowColor, deepColor);
}

/** Сплошной потолок + коллизия */
export function buildSolidCeiling(ctx, ceilMat, yBottom = null, thickness = 0.24) {
  const { w, l, h } = ctx.room;
  const y = yBottom ?? h;
  ctx.addBox(ceilMat, w + ROOM_WALL_T * 2, thickness, l + ROOM_WALL_T * 2, 0, y + thickness * 0.5, 0, true);
}

/** Потолок с круглыми световыми колодцами (Shape + holes) */
export function buildSkylightCeiling(ctx, ceilMat, skylights, glowMatKey = 'skylightGlow', addShafts = true) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hl);
  shape.lineTo(hw, -hl);
  shape.lineTo(hw, hl);
  shape.lineTo(-hw, hl);
  shape.closePath();

  for (const s of skylights) {
    const hole = new THREE.Path();
    hole.absarc(s.x, s.z, s.r, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const g = new THREE.ShapeGeometry(shape, 28);
  g.rotateX(Math.PI / 2);
  g.translate(0, h, 0);
  ctx.addGeo(ceilMat, g);
  g.dispose();

  ctx.addColliderBox(w + ROOM_WALL_T * 2, 0.3, l + ROOM_WALL_T * 2, 0, h + 0.15, 0);

  for (const s of skylights) {
    const sh = 1.25;
    const shaft = new THREE.CylinderGeometry(s.r, s.r, sh, 24, 1, true);
    shaft.scale(-1, 1, 1);
    shaft.translate(s.x, h + sh * 0.5, s.z);
    ctx.addGeo(ceilMat, shaft);
    shaft.dispose();

    const ring = new THREE.TorusGeometry(s.r + 0.03, 0.05, 8, 28);
    ring.rotateX(Math.PI / 2);
    ring.translate(s.x, h - 0.02, s.z);
    ctx.addGeo(ceilMat, ring);
    ring.dispose();

    const disc = new THREE.CircleGeometry(s.r + 0.03, 28);
    disc.rotateX(Math.PI / 2);
    disc.translate(s.x, h + sh - 0.02, s.z);
    ctx.addEmissive(disc, glowMatKey);

    if (addShafts) {
      ctx.addLightShaft(s.x, h + 0.04, s.z, s.r * 0.88, s.r * 1.38, Math.min(5.6, h - 0.3));
    }
  }
}

/** Прямой наклонный пандус вдоль Z (или X) с точными нормалями для плавной ходьбы */
export function buildRampZ(ctx, matKey, xCenter, width, z0, y0, z1, y1, thickness = 0.24) {
  const dz = z1 - z0;
  const dy = y1 - y0;
  const len = Math.hypot(dz, dy);
  const angle = Math.atan2(dy, dz); // угол наклона в плоскости YZ
  const g = new THREE.BoxGeometry(width, thickness, len);
  g.rotateX(-angle);
  const cy = (y0 + y1) * 0.5 - Math.cos(angle) * thickness * 0.5;
  const cz = (z0 + z1) * 0.5 + Math.sin(angle) * thickness * 0.5;
  g.translate(xCenter, cy, cz);
  ctx.addGeo(matKey, g);
  ctx.addColliderGeo(g);
  g.dispose();
}

/** Лестничный марш вдоль оси Z от (z0, y0) к (z1, y1) с реальными ступенями <= 0.26 м */
export function buildStairsZ(ctx, matKey, xCenter, width, z0, y0, z1, y1, stepCount = null) {
  const totalRise = y1 - y0;
  const steps = stepCount || Math.max(3, Math.ceil(Math.abs(totalRise) / 0.22));
  const tread = (z1 - z0) / steps;
  const rise = totalRise / steps;
  const baseBottom = Math.min(y0, y1) - 0.20;

  for (let i = 0; i < steps; i++) {
    const sz0 = z0 + tread * i;
    const sz1 = sz0 + tread;
    const topY = totalRise >= 0 ? y0 + rise * (i + 1) : y0 + rise * i;
    const sh = Math.max(0.18, topY - baseBottom);
    ctx.addBox(matKey, width, sh, Math.abs(tread) + 0.002, xCenter, baseBottom + sh * 0.5, (sz0 + sz1) * 0.5, true);
  }
}

/** Угловые ступени внутри бассейна (вдоль оси X) */
export function buildPoolStepsX(ctx, matKey, xStart, dirX, cz, widthZ, deckY, floorY, steps = 3, tread = 0.42) {
  const rise = (deckY - floorY) / (steps + 1);
  for (let s = 0; s < steps; s++) {
    const topY = deckY - rise * (s + 1);
    const sh = topY - floorY;
    const cx = xStart + dirX * (tread * s + tread * 0.5);
    ctx.addBox(matKey, tread, sh, widthZ, cx, floorY + sh * 0.5, cz, true);
  }
}
