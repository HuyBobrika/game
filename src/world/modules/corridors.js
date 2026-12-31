import * as THREE from 'three';
import {
  buildWallsWithDoors,
  buildSolidFloor,
  buildDeckWithPool,
  buildSolidCeiling,
  buildRampZ,
  buildStairsZ,
  buildPoolStepsX,
} from './helpers.js';
import {
  addBench,
  addLockers,
  addPoolLadder,
  addHandrail,
  addOverheadPipe,
  addVentGrille,
  addWallPlaque,
  addCeilingLamp,
} from '../props.js';

/** M19 / M18 — Универсальный коридор (тихий тёмный R023 или кремовый с бирюзовой полосой R045) */
export function buildCorridor(ctx) {
  const { w, l, h, waterY, variant } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'taupePool');
  buildSolidCeiling(ctx, ctx.room.ceilTile || 'acousticGrid');

  if (variant === 'turquoiseStripe') {
    // Вытянутый бассейн по центру с бирюзовым цоколем и линейной лампой
    buildDeckWithPool(ctx, {
      px0: -1.9, px1: 1.9, pz0: -hl + 2.4, pz1: hl - 2.4,
      floorMat: 'creamLarge', poolMat: 'aquaMosaic',
      poolFloorY: -1.0, waterY: waterY ?? -0.14, shallowColor: 0x76dcd2, deepColor: 0x105d5c,
    });
    // Бирюзовая полоса вдоль боковых стен (слегка выдвинута внутрь — 0 z-fighting!)
    ctx.addBox('aquaMosaic', 0.04, 0.42, l - 0.1, -hw + 0.02, 0.36, 0);
    ctx.addBox('aquaMosaic', 0.04, 0.42, l - 0.1,  hw - 0.02, 0.36, 0);
    buildPoolStepsX(ctx, 'aquaMosaic', -1.9, 1, 0, 1.8, 0.0, -1.0, 3, 0.42);
    addPoolLadder(ctx, 1.0, 0.0, -hl + 2.55, -1.0, -1);

    addCeilingLamp(ctx, 0, h - 0.04, 0, 'tube', 'lightWarm', 0.55, l * 0.62);
    ctx.addPointLight(0, h - 0.55, -4.5, 0xfdf5da, 13, 15, 1.6);
    ctx.addPointLight(0, h - 0.55,  4.5, 0xfdf5da, 13, 15, 1.6);
  } else {
    // Тихий узкий коридор R023
    buildSolidFloor(ctx, ctx.room.floorTile || 'taupePool', 0.0, 0.20, true);
    addWallPlaque(ctx, 'signQuiet', hw - 0.03, 1.58, -1.4, 0.62, 0.62, 'W', false);
    addWallPlaque(ctx, 'signNoRunning', -hw + 0.03, 1.58, 2.2, 0.58, 0.58, 'E', false);
    addCeilingLamp(ctx, 0, h - 0.04, -3.5, 'round', 'lightCool', 0.52, 0.52);
    addCeilingLamp(ctx, 0, h - 0.04,  3.5, 'round', 'lightCool', 0.52, 0.52);
    ctx.addPointLight(0, h - 0.4, -3.5, 0xc0e4dc, 6.5, 12, 1.8);
    ctx.addPointLight(0, h - 0.4,  3.5, 0xc0e4dc, 5.5, 12, 1.8);
  }
}

/** M21 — Низкий тамбур с полуопущенной стеной-завесой (можно пройти только в приседе!) */
export function buildCrouchCurtain(ctx) {
  const { w, l, h, waterY = -0.04 } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'creamLarge');
  buildSolidFloor(ctx, ctx.room.floorTile || 'aquaMosaic', -0.08, 0.20, false);
  ctx.registerWater(-hw + 0.04, hw - 0.04, -hl + 0.04, hl - 0.04, waterY, -0.08, 0x8ae6ea, 0x208892);
  buildSolidCeiling(ctx, 'acousticGrid');

  // Полуопущенная «гильотинная» стена: оставляет просвет ровно 1.18 м над водой/полом → строго в приседе!
  const clearanceY = 1.18;
  const baffleH = h - clearanceY;
  ctx.addBox('creamLarge', w, baffleH, 0.36, 0, clearanceY + baffleH * 0.5, 0, true);

  addCeilingLamp(ctx, 0, h - 0.04,  2.2, 'square', 'lightCool', 1.1, 0.75);
  addCeilingLamp(ctx, 0, h - 0.04, -2.2, 'square', 'lightCool', 1.1, 0.75);
  ctx.addPointLight(0, h - 0.45,  2.0, 0xe8f9ff, 9.5, 11, 1.7);
  ctx.addPointLight(0, h - 0.45, -2.0, 0xe8f9ff, 9.5, 11, 1.7);
}

