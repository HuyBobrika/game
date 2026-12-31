import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldBoxUVs } from '../render/materials.js';
import { DECK_SLABS, HALL } from '../config.js';

const SKYLIGHTS = [
  { x: -4.8, z: -5.7, r: 1.55 },
  { x:  4.8, z: -5.7, r: 1.55 },
  { x: -4.8, z:  5.7, r: 1.55 },
  { x:  4.8, z:  5.7, r: 1.55 },
  { x:  0.0, z:  0.0, r: 2.05 },
];

function bakeVertexColors(geom, isUnderwater = false) {
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const hw = HALL.width * 0.5;
  const hl = HALL.length * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);

    const dWallX = hw - Math.abs(x);
    const dWallZ = hl - Math.abs(z);
    const dFloor = Math.abs(y);
    const dCeil = Math.abs(HALL.height - y);

    let ao = 1.0;
    const cornerXZ = Math.min(dWallX, dWallZ);
    ao *= 0.72 + 0.28 * THREE.MathUtils.smoothstep(cornerXZ, 0.0, 2.2);
    if (y > -0.05) {
      ao *= 0.76 + 0.24 * THREE.MathUtils.smoothstep(Math.min(dWallX, dWallZ) + dFloor * 0.7, 0.0, 1.3);
      ao *= 0.74 + 0.26 * THREE.MathUtils.smoothstep(Math.min(dWallX, dWallZ) + dCeil * 0.7, 0.0, 1.4);
    }

    let sky = 0.0;
    for (const s of SKYLIGHTS) {
      const dx = x - s.x;
      const dz = z - s.z;
      const dy = Math.max(0.2, HALL.height - y + 0.4);
      const distSq = dx * dx + dz * dz + dy * dy * 0.55;
      sky += (s.r * s.r * 0.65) / (distSq + 1.75);
    }
    const upFacing = Math.max(0, ny) * 0.28 + 0.72;
    const base = Math.min(1.18, (0.60 + sky * 0.56) * ao * upFacing);

    let r = base;
    let g = base * 1.01;
    let b = base * 1.02;

    if (y > -0.1 && ny <= 0.15) {
      const bounce = THREE.MathUtils.smoothstep(HALL.height - y, 0.0, HALL.height) * 0.08 +
                     (1.0 - THREE.MathUtils.smoothstep(y, 0.0, 2.4)) * 0.10;
      r *= 1.0 - bounce * 0.5;
      g += bounce * 0.16;
      b += bounce * 0.20;
    }

    if (y > HALL.waterY - 0.1 && y < HALL.waterY + 0.30) {
      const waterline = 1.0 - THREE.MathUtils.smoothstep(Math.abs(y - (HALL.waterY + 0.04)), 0.0, 0.22);
      const mul = 1.0 - waterline * 0.20;
      r *= mul;
      g *= mul;
      b *= mul;
    }

    if (isUnderwater || y < HALL.waterY) {
      r *= 0.88;
      g *= 0.96;
      b *= 0.98;
    }

    colors[i * 3] = THREE.MathUtils.clamp(r, 0.18, 1.2);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(g, 0.22, 1.22);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(b, 0.24, 1.24);
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function makePrep(geom, tileScale, isUnderwater = false) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  g.computeVertexNormals();
  applyWorldBoxUVs(g, tileScale);
  bakeVertexColors(g, isUnderwater);
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function addBox(buckets, bucket, w, h, d, x, y, z, tileScale, underwater = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  buckets[bucket].push(makePrep(g, tileScale, underwater));
  g.dispose();
}

