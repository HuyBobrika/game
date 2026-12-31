import * as THREE from 'three';

function boxTo(ctx, bucket, w, h, d, x, y, z, scale = 1.0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  ctx.addPropGeo(bucket, g);
  g.dispose();
}

function cylTo(ctx, bucket, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 10) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  ctx.addPropGeo(bucket, g);
  g.dispose();
}

/** Деревянная скамья раздевалки */
export function addBench(ctx, x, y, z, rotY = 0, len = 1.8) {
  const w = rotY % Math.PI === 0 ? len : 0.42;
  const d = rotY % Math.PI === 0 ? 0.42 : len;
  const dx = rotY % Math.PI === 0 ? len * 0.42 : 0;
  const dz = rotY % Math.PI === 0 ? 0 : len * 0.42;
  boxTo(ctx, 'woodBench', w, 0.05, d, x, y + 0.44, z);
  for (const s of [-1, 1]) {
    cylTo(ctx, 'ventDark', 0.025, 0.025, 0.42, x + s * dx, y + 0.21, z + s * dz, 0, 0, 0, 8);
  }
  ctx.addColliderBox(w, 0.50, d, x, y + 0.25, z);
}

/** Ряд синих металлических шкафчиков */
export function addLockers(ctx, x, y, z, rotY = 0, count = 4) {
  const unitW = 0.36;
  const total = unitW * count;
  const depth = 0.44;
  const h = 1.86;
  const isZ = Math.abs(Math.sin(rotY)) > 0.5;
  const w = isZ ? depth : total;
  const d = isZ ? total : depth;
  boxTo(ctx, 'blueLocker', w, h, d, x, y + h * 0.5, z);
  for (let i = 0; i < count; i++) {
    const off = -total * 0.5 + unitW * (i + 0.5);
    const lx = isZ ? x + Math.sign(Math.sin(rotY)) * (depth * 0.5 + 0.01) : x + off;
    const lz = isZ ? z + off : z + Math.sign(Math.cos(rotY)) * (depth * 0.5 + 0.01);
    boxTo(ctx, 'ventDark', isZ ? 0.015 : 0.20, 0.10, isZ ? 0.20 : 0.015, lx, y + 1.56, lz);
    boxTo(ctx, 'chrome', isZ ? 0.02 : 0.025, 0.12, isZ ? 0.025 : 0.02, lx, y + 1.0, lz);
  }
  ctx.addColliderBox(w, h, d, x, y + h * 0.5, z);
}

/** Тройка синих пластиковых стульев зрителя */
export function addBlueChairs(ctx, x, y, z, facing = 'S', count = 3) {
  const step = 0.54;
  const isNS = facing === 'N' || facing === 'S';
  const sign = (facing === 'S' || facing === 'E') ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) * 0.5) * step;
    const cx = isNS ? x + off : x;
    const cz = isNS ? z : z + off;
    boxTo(ctx, 'bluePlastic', 0.44, 0.05, 0.44, cx, y + 0.44, cz);
    const bx = isNS ? cx : cx - sign * 0.20;
    const bz = isNS ? cz - sign * 0.20 : cz;
    boxTo(ctx, 'bluePlastic', isNS ? 0.44 : 0.05, 0.42, isNS ? 0.05 : 0.44, bx, y + 0.66, bz);
    for (const dx of [-0.17, 0.17]) {
      for (const dz of [-0.17, 0.17]) {
        cylTo(ctx, 'ventDark', 0.018, 0.018, 0.44, cx + dx, y + 0.22, cz + dz, 0, 0, 0, 6);
      }
    }
    ctx.addColliderBox(0.46, 0.88, 0.46, cx, y + 0.44, cz);
  }
}

/** Одиночное тёмное кожаное кресло (как в галерее пловца) */
export function addLoungeArmchair(ctx, x, y, z, rotY = 0) {
  boxTo(ctx, 'leatherDark', 0.68, 0.14, 0.68, x, y + 0.36, z);
  const bx = x - Math.sin(rotY) * 0.28;
  const bz = z - Math.cos(rotY) * 0.28;
  boxTo(ctx, 'leatherDark', Math.abs(Math.cos(rotY)) > 0.5 ? 0.68 : 0.14, 0.54, Math.abs(Math.cos(rotY)) > 0.5 ? 0.14 : 0.68, bx, y + 0.66, bz);
  for (const s of [-0.32, 0.32]) {
    const ox = Math.cos(rotY) * s;
    const oz = -Math.sin(rotY) * s;
    boxTo(ctx, 'woodBench', Math.abs(Math.cos(rotY)) > 0.5 ? 0.06 : 0.62, 0.05, Math.abs(Math.cos(rotY)) > 0.5 ? 0.62 : 0.06, x + ox, y + 0.54, z + oz);
    boxTo(ctx, 'woodBench', 0.05, 0.52, 0.05, x + ox + Math.sin(rotY) * 0.26, y + 0.26, z + oz + Math.cos(rotY) * 0.26);
    boxTo(ctx, 'woodBench', 0.05, 0.52, 0.05, x + ox - Math.sin(rotY) * 0.26, y + 0.26, z + oz - Math.cos(rotY) * 0.26);
  }
  ctx.addColliderBox(0.74, 0.94, 0.74, x, y + 0.47, z);
}