/** M19b — Узкий затопленный коридор с вертикальными стальными прутьями справа */
export function buildBarCorridor(ctx) {
  const { w, l, h, waterY = -0.10 } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'creamLarge');
  buildSolidFloor(ctx, 'aquaMosaic', -0.62, 0.20, false);
  buildSolidCeiling(ctx, 'ceilingPlaster');
  ctx.registerWater(-hw + 0.02, hw - 0.02, -hl + 0.02, hl - 0.02, waterY, -0.62, 0x7be0e5, 0x167887);

  // Вертикальные хромированные прутья-колонны справа
  for (let z = -hl + 1.8; z <= hl - 1.8; z += 1.15) {
    const bar = new THREE.CylinderGeometry(0.05, 0.05, h + 0.6, 10);
    bar.translate(hw - 0.48, (h - 0.6) * 0.5, z);
    ctx.addGeo('chrome', bar);
    bar.dispose();
    ctx.addColliderBox(0.14, h, 0.14, hw - 0.48, h * 0.5 - 0.3, z);
  }

  // Яркая горизонтальная щель света под потолком
  const slit = new THREE.PlaneGeometry(w - 0.3, 0.36);
  slit.translate(0, h - 0.35, -hl + 0.04);
  ctx.addEmissive(slit, 'lightCool');
  ctx.addPointLight(0, h - 0.55, -3.5, 0xd8f8ff, 11, 14, 1.6);
  ctx.addPointLight(0, h - 0.55,  3.5, 0xcff2fa, 9, 13, 1.6);
}

/** M19c — Затопленная комната с угловыми колоннами и потолочными трубами */
export function buildWindowRoom(ctx) {
  const { w, l, h, waterY = -0.10 } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'whiteMosaic');
  buildSolidFloor(ctx, 'aquaMosaic', -0.78, 0.20, false);
  buildSolidCeiling(ctx, 'ceilingPlaster');
  ctx.registerWater(-hw + 0.02, hw - 0.02, -hl + 0.02, hl - 0.02, waterY, -0.78, 0x86e8dc, 0x1a877d);

  // Квадратные колонны у входа
  ctx.addBox('whiteMosaic', 0.9, h + 0.8, 0.9, -hw + 1.1, h * 0.5 - 0.4, -hl + 1.1, true);
  ctx.addBox('whiteMosaic', 0.9, h + 0.8, 0.9, -hw + 1.1, h * 0.5 - 0.4,  hl - 1.1, true);

  for (let i = 0; i < 3; i++) {
    addOverheadPipe(ctx, -hw + 0.1, -1.2 + i * 1.2, hw - 0.1, -1.2 + i * 1.2, h - 0.48, 0.055);
  }
  ctx.addPointLight(0, h - 0.6, 0, 0xf6f6e6, 13, 14, 1.6);
  ctx.addPointLight(2.4, h - 0.7, -2.4, 0xd8f8eb, 8, 12, 1.7);
}

/** M24 — Зал с затопленным пандусом: плавный подъём из F0 (y=0) на F1 (y=+2.0)! */
export function buildRampHall(ctx) {
  const { w, l, h, waterY = -0.10 } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || 'creamLarge');
  buildSolidCeiling(ctx, 'ceilingPlaster');

  // Нижняя площадка у южной двери (y = 0.0)
  ctx.addBox('creamLarge', w, 0.24, 3.0, 0, -0.12, hl - 1.5, true);
  // Затопленное дно по бокам от пандуса
  ctx.addBox('aquaMosaic', w, 0.20, l - 5.8, 0, -0.58, 0, true);
  ctx.registerWater(-hw + 0.02, hw - 0.02, -hl + 3.0, hl - 3.0, waterY, -0.48, 0x92e6df, 0x167c7a);

  // Верхняя площадка у северной двери (y = +2.0 — стыкуется с F1!)
  ctx.addBox('creamLarge', w, 2.24, 3.0, 0, 0.88, -hl + 1.5, true);

  // Плавный широкий пандус от (z = +hl-3.0, y = 0.0) до (z = -hl+3.0, y = +2.0)
  buildRampZ(ctx, 'creamLarge', 0, 3.4, hl - 3.0, 0.0, -hl + 3.0, 2.0, 0.28);

  // Ритмичные настенные пилястры
  for (let z = -hl + 4.0; z <= hl - 4.0; z += 3.2) {
    ctx.addBox('creamLarge', 0.34, h, 0.34, -hw + 0.17, h * 0.5, z, true);
    ctx.addBox('creamLarge', 0.34, h, 0.34,  hw - 0.17, h * 0.5, z, true);
  }

  ctx.addPointLight(0, 3.8, hl - 3.5, 0xfff0c8, 12, 14, 1.6);
  ctx.addPointLight(0, 4.8, -hl + 3.5, 0xcff8ff, 14, 15, 1.6);
}