function mergeBucket(list, material, castShadow = false, receiveShadow = true) {
  if (!list.length) return null;
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

export function buildReferenceRoom(materials, shadowsEnabled = true, shadowMapSize = 1024) {
  const group = new THREE.Group();
  const colliderGeometries = [];
  const disposables = [];
  const hw = HALL.width * 0.5;
  const hl = HALL.length * 0.5;
  const H = HALL.height;
  const poolWallT = HALL.poolWallT;
  const canalWallT = HALL.canalWallT;

  const buckets = {
    wall: [],
    floor: [],
    pool: [],
    column: [],
    ceiling: [],
    chrome: [],
    pipe: [],
    vent: [],
    alcove: [],
  };

  const pushCollider = (geom) => {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    }
    colliderGeometries.push(g);
  };
  const addColliderBox = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    pushCollider(g);
    g.dispose();
  };

  // 1. Внешние стены зала (строго снаружи x=+-9, z=+-12 — без пересечения с плиткой пола)
  const wallT = 0.4;
  addBox(buckets, 'wall', HALL.width + wallT * 2, H + 1.4, wallT, 0, H * 0.5 - 0.55, -hl - wallT * 0.5, 0.8);
  addBox(buckets, 'wall', HALL.width + wallT * 2, H + 1.4, wallT, 0, H * 0.5 - 0.55,  hl + wallT * 0.5, 0.8);
  addBox(buckets, 'wall', wallT, H + 1.4, HALL.length + wallT * 2, -hw - wallT * 0.5, H * 0.5 - 0.55, 0, 0.8);
  addBox(buckets, 'wall', wallT, H + 1.4, HALL.length + wallT * 2,  hw + wallT * 0.5, H * 0.5 - 0.55, 0, 0.8);

  addColliderBox(HALL.width + 1, H + 2, wallT, 0, H * 0.5, -hl - wallT * 0.5);
  addColliderBox(HALL.width + 1, H + 2, wallT, 0, H * 0.5,  hl + wallT * 0.5);
  addColliderBox(wallT, H + 2, HALL.length + 1, -hw - wallT * 0.5, H * 0.5, 0);
  addColliderBox(wallT, H + 2, HALL.length + 1,  hw + wallT * 0.5, H * 0.5, 0);

  // 2. Плиты пола (используют общий непересекающийся DECK_SLABS)
  // Мостик (индекс 6) делаем чуть тоньше (0.12 м), чтобы над водой -0.14 оставался зазор 2 см
  DECK_SLABS.forEach(([x0, x1, z0, z1], idx) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const slabT = idx === 6 ? 0.12 : 0.18;
    addBox(buckets, 'floor', w, slabT, d, cx, -slabT * 0.5, cz, 1.0);
    addColliderBox(w, slabT, d, cx, -slabT * 0.5, cz);
  });

  // 3. Канал: дно строго под стенками, стенки строго в вырезе z=±[0.90..0.96] и не заходят под мостик!
  const canalY = HALL.canalFloorY; // -0.34
  addBox(buckets, 'pool', HALL.width - 0.02, 0.20, HALL.canalHalfWidth * 2, 0, canalY - 0.10, 0, 0.6, true);
  addColliderBox(HALL.width, 0.20, HALL.canalHalfWidth * 2 + 0.12, 0, canalY - 0.10, 0);

  const segW = hw - HALL.bridgeHalfWidth; // 7.6 м (левый [-9..-1.4], правый [1.4..9])
  for (const sideX of [-1, 1]) {
    const cx = sideX * (HALL.bridgeHalfWidth + segW * 0.5);
    for (const sideZ of [-1, 1]) {
      const cz = sideZ * (HALL.canalHalfWidth + canalWallT * 0.5);
      // Высота ровно от -0.34 до 0.000 — примыкает к полу без наложения плоскостей
      addBox(buckets, 'pool', segW, 0.34, canalWallT, cx, -0.17, cz, 0.6, true);
      addColliderBox(segW, 0.34, canalWallT, cx, -0.17, cz);
    }
  }

  // ПРАВИЛЬНО ПОВЁРНУТЫЙ МОСТИК: открытые входы вдоль Z, бортики и перила по бокам X = ±1.33!
  const bridgeLenZ = (HALL.canalHalfWidth + canalWallT) * 2; // 1.92 м
  for (const sideX of [-1.33, 1.33]) {
    // Низкий боковой бортик вдоль Z
    addBox(buckets, 'floor', 0.14, 0.08, bridgeLenZ, sideX, 0.04, 0, 1.0);
    // Стойки перил
    for (const sz of [-0.78, 0.78]) {
      const post = new THREE.CylinderGeometry(0.025, 0.025, 0.90, 10);
      post.translate(sideX, 0.45, sz);
      buckets.chrome.push(makePrep(post, 0.5));
      post.dispose();
    }
    // Верхняя перекладина вдоль Z (rotateX!)
    const rail = new THREE.CylinderGeometry(0.026, 0.026, 1.62, 10);
    rail.rotateX(Math.PI / 2);
    rail.translate(sideX, 0.90, 0);
    buckets.chrome.push(makePrep(rail, 0.5));
    rail.dispose();
    // Промежуточная перекладина
    const midRail = new THREE.CylinderGeometry(0.018, 0.018, 1.56, 8);
    midRail.rotateX(Math.PI / 2);
    midRail.translate(sideX, 0.48, 0);
    buckets.chrome.push(makePrep(midRail, 0.5));
    midRail.dispose();

    // Коллизия перил моста — с боков нельзя упасть сквозь поручни
    addColliderBox(0.16, 0.98, bridgeLenZ, sideX, 0.49, 0);
  }

  // 4. Четыре квадратных бассейна: нулевое перекрытие плоскостей!
  for (const p of HALL.pools) {
    const { cx, cz, w, d, floorY } = p;
    const wallTopY = -0.018;
    const wallH = wallTopY - floorY; // от -1.04 до -0.018
    const wallCY = floorY + wallH * 0.5;

    // Дно строго под стенками
    addBox(buckets, 'pool', w + poolWallT * 2, 0.22, d + poolWallT * 2, cx, floorY - 0.11, cz, 0.6, true);
    addColliderBox(w + poolWallT * 2, 0.22, d + poolWallT * 2, cx, floorY - 0.11, cz);

    // 4 внутренние стенки из бирюзовой мозаики строго в кольце 0.12 м (НЕ пересекают пол!)
    addBox(buckets, 'pool', w + poolWallT * 2, wallH, poolWallT, cx, wallCY, cz - d * 0.5 - poolWallT * 0.5, 0.6, true);
    addBox(buckets, 'pool', w + poolWallT * 2, wallH, poolWallT, cx, wallCY, cz + d * 0.5 + poolWallT * 0.5, 0.6, true);
    addBox(buckets, 'pool', poolWallT, wallH, d, cx - w * 0.5 - poolWallT * 0.5, wallCY, cz, 0.6, true);
    addBox(buckets, 'pool', poolWallT, wallH, d, cx + w * 0.5 + poolWallT * 0.5, wallCY, cz, 0.6, true);

    addColliderBox(w + poolWallT * 2, wallH, poolWallT, cx, wallCY, cz - d * 0.5 - poolWallT * 0.5);
    addColliderBox(w + poolWallT * 2, wallH, poolWallT, cx, wallCY, cz + d * 0.5 + poolWallT * 0.5);
    addColliderBox(poolWallT, wallH, d, cx - w * 0.5 - poolWallT * 0.5, wallCY, cz);
    addColliderBox(poolWallT, wallH, d, cx + w * 0.5 + poolWallT * 0.5, wallCY, cz);

    // Нависающий бортик (coping) строго над стенкой y ∈ [-0.018, +0.022] — 0% z-fighting!
    const copH = 0.04;
    const copY = 0.002;
    const over = 0.03; // лёгкий козырёк внутрь воды
    const copW = poolWallT + over;
    addBox(buckets, 'floor', w + poolWallT * 2, copH, copW, cx, copY, cz - d * 0.5 - (poolWallT - over) * 0.5, 1.0);
    addBox(buckets, 'floor', w + poolWallT * 2, copH, copW, cx, copY, cz + d * 0.5 + (poolWallT - over) * 0.5, 1.0);
    addBox(buckets, 'floor', copW, copH, d - over * 2, cx - w * 0.5 - (poolWallT - over) * 0.5, copY, cz, 1.0);
    addBox(buckets, 'floor', copW, copH, d - over * 2, cx + w * 0.5 + (poolWallT - over) * 0.5, copY, cz, 1.0);

    addColliderBox(w + poolWallT * 2, copH, copW, cx, copY, cz - d * 0.5 - (poolWallT - over) * 0.5);
    addColliderBox(w + poolWallT * 2, copH, copW, cx, copY, cz + d * 0.5 + (poolWallT - over) * 0.5);
    addColliderBox(copW, copH, d - over * 2, cx - w * 0.5 - (poolWallT - over) * 0.5, copY, cz);
    addColliderBox(copW, copH, d - over * 2, cx + w * 0.5 + (poolWallT - over) * 0.5, copY, cz);

    // Ступени (3 шага от -0.26 до -0.78, строго внутри бассейна)
    const dirToCenter = cx < 0 ? 1 : -1;
    for (let s = 0; s < 3; s++) {
      const stepW = 0.42;
      const stepTop = -0.26 * (s + 1);
      const stepH = stepTop - floorY;
      const stepX = cx + dirToCenter * (w * 0.5 - stepW * 0.5 - s * stepW - 0.002);
      addBox(buckets, 'pool', stepW, stepH, 1.48, stepX, floorY + stepH * 0.5, cz, 0.6, true);
      addColliderBox(stepW, stepH, 1.48, stepX, floorY + stepH * 0.5, cz);
    }

    // Хромированная лестница со стороны канала + КОЛЛИЗИЯ рамы поручней!
    const ladderDirZ = cz < 0 ? 1 : -1;
    const lx = cx + dirToCenter * 1.1;
    const lzEdge = cz + ladderDirZ * (d * 0.5 - 0.14);
    for (const dx of [-0.26, 0.26]) {
      const bar = new THREE.CylinderGeometry(0.022, 0.022, 1.66, 10);
      bar.translate(lx + dx, 0.01, lzEdge);
      buckets.chrome.push(makePrep(bar, 0.5));
      bar.dispose();
      const arch = new THREE.CylinderGeometry(0.022, 0.022, 0.46, 10);
      arch.rotateX(Math.PI / 2);
      arch.translate(lx + dx, 0.85, lzEdge + ladderDirZ * 0.22);
      buckets.chrome.push(makePrep(arch, 0.5));
      arch.dispose();
      const leg = new THREE.CylinderGeometry(0.022, 0.022, 0.84, 10);
      leg.translate(lx + dx, 0.43, lzEdge + ladderDirZ * 0.44);
      buckets.chrome.push(makePrep(leg, 0.5));
      leg.dispose();
    }
    for (let r = 0; r < 3; r++) {
      const rung = new THREE.CylinderGeometry(0.018, 0.018, 0.52, 8);
      rung.rotateZ(Math.PI / 2);
      rung.translate(lx, -0.20 - r * 0.26, lzEdge);
      buckets.chrome.push(makePrep(rung, 0.5));
      rung.dispose();
    }
    // Коллизия двух стоек лестницы (поручни ощущаются твёрдыми)
    addColliderBox(0.60, 1.88, 0.12, lx, -0.09, lzEdge);
    addColliderBox(0.09, 0.88, 0.48, lx - 0.26, 0.44, lzEdge + ladderDirZ * 0.22);
    addColliderBox(0.09, 0.88, 0.48, lx + 0.26, 0.44, lzEdge + ladderDirZ * 0.22);

    // Глянцевая круглая колонна
    const colR = 0.58;
    const colH = H - floorY;
    const colGeo = new THREE.CylinderGeometry(colR, colR, colH, 32, 10);
    colGeo.translate(cx, floorY + colH * 0.5, cz);
    buckets.column.push(makePrep(colGeo, 1.0));
    colGeo.dispose();

    const colCol = new THREE.CylinderGeometry(colR + 0.02, colR + 0.02, colH, 16);
    colCol.translate(cx, floorY + colH * 0.5, cz);
    pushCollider(colCol);
    colCol.dispose();

    const baseGeo = new THREE.CylinderGeometry(colR + 0.12, colR + 0.16, 0.16, 28);
    baseGeo.translate(cx, floorY + 0.08, cz);
    buckets.column.push(makePrep(baseGeo, 1.0, true));
    baseGeo.dispose();
  }

  // 5. Потолок с 5 круглыми световыми колодцами
  const ceilShape = new THREE.Shape();
  ceilShape.moveTo(-hw, -hl);
  ceilShape.lineTo(hw, -hl);
  ceilShape.lineTo(hw, hl);
  ceilShape.lineTo(-hw, hl);
  ceilShape.closePath();

  for (const s of SKYLIGHTS) {
    const hole = new THREE.Path();
    hole.absarc(s.x, s.z, s.r, 0, Math.PI * 2, true);
    ceilShape.holes.push(hole);
  }
  const ceilGeo = new THREE.ShapeGeometry(ceilShape, 36);
  ceilGeo.rotateX(Math.PI / 2);
  ceilGeo.translate(0, H, 0);
  buckets.ceiling.push(makePrep(ceilGeo, 1.4));
  ceilGeo.dispose();

  addColliderBox(HALL.width + 1, 0.4, HALL.length + 1, 0, H + 0.2, 0);

  const lights = [];
  for (const s of SKYLIGHTS) {
    const shaftH = 1.4;
    const shaftGeo = new THREE.CylinderGeometry(s.r, s.r, shaftH, 32, 1, true);
    shaftGeo.scale(-1, 1, 1);
    shaftGeo.translate(s.x, H + shaftH * 0.5, s.z);
    buckets.ceiling.push(makePrep(shaftGeo, 1.0));
    shaftGeo.dispose();

    const ring = new THREE.TorusGeometry(s.r + 0.03, 0.055, 10, 36);
    ring.rotateX(Math.PI / 2);
    ring.translate(s.x, H - 0.02, s.z);
    buckets.ceiling.push(makePrep(ring, 1.0));
    ring.dispose();

    const discGeo = new THREE.CircleGeometry(s.r + 0.02, 32);
    discGeo.rotateX(Math.PI / 2);
    discGeo.translate(s.x, H + shaftH - 0.02, s.z);
    const discMesh = new THREE.Mesh(discGeo, materials.skylightGlow);
    group.add(discMesh);
    disposables.push(discGeo);

    // Мягкий объёмный луч без жёстких граней конуса
    const beamH = 5.8;
    const beamGeo = new THREE.CylinderGeometry(s.r * 0.90, s.r * 1.42, beamH, 32, 1, true);
    beamGeo.translate(s.x, H - beamH * 0.5 + 0.05, s.z);
    const beam = new THREE.Mesh(beamGeo, materials.lightShaft);
    beam.renderOrder = 3;
    group.add(beam);
    disposables.push(beamGeo);
  }

  // 6. Цельная форма арочных ниш (без наложения полукруга на прямоугольник!)
  const addArchNiche = (cx, cz, faceSign) => {
    const aw = 2.0;
    const r = aw * 0.5;
    const rectH = 1.75;
    const shape = new THREE.Shape();
    shape.moveTo(-r, 0);
    shape.lineTo(r, 0);
    shape.lineTo(r, rectH);
    shape.absarc(0, rectH, r, 0, Math.PI, false);
    shape.closePath();

    const nicheGeo = new THREE.ShapeGeometry(shape, 24);
    if (faceSign < 0) nicheGeo.rotateY(Math.PI);
    nicheGeo.translate(cx, 0.01, cz + faceSign * 0.02);
    buckets.alcove.push(makePrep(nicheGeo, 1.0));
    nicheGeo.dispose();

    const frameD = 0.22;
    addBox(buckets, 'wall', 0.24, rectH, frameD, cx - r - 0.12, rectH * 0.5, cz + faceSign * frameD * 0.5, 0.8);
    addBox(buckets, 'wall', 0.24, rectH, frameD, cx + r + 0.12, rectH * 0.5, cz + faceSign * frameD * 0.5, 0.8);
  };
  addArchNiche(0, -hl, 1);
  addArchNiche(0,  hl, -1);

  for (const sx of [-hw, hw]) {
    const sign = sx < 0 ? 1 : -1;
    addBox(buckets, 'alcove', 0.04, 2.3, 1.7, sx + sign * 0.02, 1.15, 0, 1.0);
    addBox(buckets, 'wall', 0.22, 2.5, 0.22, sx + sign * 0.11, 1.25, -0.96, 0.8);
    addBox(buckets, 'wall', 0.22, 2.5, 0.22, sx + sign * 0.11, 1.25,  0.96, 0.8);
  }

  // 7. Карнизы, трубы и вентиляция
  for (const sideZ of [-hl + 0.175, hl - 0.175]) {
    addBox(buckets, 'ceiling', HALL.width, 0.22, 0.35, 0, H - 0.11, sideZ, 1.0);
  }
  for (const sideX of [-hw + 0.175, hw - 0.175]) {
    addBox(buckets, 'ceiling', 0.35, 0.22, HALL.length - 0.70, sideX, H - 0.11, 0, 1.0);
  }
  for (const sx of [-hw + 0.26, hw - 0.26]) {
    const pipe = new THREE.CylinderGeometry(0.055, 0.055, HALL.length - 0.8, 10);
    pipe.rotateX(Math.PI / 2);
    pipe.translate(sx, H - 0.62, 0);
    buckets.pipe.push(makePrep(pipe, 1.0));
    pipe.dispose();
  }
  for (const vx of [-5.2, 5.2]) {
    addBox(buckets, 'vent', 1.15, 0.42, 0.08, vx, H - 0.9, -hl + 0.04, 1.0);
    addBox(buckets, 'vent', 1.15, 0.42, 0.08, vx, H - 0.9,  hl - 0.04, 1.0);
  }

  const addMerged = (bucket, mat, cast = false, recv = true) => {
    const m = mergeBucket(buckets[bucket], mat, cast && shadowsEnabled, recv);
    if (m) {
      group.add(m);
      disposables.push(m.geometry);
    }
  };
  addMerged('wall', materials.wallMosaic, false, true);
  addMerged('floor', materials.floorWalkway, false, true);
  addMerged('pool', materials.poolTile, false, true);
  addMerged('column', materials.columnGlossy, true, true);
  addMerged('ceiling', materials.ceilingPlaster, false, true);
  addMerged('chrome', materials.chrome, true, true);
  addMerged('pipe', materials.pipeMat, false, true);
  addMerged('vent', materials.ventDark, false, false);
  addMerged('alcove', materials.alcoveDeep, false, true);

  // 8. Освещение
  const hemi = new THREE.HemisphereLight(0xeef9fb, 0x2c868f, 0.95);
  group.add(hemi);
  lights.push(hemi);

  const sun = new THREE.DirectionalLight(0xf6fcff, 1.4);
  sun.position.set(1.8, 12.0, 2.2);
  sun.castShadow = shadowsEnabled;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 26;
  const sc = 12.5;
  sun.shadow.camera.left = -sc;
  sun.shadow.camera.right = sc;
  sun.shadow.camera.top = sc;
  sun.shadow.camera.bottom = -sc;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  group.add(sun);
  lights.push(sun);

  for (const s of SKYLIGHTS) {
    const intensity = s.r > 1.8 ? 16.0 : 10.5;
    const pl = new THREE.PointLight(0xeffcff, intensity, 15.0, 1.8);
    pl.position.set(s.x, H - 0.55, s.z);
    group.add(pl);
    lights.push(pl);
  }

  return { group, colliderGeometries, lights, sunLight: sun, disposables };
}