/** Вышка спасателя (металлическая рама + синее сиденье) */
export function addLifeguardTower(ctx, x, y, z) {
  const h = 1.65;
  for (const sx of [-0.34, 0.34]) {
    for (const sz of [-0.34, 0.34]) {
      cylTo(ctx, 'chrome', 0.025, 0.028, h, x + sx, y + h * 0.5, z + sz, 0, 0, 0, 8);
    }
  }
  // Поперечины/ступеньки
  for (const ry of [0.45, 0.90, 1.32]) {
    boxTo(ctx, 'chrome', 0.70, 0.03, 0.04, x, y + ry, z + 0.34);
    boxTo(ctx, 'chrome', 0.70, 0.03, 0.04, x, y + ry, z - 0.34);
    boxTo(ctx, 'chrome', 0.04, 0.03, 0.70, x - 0.34, y + ry, z);
    boxTo(ctx, 'chrome', 0.04, 0.03, 0.70, x + 0.34, y + ry, z);
  }
  // Сиденье и спинка
  boxTo(ctx, 'bluePlastic', 0.62, 0.08, 0.58, x, y + h + 0.04, z);
  boxTo(ctx, 'bluePlastic', 0.62, 0.46, 0.08, x, y + h + 0.29, z - 0.26);
  // Подлокотники
  for (const sx of [-0.34, 0.34]) {
    cylTo(ctx, 'chrome', 0.022, 0.022, 0.56, x + sx, y + h + 0.32, z, Math.PI / 2, 0, 0, 8);
  }
  ctx.addColliderBox(0.80, h + 0.55, 0.80, x, y + (h + 0.55) * 0.5, z);
}

/** Белый шезлонг у бассейна */
export function addLounger(ctx, x, y, z, rotY = 0) {
  const isZ = Math.abs(Math.sin(rotY)) > 0.5;
  const w = isZ ? 0.68 : 1.75;
  const d = isZ ? 1.75 : 0.68;
  boxTo(ctx, 'whitePlastic', w, 0.07, d, x, y + 0.32, z);
  const bx = isZ ? x : x - Math.cos(rotY) * 0.62;
  const bz = isZ ? z - Math.sin(rotY) * 0.62 : z;
  boxTo(ctx, 'whitePlastic', isZ ? 0.68 : 0.48, 0.34, isZ ? 0.48 : 0.68, bx, y + 0.52, bz);
  for (const sx of [-0.26, 0.26]) {
    for (const sz of [-0.66, 0.66]) {
      const lx = isZ ? x + sx : x + sz;
      const lz = isZ ? z + sz : z + sx;
      boxTo(ctx, 'whitePlastic', 0.06, 0.30, 0.06, lx, y + 0.15, lz);
    }
  }
  ctx.addColliderBox(w, 0.68, d, x, y + 0.34, z);
}

/** Урна */
export function addTrashBin(ctx, x, y, z) {
  cylTo(ctx, 'ventDark', 0.21, 0.16, 0.68, x, y + 0.34, z, 0, 0, 0, 12);
  ctx.addColliderBox(0.42, 0.68, 0.42, x, y + 0.34, z);
}

/** Стартовая тумба спортивного бассейна */
export function addStartingBlock(ctx, x, y, z) {
  boxTo(ctx, 'whitePlastic', 0.50, 0.42, 0.56, x, y + 0.21, z);
  boxTo(ctx, 'whitePlastic', 0.54, 0.08, 0.62, x, y + 0.44, z);
  ctx.addColliderBox(0.56, 0.50, 0.64, x, y + 0.25, z);
}

