import * as THREE from 'three';
import {
  buildWallsWithDoors,
  buildDeckWithPool,
  buildSolidFloor,
  buildSolidCeiling,
  buildSkylightCeiling,
  buildPoolStepsX,
} from './helpers.js';
import {
  addBench,
  addLockers,
  addBlueChairs,
  addLoungeArmchair,
  addLifeguardTower,
  addLounger,
  addTrashBin,
  addStartingBlock,
  addPoolLadder,
  addHandrail,
  addOverheadPipe,
  addVentGrille,
  addWallPlaque,
  addCeilingLamp,
} from '../props.js';

/** M01 — Эталонный Белый зал с 4 квадратными чашами, каналом, мостиком и 4 реальными выходами */
export function buildWhiteHall(ctx) {
  const { w, l, h, waterY = -0.14 } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;
  const poolWallT = 0.12;
  const canalWallT = 0.06;
  const poolFloorY = -1.04;
  const canalFloorY = -0.34;
  const bridgeHalfW = 1.4;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'whiteMosaic');

  // 11 точных непересекающихся плит пола (без z-fighting!)
  const deckSlabs = [
    [-9.0, 9.0, -12.0, -8.5 - poolWallT],
    [-9.0, 9.0,   8.5 + poolWallT, 12.0],
    [-9.0, -7.6 - poolWallT, -8.5 - poolWallT, -2.9 + poolWallT],
    [-2.0 + poolWallT, 2.0 - poolWallT, -8.5 - poolWallT, -2.9 + poolWallT],
    [ 7.6 + poolWallT, 9.0, -8.5 - poolWallT, -2.9 + poolWallT],
    [-9.0, 9.0, -2.9 + poolWallT, -0.9 - canalWallT],
    [-1.4, 1.4, -0.9 - canalWallT,  0.9 + canalWallT], // мостик вдоль Z
    [-9.0, 9.0,  0.9 + canalWallT,  2.9 - poolWallT],
    [-9.0, -7.6 - poolWallT,  2.9 - poolWallT,  8.5 + poolWallT],
    [-2.0 + poolWallT, 2.0 - poolWallT,  2.9 - poolWallT,  8.5 + poolWallT],
    [ 7.6 + poolWallT, 9.0,  2.9 - poolWallT,  8.5 + poolWallT],
  ];
  deckSlabs.forEach(([x0, x1, z0, z1], idx) => {
    const slabT = idx === 6 ? 0.12 : 0.18;
    ctx.addBox('floorWalkway', x1 - x0, slabT, z1 - z0, (x0 + x1) * 0.5, -slabT * 0.5, (z0 + z1) * 0.5, true);
    ctx.registerWetFloor(x0, x1, z0, z1, 0.0);
  });

  // Узкий канал
  ctx.addBox('aquaMosaic', w - 0.02, 0.20, 1.80, 0, canalFloorY - 0.10, 0, true);
  const segW = hw - bridgeHalfW;
  for (const sx of [-1, 1]) {
    const cx = sx * (bridgeHalfW + segW * 0.5);
    for (const sz of [-1, 1]) {
      ctx.addBox('aquaMosaic', segW, 0.34, canalWallT, cx, -0.17, sz * (0.9 + canalWallT * 0.5), true);
    }
  }
  ctx.registerWater(-hw + 0.02, hw - 0.02, -0.9, 0.9, waterY, canalFloorY, 0x88e6e8, 0x16808d);

  // Бортики и перила мостика строго по бокам (входы открыты вдоль Z!)
  for (const sx of [-1.33, 1.33]) {
    ctx.addBox('floorWalkway', 0.14, 0.08, 1.92, sx, 0.04, 0);
    addHandrail(ctx, sx, -0.82, sx, 0.82, 0.0, 0.90, 2);
  }

  // 4 квадратных бирюзовых бассейна с глянцевыми круглыми колоннами
  const pools = [
    { cx: -4.8, cz: -5.7 }, { cx: 4.8, cz: -5.7 },
    { cx: -4.8, cz:  5.7 }, { cx: 4.8, cz:  5.7 },
  ];
  for (const p of pools) {
    const pw = 5.6;
    const pd = 5.6;
    const px0 = p.cx - pw * 0.5;
    const px1 = p.cx + pw * 0.5;
    const pz0 = p.cz - pd * 0.5;
    const pz1 = p.cz + pd * 0.5;

    ctx.addBox('aquaMosaic', pw + poolWallT * 2, 0.22, pd + poolWallT * 2, p.cx, poolFloorY - 0.11, p.cz, true);
    const wTop = -0.018;
    const wH = wTop - poolFloorY;
    const wCY = poolFloorY + wH * 0.5;
    ctx.addBox('aquaMosaic', pw + poolWallT * 2, wH, poolWallT, p.cx, wCY, pz0 - poolWallT * 0.5, true);
    ctx.addBox('aquaMosaic', pw + poolWallT * 2, wH, poolWallT, p.cx, wCY, pz1 + poolWallT * 0.5, true);
    ctx.addBox('aquaMosaic', poolWallT, wH, pd, px0 - poolWallT * 0.5, wCY, p.cz, true);
    ctx.addBox('aquaMosaic', poolWallT, wH, pd, px1 + poolWallT * 0.5, wCY, p.cz, true);

    // Нависающий бортик
    const over = 0.03;
    const copW = poolWallT + over;
    ctx.addBox('floorWalkway', pw + poolWallT * 2, 0.04, copW, p.cx, 0.002, pz0 - (poolWallT - over) * 0.5, true);
    ctx.addBox('floorWalkway', pw + poolWallT * 2, 0.04, copW, p.cx, 0.002, pz1 + (poolWallT - over) * 0.5, true);
    ctx.addBox('floorWalkway', copW, 0.04, pd - over * 2, px0 - (poolWallT - over) * 0.5, 0.002, p.cz, true);
    ctx.addBox('floorWalkway', copW, 0.04, pd - over * 2, px1 + (poolWallT - over) * 0.5, 0.002, p.cz, true);

    ctx.registerWater(px0, px1, pz0, pz1, waterY, poolFloorY, 0x88e6e8, 0x16808d);

    const dirToCenter = p.cx < 0 ? 1 : -1;
    buildPoolStepsX(ctx, 'aquaMosaic', p.cx + dirToCenter * (pw * 0.5 - 0.002), -dirToCenter, p.cz, 1.48, 0.0, poolFloorY, 3, 0.42);

    const ladderDirZ = p.cz < 0 ? 1 : -1;
    addPoolLadder(ctx, p.cx + dirToCenter * 1.1, 0.0, p.cz + ladderDirZ * (pd * 0.5 - 0.14), poolFloorY, -ladderDirZ);

    // Глянцевая колонна
    const colG = new THREE.CylinderGeometry(0.58, 0.58, h - poolFloorY, 28, 6);
    colG.translate(p.cx, poolFloorY + (h - poolFloorY) * 0.5, p.cz);
    ctx.addGeo('columnGlossy', colG);
    colG.dispose();

    const colC = new THREE.CylinderGeometry(0.60, 0.60, h - poolFloorY, 14);
    colC.translate(p.cx, poolFloorY + (h - poolFloorY) * 0.5, p.cz);
    ctx.addColliderGeo(colC);
    colC.dispose();

    const plinth = new THREE.CylinderGeometry(0.70, 0.74, 0.16, 24);
    plinth.translate(p.cx, poolFloorY + 0.08, p.cz);
    ctx.addGeo('columnGlossy', plinth);
    plinth.dispose();
  }

  const skylights = [
    { x: -4.8, z: -5.7, r: 1.55 }, { x: 4.8, z: -5.7, r: 1.55 },
    { x: -4.8, z:  5.7, r: 1.55 }, { x: 4.8, z:  5.7, r: 1.55 },
    { x:  0.0, z:  0.0, r: 2.05 },
  ];
  buildSkylightCeiling(ctx, 'ceilingPlaster', skylights, 'skylightGlow', true);

  addOverheadPipe(ctx, -hw + 0.28, -hl + 0.4, -hw + 0.28, hl - 0.4, h - 0.62);
  addOverheadPipe(ctx,  hw - 0.28, -hl + 0.4,  hw - 0.28, hl - 0.4, h - 0.62);
  for (const vx of [-5.2, 5.2]) {
    addVentGrille(ctx, vx, h - 0.9, -hl + 0.04, 1.15, 0.42, 'S');
    addVentGrille(ctx, vx, h - 0.9,  hl - 0.04, 1.15, 0.42, 'N');
  }

  for (const s of skylights) {
    ctx.addPointLight(s.x, h - 0.55, s.z, 0xeefcff, s.r > 1.8 ? 17 : 11, 15.5, 1.75);
  }
}

