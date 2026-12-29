import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldBoxUVs } from '../render/materials.js';
import { HALL } from '../config.js';

const SKYLIGHTS = [
  { x: -4.8, z: -5.7, r: 1.55 },
  { x:  4.8, z: -5.7, r: 1.55 },
  { x: -4.8, z:  5.7, r: 1.55 },
  { x:  4.8, z:  5.7, r: 1.55 },
  { x:  0.0, z:  0.0, r: 2.05 },
];

/**
 * Запекает мягкий аналитический свет:
 * - ambient occlusion в углах стен/пола/потолка
 * - светлые пятна под 5 световыми колодцами
 * - бирюзовый bounce от воды на нижнюю часть стен и потолок
 * - потемнение у линии воды
 */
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
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    const dWallX = hw - Math.abs(x);
    const dWallZ = hl - Math.abs(z);
    const dFloor = Math.abs(y);
    const dCeil = Math.abs(HALL.height - y);

    // Мягкий угловой AO
    let ao = 1.0;
    const cornerXZ = Math.min(dWallX, dWallZ);
    ao *= 0.72 + 0.28 * THREE.MathUtils.smoothstep(cornerXZ, 0.0, 2.2);
    if (y > -0.05) {
      ao *= 0.76 + 0.24 * THREE.MathUtils.smoothstep(Math.min(dWallX, dWallZ) + dFloor * 0.7, 0.0, 1.3);
      ao *= 0.74 + 0.26 * THREE.MathUtils.smoothstep(Math.min(dWallX, dWallZ) + dCeil * 0.7, 0.0, 1.4);
    }

    // Освещение от 5 колодцев
    let sky = 0.0;
    for (const s of SKYLIGHTS) {
      const dx = x - s.x;
      const dz = z - s.z;
      const dy = Math.max(0.2, HALL.height - y + 0.4);
      const distSq = dx * dx + dz * dz + dy * dy * 0.55;
      sky += (s.r * s.r * 0.62) / (distSq + 1.8);
    }
    const upFacing = Math.max(0, ny) * 0.28 + 0.72;
    const base = Math.min(1.18, (0.58 + sky * 0.55) * ao * upFacing);

    let r = base;
    let g = base * 1.01;
    let b = base * 1.02;

    // Бирюзовый рефлекс от бассейнов на потолок и нижние грани стен/колонн
    if (y > -0.1 && ny <= 0.15) {
      const bounce = THREE.MathUtils.smoothstep(HALL.height - y, 0.0, HALL.height) * 0.08 +
                     (1.0 - THREE.MathUtils.smoothstep(y, 0.0, 2.4)) * 0.10;
      r *= 1.0 - bounce * 0.5;
      g += bounce * 0.16;
      b += bounce * 0.20;
    }

    // Влажное потемнение около уровня воды (y = -0.14)
    if (y > HALL.waterY - 0.1 && y < HALL.waterY + 0.30) {
      const waterline = 1.0 - THREE.MathUtils.smoothstep(Math.abs(y - (HALL.waterY + 0.04)), 0.0, 0.22);
      const mul = 1.0 - waterline * 0.22;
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
  // Убираем лишние атрибуты, если есть, чтобы mergeGeometries не ругался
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

/**
 * Создаёт эталонный зал «Белый зал 001».
 * Возвращает { group, colliderGeometries, lights, disposables }.
 */
export function buildReferenceRoom(materials, shadowsEnabled = true) {
  const group = new THREE.Group();
  const colliderGeometries = [];
  const disposables = [];
  const hw = HALL.width * 0.5;
  const hl = HALL.length * 0.5;
  const H = HALL.height;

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

  // Запись твёрдых поверхностей для BVH-коллизий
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

  // 1. Внешние стены зала (плитка 0.8 м на 10×10 мозаики)
  const wallT = 0.4;
  addBox(buckets, 'wall', HALL.width + wallT * 2, H + 1.4, wallT, 0, H * 0.5 - 0.55, -hl - wallT * 0.5, 0.8);
  addBox(buckets, 'wall', HALL.width + wallT * 2, H + 1.4, wallT, 0, H * 0.5 - 0.55,  hl + wallT * 0.5, 0.8);
  addBox(buckets, 'wall', wallT, H + 1.4, HALL.length + wallT * 2, -hw - wallT * 0.5, H * 0.5 - 0.55, 0, 0.8);
  addBox(buckets, 'wall', wallT, H + 1.4, HALL.length + wallT * 2,  hw + wallT * 0.5, H * 0.5 - 0.55, 0, 0.8);

  addColliderBox(HALL.width + 1, H + 2, wallT, 0, H * 0.5, -hl - wallT * 0.5);
  addColliderBox(HALL.width + 1, H + 2, wallT, 0, H * 0.5,  hl + wallT * 0.5);
  addColliderBox(wallT, H + 2, HALL.length + 1, -hw - wallT * 0.5, H * 0.5, 0);
  addColliderBox(wallT, H + 2, HALL.length + 1,  hw + wallT * 0.5, H * 0.5, 0);

  // 2. Секционированный сухой/мокрый пол y = 0.0 (11 точных непересекающихся плит)
  const slabT = 0.24;
  const deckSlabs = [
    [-9.0, 9.0, -12.0, -8.5],
    [-9.0, 9.0,   8.5, 12.0],
    [-9.0, -7.6, -8.5, -2.9],
    [-2.0,  2.0, -8.5, -2.9],
    [ 7.6,  9.0, -8.5, -2.9],
    [-9.0,  9.0, -2.9, -0.9],
    [-1.4,  1.4, -0.9,  0.9], // центральный мостик через канал
    [-9.0,  9.0,  0.9,  2.9],
    [-9.0, -7.6,  2.9,  8.5],
    [-2.0,  2.0,  2.9,  8.5],
    [ 7.6,  9.0,  2.9,  8.5],
  ];
  for (const [x0, x1, z0, z1] of deckSlabs) {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    addBox(buckets, 'floor', w, slabT, d, cx, -slabT * 0.5, cz, 1.0);
    addColliderBox(w, slabT, d, cx, -slabT * 0.5, cz);
  }

  // Бортики-парапеты вокруг канала под мостиком + дно канала (0.20 м воды)
  const canalY = HALL.canalFloorY;
  addBox(buckets, 'pool', HALL.width, 0.2, 1.9, 0, canalY - 0.1, 0, 0.6, true);
  addColliderBox(HALL.width, 0.2, 2.0, 0, canalY - 0.1, 0);
  // Стенки канала под z = +-0.9
  addBox(buckets, 'pool', HALL.width, 0.36, 0.12, 0, -0.18, -0.96, 0.6, true);
  addBox(buckets, 'pool', HALL.width, 0.36, 0.12, 0, -0.18,  0.96, 0.6, true);

  // Опоры мостика и аккуратные низкие поручни по краям моста
  for (const sideZ of [-0.88, 0.88]) {
    addBox(buckets, 'floor', 2.9, 0.08, 0.12, 0, 0.04, sideZ, 1.0);
    addColliderBox(2.9, 0.08, 0.12, 0, 0.04, sideZ);
  }
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-0.82, 0.82]) {
      const post = new THREE.CylinderGeometry(0.025, 0.025, 0.92, 10);
      post.translate(sx, 0.46, sz);
      buckets.chrome.push(makePrep(post, 0.5));
      post.dispose();
    }
  }
  for (const sz of [-0.82, 0.82]) {
    const rail = new THREE.CylinderGeometry(0.026, 0.026, 2.52, 10);
    rail.rotateZ(Math.PI / 2);
    rail.translate(0, 0.92, sz);
    buckets.chrome.push(makePrep(rail, 0.5));
    rail.dispose();
  }

  // 3. Четыре квадратных бирюзовых бассейна с глянцевыми круглыми колоннами, ступенями и лестницами
  for (const p of HALL.pools) {
    const { cx, cz, w, d, floorY } = p;
    const wallH = Math.abs(floorY);

    // Дно бассейна
    addBox(buckets, 'pool', w + 0.24, 0.24, d + 0.24, cx, floorY - 0.12, cz, 0.6, true);
    addColliderBox(w + 0.24, 0.24, d + 0.24, cx, floorY - 0.12, cz);

    // 4 внутренние стенки бассейна (выступают чуть вверх бортиком-порогом?)
    const t = 0.22;
    addBox(buckets, 'pool', w + t * 2, wallH, t, cx, floorY * 0.5, cz - d * 0.5 - t * 0.5, 0.6, true);
    addBox(buckets, 'pool', w + t * 2, wallH, t, cx, floorY * 0.5, cz + d * 0.5 + t * 0.5, 0.6, true);
    addBox(buckets, 'pool', t, wallH, d, cx - w * 0.5 - t * 0.5, floorY * 0.5, cz, 0.6, true);
    addBox(buckets, 'pool', t, wallH, d, cx + w * 0.5 + t * 0.5, floorY * 0.5, cz, 0.6, true);

    addColliderBox(w + t * 2, wallH, t, cx, floorY * 0.5, cz - d * 0.5 - t * 0.5);
    addColliderBox(w + t * 2, wallH, t, cx, floorY * 0.5, cz + d * 0.5 + t * 0.5);
    addColliderBox(t, wallH, d, cx - w * 0.5 - t * 0.5, floorY * 0.5, cz);
    addColliderBox(t, wallH, d, cx + w * 0.5 + t * 0.5, floorY * 0.5, cz);

    // Декоративная светлая кайма по периметру бассейна (flush 0.02 м над полом)
    const rimW = 0.22;
    addBox(buckets, 'floor', w + rimW * 2, 0.03, rimW, cx, 0.015, cz - d * 0.5 - rimW * 0.5, 1.0);
    addBox(buckets, 'floor', w + rimW * 2, 0.03, rimW, cx, 0.015, cz + d * 0.5 + rimW * 0.5, 1.0);
    addBox(buckets, 'floor', rimW, 0.03, d, cx - w * 0.5 - rimW * 0.5, 0.015, cz, 1.0);
    addBox(buckets, 'floor', rimW, 0.03, d, cx + w * 0.5 + rimW * 0.5, 0.015, cz, 1.0);

    // Ступени для удобного спуска/подъёма (3 шага со стороны центральной дорожки)
    const dirToCenter = cx < 0 ? 1 : -1;
    for (let s = 0; s < 3; s++) {
      const stepW = 0.42;
      const stepTop = -0.26 * (s + 1);
      const stepH = stepTop - floorY;
      const stepX = cx + dirToCenter * (w * 0.5 - stepW * 0.5 - s * stepW);
      addBox(buckets, 'pool', stepW, stepH, 1.45, stepX, floorY + stepH * 0.5, cz, 0.6, true);
      addColliderBox(stepW, stepH, 1.45, stepX, floorY + stepH * 0.5, cz);
    }

    // Хромированная лестница на стороне, обращённой к каналу
    const ladderDirZ = cz < 0 ? 1 : -1;
    const lx = cx + dirToCenter * 1.1;
    const lzEdge = cz + ladderDirZ * (d * 0.5 - 0.14);
    for (const dx of [-0.26, 0.26]) {
      const bar = new THREE.CylinderGeometry(0.022, 0.022, 1.68, 10);
      bar.translate(lx + dx, 0.02, lzEdge);
      buckets.chrome.push(makePrep(bar, 0.5));
      bar.dispose();
      // Дуга поручня на бортике
      const arch = new THREE.CylinderGeometry(0.022, 0.022, 0.46, 10);
      arch.rotateX(Math.PI / 2);
      arch.translate(lx + dx, 0.85, lzEdge + ladderDirZ * 0.22);
      buckets.chrome.push(makePrep(arch, 0.5));
      arch.dispose();
      const leg = new THREE.CylinderGeometry(0.022, 0.022, 0.85, 10);
      leg.translate(lx + dx, 0.425, lzEdge + ladderDirZ * 0.44);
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

    // Глянцевая круглая колонна в центре бассейна
    const colR = 0.58;
    const colH = H - floorY + 0.1;
    const colGeo = new THREE.CylinderGeometry(colR, colR, colH, 32, 10);
    colGeo.translate(cx, floorY + colH * 0.5, cz);
    buckets.column.push(makePrep(colGeo, 1.0));
    colGeo.dispose();

    const colCol = new THREE.CylinderGeometry(colR + 0.02, colR + 0.02, colH, 16);
    colCol.translate(cx, floorY + colH * 0.5, cz);
    pushCollider(colCol);
    colCol.dispose();

    // Подводный цоколь колонны
    const baseGeo = new THREE.CylinderGeometry(colR + 0.12, colR + 0.16, 0.16, 28);
    baseGeo.translate(cx, floorY + 0.08, cz);
    buckets.column.push(makePrep(baseGeo, 1.0, true));
    baseGeo.dispose();
  }

  // 4. Потолок с 5 круглыми световыми колодцами (Shape + circular holes)
  const ceilShape = new THREE.Shape();
  ceilShape.moveTo(-hw, -hl);
  ceilShape.lineTo(hw, -hl);
  ceilShape.lineTo(hw, hl);
  ceilShape.lineTo(-hw, hl);
  ceilShape.closePath();

  for (const s of SKYLIGHTS) {
    const hole = new THREE.Path();
    // Shape в плоскости XY -> потом поворот rotateX(PI/2): z_world = y_shape
    hole.absarc(s.x, s.z, s.r, 0, Math.PI * 2, true);
    ceilShape.holes.push(hole);
  }
  const ceilGeo = new THREE.ShapeGeometry(ceilShape, 36);
  // Разворачиваем нормаль вниз: rotateX(PI/2) => y = 0, z = +y_old, normal = (0, -1, 0)
  ceilGeo.rotateX(Math.PI / 2);
  ceilGeo.translate(0, H, 0);
  buckets.ceiling.push(makePrep(ceilGeo, 1.4));
  ceilGeo.dispose();

  // Коллизия потолка (простая плита)
  addColliderBox(HALL.width + 1, 0.4, HALL.length + 1, 0, H + 0.2, 0);

  // Цилиндрические шахты колодцев, светящиеся диффузоры и мягкие лучи
  const lights = [];
  for (const s of SKYLIGHTS) {
    const shaftH = 1.4;
    const shaftGeo = new THREE.CylinderGeometry(s.r, s.r, shaftH, 32, 1, true);
    // Выворачиваем нормали внутрь шахты
    shaftGeo.scale(-1, 1, 1);
    shaftGeo.translate(s.x, H + shaftH * 0.5, s.z);
    buckets.ceiling.push(makePrep(shaftGeo, 1.0));
    shaftGeo.dispose();

    // Аккуратное кольцо-ободок вокруг колодца
    const ring = new THREE.TorusGeometry(s.r + 0.03, 0.055, 10, 36);
    ring.rotateX(Math.PI / 2);
    ring.translate(s.x, H - 0.02, s.z);
    buckets.ceiling.push(makePrep(ring, 1.0));
    ring.dispose();

    // Светящийся потолочный диск
    const discGeo = new THREE.CircleGeometry(s.r + 0.02, 32);
    discGeo.rotateX(Math.PI / 2);
    discGeo.translate(s.x, H + shaftH - 0.02, s.z);
    const discMesh = new THREE.Mesh(discGeo, materials.skylightGlow);
    group.add(discMesh);
    disposables.push(discGeo);

    // Мягкий объёмный луч света вниз
    const beamH = 5.4;
    const beamGeo = new THREE.CylinderGeometry(s.r * 0.92, s.r * 1.48, beamH, 24, 1, true);
    beamGeo.translate(s.x, H - beamH * 0.5 + 0.1, s.z);
    const beam = new THREE.Mesh(beamGeo, materials.lightShaft);
    beam.renderOrder = 3;
    group.add(beam);
    disposables.push(beamGeo);
  }

  // 5. Арочные ниши на северной и южной стенах (архитектурный ориентир + будущие двери)
  const addArchNiche = (cx, cz, faceSign) => {
    const aw = 2.0;
    const ah = 2.7;
    const frameD = 0.24;
    const zBack = cz + faceSign * 0.06;
    // Затемнённая плоскость ниши
    addBox(buckets, 'alcove', aw, ah - aw * 0.5, 0.08, cx, (ah - aw * 0.5) * 0.5, zBack, 1.0);
    const archDisc = new THREE.CircleGeometry(aw * 0.5, 24, 0, Math.PI);
    if (faceSign < 0) archDisc.rotateY(Math.PI);
    archDisc.translate(cx, ah - aw * 0.5, zBack + faceSign * 0.045);
    buckets.alcove.push(makePrep(archDisc, 1.0));
    archDisc.dispose();

    // Обрамление пилястрами
    addBox(buckets, 'wall', 0.24, ah - aw * 0.5, frameD, cx - aw * 0.5 - 0.12, (ah - aw * 0.5) * 0.5, cz + faceSign * frameD * 0.5, 0.8);
    addBox(buckets, 'wall', 0.24, ah - aw * 0.5, frameD, cx + aw * 0.5 + 0.12, (ah - aw * 0.5) * 0.5, cz + faceSign * frameD * 0.5, 0.8);
  };
  addArchNiche(0, -hl, 1);
  addArchNiche(0,  hl, -1);
  // Боковые проёмы-ниши у канала
  for (const sx of [-hw, hw]) {
    const sign = sx < 0 ? 1 : -1;
    addBox(buckets, 'alcove', 0.08, 2.3, 1.7, sx + sign * 0.05, 1.15, 0, 1.0);
    addBox(buckets, 'wall', 0.22, 2.5, 0.22, sx + sign * 0.11, 1.25, -0.96, 0.8);
    addBox(buckets, 'wall', 0.22, 2.5, 0.22, sx + sign * 0.11, 1.25,  0.96, 0.8);
  }

  // 6. Потолочные трубы, вентиляционные решётки и простенький карниз по периметру
  for (const sideZ of [-hl + 0.35, hl - 0.35]) {
    const cornice = new THREE.BoxGeometry(HALL.width, 0.22, 0.35);
    cornice.translate(0, H - 0.11, sideZ);
    buckets.ceiling.push(makePrep(cornice, 1.0));
    cornice.dispose();
  }
  for (const sideX of [-hw + 0.35, hw - 0.35]) {
    const cornice = new THREE.BoxGeometry(0.35, 0.22, HALL.length);
    cornice.translate(sideX, H - 0.11, 0);
    buckets.ceiling.push(makePrep(cornice, 1.0));
    cornice.dispose();
  }

  // Две тонкие металлические трубы под боковыми стенами
  for (const sx of [-hw + 0.26, hw - 0.26]) {
    const pipe = new THREE.CylinderGeometry(0.055, 0.055, HALL.length - 0.8, 10);
    pipe.rotateX(Math.PI / 2);
    pipe.translate(sx, H - 0.62, 0);
    buckets.pipe.push(makePrep(pipe, 1.0));
    pipe.dispose();
  }

  // Решётки вентиляции
  for (const vx of [-5.2, 5.2]) {
    addBox(buckets, 'vent', 1.15, 0.42, 0.08, vx, H - 0.9, -hl + 0.04, 1.0);
    addBox(buckets, 'vent', 1.15, 0.42, 0.08, vx, H - 0.9,  hl - 0.04, 1.0);
  }

  // Сборка объединённых мешей (минимум draw calls!)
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

  // 7. Освещение зала (спокойный, пересвеченный сверху белый свет + холодный bounce)
  const hemi = new THREE.HemisphereLight(0xeef9fb, 0x2c868f, 0.95);
  group.add(hemi);
  lights.push(hemi);

  // Главный мягкий направленный свет из центрального колодца (даёт тени от колонн)
  const sun = new THREE.DirectionalLight(0xf6fcff, 1.35);
  sun.position.set(1.8, 12.0, 2.2);
  sun.castShadow = shadowsEnabled;
  sun.shadow.mapSize.set(1024, 1024);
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

  // Локальные заполняющие источники под 5 колодцами (без теней — быстро на Adreno 725)
  for (const s of SKYLIGHTS) {
    const intensity = s.r > 1.8 ? 16.0 : 10.5;
    const pl = new THREE.PointLight(0xeffcff, intensity, 15.0, 1.8);
    pl.position.set(s.x, H - 0.55, s.z);
    group.add(pl);
    lights.push(pl);
  }

  return { group, colliderGeometries, lights, sunLight: sun, disposables };
}