/** Хромированная лестница в бассейн с коллизией */
export function addPoolLadder(ctx, x, deckY, z, floorY, dirZ = 1) {
  const height = deckY - floorY + 0.78;
  const centerY = floorY + height * 0.5;
  for (const dx of [-0.26, 0.26]) {
    cylTo(ctx, 'chrome', 0.022, 0.022, height, x + dx, centerY, z, 0, 0, 0, 8);
    cylTo(ctx, 'chrome', 0.022, 0.022, 0.44, x + dx, deckY + 0.78, z - dirZ * 0.22, Math.PI / 2, 0, 0, 8);
    cylTo(ctx, 'chrome', 0.022, 0.022, 0.78, x + dx, deckY + 0.39, z - dirZ * 0.44, 0, 0, 0, 8);
  }
  const steps = Math.max(2, Math.floor((deckY - floorY) / 0.28));
  for (let i = 0; i < steps; i++) {
    const ry = deckY - 0.22 - i * 0.28;
    cylTo(ctx, 'chrome', 0.018, 0.018, 0.52, x, ry, z, 0, 0, Math.PI / 2, 6);
  }
  ctx.addColliderBox(0.60, height, 0.12, x, centerY, z);
  ctx.addColliderBox(0.10, 0.84, 0.48, x - 0.26, deckY + 0.42, z - dirZ * 0.22);
  ctx.addColliderBox(0.10, 0.84, 0.48, x + 0.26, deckY + 0.42, z - dirZ * 0.22);
}

/** Прямые хромированные перила / поручень с коллизией */
export function addHandrail(ctx, x0, z0, x1, z1, y, height = 0.90, posts = 2) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const angle = Math.atan2(dx, dz);
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;

  const railG = new THREE.CylinderGeometry(0.026, 0.026, len, 8);
  railG.rotateX(Math.PI / 2);
  railG.rotateY(angle);
  railG.translate(cx, y + height, cz);
  ctx.addPropGeo('chrome', railG);
  railG.dispose();

  const midG = new THREE.CylinderGeometry(0.018, 0.018, len, 6);
  midG.rotateX(Math.PI / 2);
  midG.rotateY(angle);
  midG.translate(cx, y + height * 0.52, cz);
  ctx.addPropGeo('chrome', midG);
  midG.dispose();

  const n = Math.max(2, posts);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    cylTo(ctx, 'chrome', 0.022, 0.022, height, x0 + dx * t, y + height * 0.5, z0 + dz * t, 0, 0, 0, 8);
  }

  // Коллизия вдоль перил (только для ортогональных/близких к осям участков)
  if (Math.abs(dx) >= Math.abs(dz)) {
    ctx.addColliderBox(len, height + 0.08, 0.14, cx, y + (height + 0.08) * 0.5, cz);
  } else {
    ctx.addColliderBox(0.14, height + 0.08, len, cx, y + (height + 0.08) * 0.5, cz);
  }
}

/** Длинная труба под потолком */
export function addOverheadPipe(ctx, x0, z0, x1, z1, y, r = 0.055) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const g = new THREE.CylinderGeometry(r, r, len, 8);
  g.rotateX(Math.PI / 2);
  g.rotateY(Math.atan2(dx, dz));
  g.translate((x0 + x1) * 0.5, y, (z0 + z1) * 0.5);
  ctx.addPropGeo('pipeMat', g);
  g.dispose();
}

/** Вентиляционная решётка на стене */
export function addVentGrille(ctx, x, y, z, w = 1.0, h = 0.42, facing = 'S') {
  const isNS = facing === 'N' || facing === 'S';
  boxTo(ctx, 'ventDark', isNS ? w : 0.06, h, isNS ? 0.06 : w, x, y, z);
}

/** Настенная табличка, знак пловца или часы */
export function addWallPlaque(ctx, matKey, x, y, z, w, h, facing = 'S', isCircle = false) {
  const g = isCircle ? new THREE.CircleGeometry(w * 0.5, 24) : new THREE.PlaneGeometry(w, h);
  if (facing === 'N') g.rotateY(Math.PI);
  else if (facing === 'E') g.rotateY(Math.PI / 2);
  else if (facing === 'W') g.rotateY(-Math.PI / 2);
  g.translate(x, y, z);
  ctx.addDecal(g, matKey);
}

/** Потолочный светильник: square | tube | round */
export function addCeilingLamp(ctx, x, y, z, type = 'square', matKey = 'lightCool', sizeA = 0.75, sizeB = 0.75) {
  let g;
  if (type === 'round') {
    g = new THREE.CircleGeometry(sizeA * 0.5, 20);
    g.rotateX(Math.PI / 2);
  } else if (type === 'tube') {
    g = new THREE.BoxGeometry(sizeA, 0.06, sizeB);
  } else {
    g = new THREE.PlaneGeometry(sizeA, sizeB);
    g.rotateX(Math.PI / 2);
  }
  g.translate(x, y, z);
  ctx.addEmissive(g, matKey);
}