/** M05 — Тёплый жёлто-зелёный зал-галерея со знаком пловца, креслом и круглыми окнами */
export function buildSwimmerGallery(ctx) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'whiteMosaic');
  buildDeckWithPool(ctx, {
    px0: -hw + 2.2, px1: hw - 2.2, pz0: -hl + 1.8, pz1: -1.6,
    floorMat: 'creamLarge', poolMat: 'aquaMosaic',
    poolFloorY: -1.0, waterY: -0.10, shallowColor: 0x99ebe0, deepColor: 0x1a8f88,
  });
  buildSolidCeiling(ctx, 'oliveSquare');

  // Кессонные балки и параллельные трубы под потолком
  for (let bx = -hw + 2.8; bx <= hw - 2.8; bx += 2.8) {
    ctx.addBox('oliveSquare', 0.34, 0.34, l - 0.2, bx, h - 0.17, 0);
  }
  for (let pz = -hl + 2.5; pz <= hl - 2.5; pz += 3.5) {
    addOverheadPipe(ctx, -hw + 0.3, pz, hw - 0.3, pz, h - 0.58, 0.05);
  }

  // Поручни вдоль бассейна и на сухой дорожке
  addHandrail(ctx, -hw + 2.2, -1.5, hw - 2.2, -1.5, 0.0, 0.88, 5);
  addHandrail(ctx, -3.2, 1.8, -0.4, 1.8, 0.0, 0.86, 3);
  addHandrail(ctx, 1.4, 1.8, 4.2, 1.8, 0.0, 0.86, 3);
  buildPoolStepsX(ctx, 'aquaMosaic', -hw + 2.2, 1, -hl + 3.4, 1.5, 0.0, -1.0, 3, 0.42);
  addPoolLadder(ctx, 0.0, 0.0, -hl + 1.95, -1.0, -1);

  // Кресло, огромный круглый знак пловца и круглые светящиеся окна-иллюминаторы
  addLoungeArmchair(ctx, -4.4, 0.0, 4.4, Math.PI * 0.22);
  addWallPlaque(ctx, 'signSwimmer', 0.0, 2.55, -hl + 0.05, 2.1, 2.1, 'S', true);

  for (const lz of [-3.8, 0.0, 3.8]) {
    const port = new THREE.CircleGeometry(1.15, 24);
    port.rotateY(Math.PI / 2);
    port.translate(-hw + 0.04, 2.2, lz);
    ctx.addEmissive(port, 'lightLime');
  }

  ctx.addPointLight(-4.0, h - 0.8, 0.0, 0xf2ffc8, 16, 16, 1.6);
  ctx.addPointLight( 3.2, h - 0.8, 2.0, 0xf0f8bd, 12, 15, 1.6);
  ctx.addPointLight( 0.0, h - 0.9, -4.0, 0xcff5d8, 10, 14, 1.6);
}