/** M23b — Тёмный спуск по лестнице (F0 y=0 → F-1 y=-2.4) со знаком NO DIVING */
export function buildStairDescent(ctx) {
  const { w, l, h } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  // Стены опускаются до y = -2.4, чтобы закрывать лестничную шахту!
  buildWallsWithDoors(ctx, ctx.room.wallTile || 'creamLarge', h, -2.4);
  buildSolidCeiling(ctx, 'acousticGrid', h);

  // Верхняя площадка (y = 0.0, со стороны восточной двери!)
  ctx.addBox('creamLarge', 3.4, 0.22, l, hw - 1.7, -0.11, 0, true);
  // Лестничный спуск вдоль -Z от y=0.0 к y=-2.4
  buildStairsZ(ctx, 'creamLarge', -0.4, 3.2, hl - 3.2, 0.0, -hl + 3.0, -2.4, 12);
  // Заглушка-подход от восточной площадки к началу лестницы
  ctx.addBox('creamLarge', w - 3.4, 0.22, 3.2, -1.7, -0.11, hl - 1.6, true);
  // Нижняя площадка (y = -2.4, стыкуется с ночным синим залом!)
  ctx.addBox('darkMicro', w, 0.24, 3.0, 0, -2.52, -hl + 1.5, true);

  addWallPlaque(ctx, 'signNoDiving', -hw + 0.04, 1.55, hl - 1.2, 0.72, 0.72, 'E', false);
  addCeilingLamp(ctx, 1.0, h - 0.04, hl - 2.0, 'square', 'lightWarm', 0.9, 0.9);
  ctx.addPointLight(1.0, h - 0.6, hl - 2.0, 0xffebb8, 8.5, 11, 1.8);
  ctx.addPointLight(-0.4, 0.4, -hl + 2.0, 0x3b7fb8, 5.5, 10, 1.9);
}

/** M25 — Коридор душевых с трапами / Камерная раздевалка */
export function buildServiceShower(ctx) {
  const { w, l, h, variant } = ctx.room;
  const hw = w * 0.5;
  const hl = l * 0.5;

  buildWallsWithDoors(ctx, ctx.room.wallTile || (variant === 'locker' ? 'oliveSquare' : 'subwayWhite'));
  buildSolidFloor(ctx, variant === 'locker' ? 'taupePool' : 'floorWalkway', 0.0, 0.20, true);
  buildSolidCeiling(ctx, 'acousticGrid');

  if (variant === 'locker') {
    addBench(ctx, 0.0, 0.0, 0.0, 0, 2.4);
    addLockers(ctx, -hw + 0.36, 0.0, -0.6, Math.PI / 2, 5);
    addLockers(ctx,  hw - 0.36, 0.0, -0.6, -Math.PI / 2, 5);
    addVentGrille(ctx, 0, h - 0.55, -hl + 0.04, 1.0, 0.4, 'S');
    addCeilingLamp(ctx, 0, h - 0.04, 0, 'square', 'lightWarm', 1.1, 0.65);
    ctx.addPointLight(0, h - 0.4, 0, 0xffeec0, 10, 12, 1.7);
  } else {
    // Оливковая перегородка и решётчатые трапы в полу
    ctx.addBox('oliveSquare', 0.16, h, 3.2, -0.4, h * 0.5, 0.0, true);
    ctx.addBox('drainGrate', w - 0.4, 0.015, 0.28, 0, 0.008, -2.5);
    ctx.addBox('drainGrate', w - 0.4, 0.015, 0.28, 0, 0.008,  2.5);
    ctx.addBox('yellowPartition', 0.08, 2.0, 1.6, hw - 0.85, 1.0, -3.2, true);
    ctx.addBox('yellowPartition', 0.08, 2.0, 1.6, hw - 0.85, 1.0,  3.2, true);

    addCeilingLamp(ctx, 0.5, h - 0.04, -2.8, 'tube', 'lightLime', 0.14, 1.5);
    addCeilingLamp(ctx, 0.5, h - 0.04,  2.8, 'tube', 'lightWarm', 0.14, 1.5);
    ctx.addPointLight(0.5, h - 0.45, -2.8, 0xcff8da, 9.5, 11, 1.7);
    ctx.addPointLight(0.5, h - 0.45,  2.8, 0xffecc0, 9.5, 11, 1.7);
  }
}