/** M06 — Общественный крытый бассейн со скамьями, шкафчиками, креслами и часами */
export function buildCommunityPool(ctx) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'taupePool');
  buildDeckWithPool(ctx, {
    px0: -3.8, px1: 3.8, pz0: -4.8, pz1: 4.8,
    floorMat: 'taupePool', poolMat: 'emeraldBrick',
    poolFloorY: -1.35, waterY: -0.14, shallowColor: 0x54aaa6, deepColor: 0x0f4d52,
  });
  buildSolidCeiling(ctx, 'acousticGrid');

  buildPoolStepsX(ctx, 'emeraldBrick', -3.8, 1, 2.5, 1.8, 0.0, -1.35, 4, 0.40);
  addPoolLadder(ctx, 2.2, 0.0, -4.65, -1.35, -1);

  // Предметы городского бассейна
  addBench(ctx, -hw + 0.55, 0.0, -2.5, Math.PI / 2, 2.0);
  addBench(ctx, -hw + 0.55, 0.0,  2.5, Math.PI / 2, 2.0);
  addLockers(ctx, hw - 0.35, 0.0, -5.2, -Math.PI / 2, 4);
  addBlueChairs(ctx, hw - 0.55, 0.0, 3.2, 'W', 3);
  addWallPlaque(ctx, 'clockFace', 0.0, 3.35, hl - 0.04, 1.1, 1.1, 'N', true);
  addWallPlaque(ctx, 'signNoRunning', -2.8, 2.0, hl - 0.04, 0.65, 0.65, 'N', false);

  // Высокие светлые прямоугольные окна слева
  for (const wz of [-4.2, 1.8]) {
    const win = new THREE.PlaneGeometry(2.6, 1.05);
    win.rotateY(Math.PI / 2);
    win.translate(-hw + 0.04, 3.85, wz);
    ctx.addEmissive(win, 'lightWarm');
  }

  ctx.addPointLight(-4.6, 3.7, -3.5, 0xfff0d4, 16, 16, 1.6);
  ctx.addPointLight(-4.6, 3.7,  2.0, 0xfff0d4, 14, 16, 1.6);
  ctx.addPointLight( 2.2, 4.2,  0.0, 0xd8eae6, 11, 15, 1.6);
}

/** M06b — Светлый тренировочный бассейн со стартовыми тумбами, арками и изумрудным дном */
export function buildLapPool(ctx) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'whiteMosaic');
  buildDeckWithPool(ctx, {
    px0: -3.2, px1: 3.2, pz0: -hl + 2.6, pz1: hl - 2.6,
    floorMat: 'floorWalkway', poolMat: 'emeraldBrick',
    poolFloorY: -1.45, waterY: -0.14, shallowColor: 0x6cd4ca, deepColor: 0x116b68,
  });

  buildSkylightCeiling(ctx, 'acousticGrid', [
    { x: -1.8, z: -4.2, r: 1.05 }, { x: 1.8, z: -4.2, r: 1.05 },
    { x: -1.8, z:  4.2, r: 1.05 }, { x: 1.8, z:  4.2, r: 1.05 },
  ], 'lightCool', false);

  // 3 стартовые тумбы, вышка, синие стулья, часы, лестница и угловые ступени
  for (const bx of [-1.8, 0.0, 1.8]) {
    addStartingBlock(ctx, bx, 0.0, hl - 2.05);
  }
  addLifeguardTower(ctx, -hw + 1.05, 0.0, -hl + 1.45);
  addBlueChairs(ctx, hw - 0.65, 0.0, -2.5, 'W', 3);
  addWallPlaque(ctx, 'clockFace', 0.0, 3.2, -hl + 0.04, 1.05, 1.05, 'S', true);
  addWallPlaque(ctx, 'signNoDiving', hw - 0.04, 1.9, 4.0, 0.62, 0.62, 'W', false);
  buildPoolStepsX(ctx, 'emeraldBrick', -3.2, 1, -hl + 4.0, 1.6, 0.0, -1.45, 4, 0.40);
  addPoolLadder(ctx, 2.2, 0.0, -hl + 2.75, -1.45, -1);

  for (const wz of [-5.2, 0.0, 5.2]) {
    const win = new THREE.PlaneGeometry(2.1, 2.8);
    win.rotateY(Math.PI / 2);
    win.translate(-hw + 0.04, 1.8, wz);
    ctx.addEmissive(win, 'lightCool');
  }

  ctx.addPointLight(-1.8, h - 0.7, -4.0, 0xe8fbff, 15, 16, 1.6);
  ctx.addPointLight( 1.8, h - 0.7,  4.0, 0xe8fbff, 15, 16, 1.6);
  ctx.addPointLight(-hw + 1.4, 2.6, 0.0, 0xe6f8ff, 11, 13, 1.7);
}

/** M07 — Ночной тёмно-синий бассейн с вышкой спасателя, шезлонгами и трубчатыми лампами */
export function buildNightBlueHall(ctx) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'cobaltMicro');
  buildDeckWithPool(ctx, {
    px0: -4.2, px1: 4.2, pz0: -6.2, pz1: 6.2,
    floorMat: 'cobaltMicro', poolMat: 'blackMosaic',
    poolFloorY: -1.55, waterY: -0.14, shallowColor: 0x266ea6, deepColor: 0x06203d,
  });
  buildSolidCeiling(ctx, 'blackMosaic');

  addLifeguardTower(ctx, 4.95, 0.0, 2.8);
  for (let i = 0; i < 4; i++) {
    addLounger(ctx, -hw + 1.25, 0.0, -4.5 + i * 2.4, Math.PI / 2);
  }
  addTrashBin(ctx, hw - 0.75, 0.0, -5.5);
  buildPoolStepsX(ctx, 'blackMosaic', -4.2, 1, 4.2, 1.6, 0.0, -1.55, 5, 0.38);
  addPoolLadder(ctx, -2.5, 0.0, -6.05, -1.55, -1);
  addPoolLadder(ctx,  2.5, 0.0,  6.05, -1.55,  1);

  // Трубчатые потолочные светильники
  const tubes = [
    [-4.2, -5.0], [4.2, -5.0],
    [ 0.0,  0.0],
    [-4.2,  5.0], [4.2,  5.0],
  ];
  for (const [tx, tz] of tubes) {
    addCeilingLamp(ctx, tx, h - 0.06, tz, 'tube', 'lightCyan', 0.14, 2.2);
    ctx.addPointLight(tx, h - 0.45, tz, 0x7fd2ff, 12.5, 16, 1.7);
  }
}

/** M07b — Розовый VHS-павильон со скруглёнными лампами и неоновой волной */
export function buildPinkPavilion(ctx) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'whiteMosaic');
  buildDeckWithPool(ctx, {
    px0: -3.4, px1: 3.4, pz0: -4.8, pz1: 4.8,
    floorMat: 'whiteMosaic', poolMat: 'blackMosaic',
    poolFloorY: -1.35, waterY: -0.14, shallowColor: 0x9c46a8, deepColor: 0x240b38,
  });
  buildSolidCeiling(ctx, 'whiteMosaic');

  buildPoolStepsX(ctx, 'blackMosaic', -3.4, 1, 2.0, 1.6, 0.0, -1.35, 4, 0.40);
  addPoolLadder(ctx, 2.0, 0.0, -4.65, -1.35, -1);
  addLounger(ctx, -hw + 1.1, 0.0, -2.2, Math.PI / 2);

  // Минималистичная неоновая волна на дальней стене
  const wavePts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    wavePts.push(new THREE.Vector3((t - 0.5) * 4.2, 2.9 + Math.sin(t * Math.PI * 3) * 0.35, -hl + 0.08));
  }
  const curve = new THREE.CatmullRomCurve3(wavePts);
  const neonGeo = new THREE.TubeGeometry(curve, 32, 0.045, 8, false);
  ctx.addEmissive(neonGeo, 'neonPink');

  // Скруглённые розовые потолочные панели
  const lamps = [
    [-2.8, -3.5], [2.8, -3.5],
    [-2.8,  3.5], [2.8,  3.5],
  ];
  for (const [lx, lz] of lamps) {
    addCeilingLamp(ctx, lx, h - 0.05, lz, 'square', 'lightPink', 1.45, 1.45);
    ctx.addPointLight(lx, h - 0.6, lz, 0xff4fb5, 15, 16, 1.65);
  }
}
