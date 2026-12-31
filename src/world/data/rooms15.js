/**
 * Первые 15 связанных комнат (Этап 4).
 * Правило стыковки: ROOM_WALL_T = 0.22 м, зазор между внутренними полостями комнат = 0.44 м.
 * Все координаты выверены точно и дополнительно проверяются src/world/validator.js при запуске.
 */
export const ROOMS_15 = [
  // ─────────────────────────────── F0 (y = 0.0) ───────────────────────────────
  {
    id: 'R001',
    name: 'Белый зал',
    floor: 0,
    module: 'whiteHall',
    cx: 0, cy: 0, cz: 0,
    w: 18, l: 24, h: 6.2,
    wallTile: 'whiteMosaic', floorTile: 'floorWalkway',
    waterY: -0.14,
    echo: 'hall',
    spawn: { x: 0, y: 0, z: 9.8, yaw: 0 },
    light: {
      fogColor: 0xd7ecef, fogDensity: 0.017,
      hemiSky: 0xeef9fb, hemiGround: 0x2c868f, hemiInt: 0.95,
      sunInt: 1.35, sunColor: 0xf6fcff,
      bakeAmbient: 0.58, bounceRGB: [0.0, 0.14, 0.18],
    },
    doors: [
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R012', targetSide: 'S' },
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R017', targetSide: 'N' },
      { side: 'W', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R023', targetSide: 'E' },
      { side: 'E', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R045', targetSide: 'W' },
    ],
  },

  {
    id: 'R012',
    name: 'Опущенная завеса',
    floor: 0,
    module: 'crouchCurtain',
    cx: 0, cy: 0, cz: -16.44,
    w: 6, l: 8, h: 3.0,
    wallTile: 'creamLarge', floorTile: 'aquaMosaic',
    waterY: -0.04,
    echo: 'closet',
    light: {
      fogColor: 0xcbe8ee, fogDensity: 0.022,
      hemiSky: 0xe4f7fc, hemiGround: 0x2a7f8a, hemiInt: 0.9,
      sunInt: 0.45, sunColor: 0xeaf8ff,
      bakeAmbient: 0.56, bounceRGB: [0.02, 0.12, 0.15],
    },
    doors: [
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R001', targetSide: 'N' },
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R008', targetSide: 'S' },
    ],
  },

  {
    id: 'R008',
    name: 'Коридор за решёткой',
    floor: 0,
    module: 'barCorridor',
    cx: 0, cy: 0, cz: -26.88,
    w: 4, l: 12, h: 3.2,
    wallTile: 'creamLarge', floorTile: 'aquaMosaic',
    waterY: -0.10,
    echo: 'corridor',
    light: {
      fogColor: 0xbde4e8, fogDensity: 0.024,
      hemiSky: 0xdff6fa, hemiGround: 0x1c7885, hemiInt: 0.85,
      sunInt: 0.35, sunColor: 0xe4f8ff,
      bakeAmbient: 0.54, bounceRGB: [0.0, 0.14, 0.16],
    },
    doors: [
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R012', targetSide: 'N' },
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R009', targetSide: 'S' },
    ],
  },

  {
    id: 'R009',
    name: 'Окно в соседнюю воду',
    floor: 0,
    module: 'windowRoom',
    cx: 0, cy: 0, cz: -38.32,
    w: 8, l: 10, h: 3.8,
    wallTile: 'whiteMosaic', floorTile: 'aquaMosaic',
    waterY: -0.10,
    echo: 'corridor',
    light: {
      fogColor: 0xd9ebd9, fogDensity: 0.020,
      hemiSky: 0xf4f5de, hemiGround: 0x26827c, hemiInt: 0.9,
      sunInt: 0.45, sunColor: 0xfbf4d8,
      bakeAmbient: 0.58, bounceRGB: [0.06, 0.16, 0.12],
    },
    doors: [
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R008', targetSide: 'N' },
      { side: 'W', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R007', targetSide: 'E' },
    ],
  },

  {
    id: 'R007',
    name: 'Галерея пловца',
    floor: 0,
    module: 'swimmerGallery',
    cx: -11.44, cy: 0, cz: -38.32,
    w: 14, l: 16, h: 4.8,
    wallTile: 'whiteMosaic', floorTile: 'creamLarge',
    waterY: -0.10,
    echo: 'hall',
    light: {
      fogColor: 0xdfe8be, fogDensity: 0.018,
      hemiSky: 0xf6f8c8, hemiGround: 0x357d6e, hemiInt: 0.92,
      sunInt: 0.9, sunColor: 0xf9ffcf,
      bakeAmbient: 0.62, bounceRGB: [0.10, 0.15, 0.04],
    },
    doors: [
      { side: 'E', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R009', targetSide: 'W' },
    ],
  },

  {
    id: 'R045',
    name: 'Бирюзовая полоса',
    floor: 0,
    module: 'corridor',
    variant: 'turquoiseStripe',
    cx: 13.44, cy: 0, cz: 0,
    w: 8, l: 18, h: 3.6,
    wallTile: 'creamLarge', floorTile: 'creamLarge', ceilTile: 'creamLarge',
    waterY: -0.14,
    echo: 'corridor',
    light: {
      fogColor: 0xd9e6d8, fogDensity: 0.020,
      hemiSky: 0xf9f0d2, hemiGround: 0x20706c, hemiInt: 0.88,
      sunInt: 0.5, sunColor: 0xfff3d1,
      bakeAmbient: 0.58, bounceRGB: [0.06, 0.14, 0.12],
    },
    doors: [
      { side: 'W', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R001', targetSide: 'E' },
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R046', targetSide: 'S' },
      { side: 'S', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R018', targetSide: 'N' },
    ],
  },

  {
    id: 'R046',
    name: 'Затопленный пандус',
    floor: 0,
    module: 'rampHall',
    cx: 13.44, cy: 0, cz: -18.44,
    w: 8, l: 18, h: 5.6,
    wallTile: 'creamLarge', floorTile: 'creamLarge',
    waterY: -0.10,
    echo: 'hall',
    light: {
      fogColor: 0xcfe8e8, fogDensity: 0.018,
      hemiSky: 0xe6f8fa, hemiGround: 0x247e7e, hemiInt: 0.90,
      sunInt: 0.65, sunColor: 0xf2fbff,
      bakeAmbient: 0.58, bounceRGB: [0.04, 0.14, 0.14],
    },
    doors: [
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R045', targetSide: 'N' },
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: 2.0, target: 'R026', targetSide: 'S' },
    ],
  },

  {
    id: 'R017',
    name: 'Городской бассейн',
    floor: 0,
    module: 'communityPool',
    cx: 0, cy: 0, cz: 21.44,
    w: 14, l: 18, h: 5.0,
    wallTile: 'taupePool', floorTile: 'taupePool',
    waterY: -0.14,
    echo: 'hall',
    light: {
      fogColor: 0xc8cdc0, fogDensity: 0.020,
      hemiSky: 0xebe6d6, hemiGround: 0x215250, hemiInt: 0.80,
      sunInt: 0.55, sunColor: 0xffeed0,
      bakeAmbient: 0.50, bounceRGB: [0.04, 0.08, 0.08],
    },
    doors: [
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R001', targetSide: 'S' },
      { side: 'E', offset: -6.0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R018', targetSide: 'W' },
    ],
  },

  {
    id: 'R018',
    name: 'Коридор душевых',
    floor: 0,
    module: 'serviceShower',
    variant: 'shower',
    cx: 12.44, cy: 0, cz: 15.44,
    w: 10, l: 12, h: 2.9,
    wallTile: 'subwayWhite', floorTile: 'floorWalkway',
    waterY: null,
    echo: 'corridor',
    light: {
      fogColor: 0xc6d4c8, fogDensity: 0.022,
      hemiSky: 0xdef2e0, hemiGround: 0x5d624c, hemiInt: 0.82,
      sunInt: 0.25, sunColor: 0xd9f5df,
      bakeAmbient: 0.54, bounceRGB: [0.02, 0.04, 0.02],
    },
    doors: [
      { side: 'N', offset: 1.0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R045', targetSide: 'S' },
      { side: 'W', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R017', targetSide: 'E' },
      { side: 'S', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R086', targetSide: 'N' },
    ],
  },

  {
    id: 'R086',
    name: 'Камерная раздевалка',
    floor: 0,
    module: 'serviceShower',
    variant: 'locker',
    cx: 12.44, cy: 0, cz: 25.38,
    w: 6, l: 7, h: 2.8,
    wallTile: 'oliveSquare', floorTile: 'taupePool',
    waterY: null,
    echo: 'closet',
    light: {
      fogColor: 0xc7c2a2, fogDensity: 0.026,
      hemiSky: 0xf4e8be, hemiGround: 0x595138, hemiInt: 0.78,
      sunInt: 0.2, sunColor: 0xffebb8,
      bakeAmbient: 0.52, bounceRGB: [0.04, 0.03, 0.0],
    },
    doors: [
      { side: 'N', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R018', targetSide: 'S' },
    ],
  },

  {
    id: 'R023',
    name: 'Коридор «Тихая зона»',
    floor: 0,
    module: 'corridor',
    variant: 'quiet',
    cx: -11.24, cy: 0, cz: 0,
    w: 3.6, l: 14, h: 3.1,
    wallTile: 'taupePool', floorTile: 'taupePool', ceilTile: 'acousticGrid',
    waterY: null,
    echo: 'corridor',
    light: {
      fogColor: 0x425754, fogDensity: 0.034,
      hemiSky: 0x86a39c, hemiGround: 0x202c2b, hemiInt: 0.52,
      sunInt: 0.12, sunColor: 0xaad4cc,
      bakeAmbient: 0.36, bounceRGB: [0.0, 0.02, 0.02],
    },
    doors: [
      { side: 'E', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R001', targetSide: 'W' },
      { side: 'W', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R025', targetSide: 'E' },
    ],
  },

  {
    id: 'R025',
    name: 'Поворот в темноту',
    floor: 0,
    module: 'stairDescent',
    cx: -17.68, cy: 0, cz: 0,
    w: 8.4, l: 16, h: 3.2,
    wallTile: 'creamLarge', floorTile: 'creamLarge',
    waterY: null,
    echo: 'tunnel',
    light: {
      fogColor: 0x232a30, fogDensity: 0.038,
      hemiSky: 0x998e74, hemiGround: 0x162230, hemiInt: 0.44,
      sunInt: 0.08, sunColor: 0xffe4b5,
      bakeAmbient: 0.30, bounceRGB: [0.0, 0.01, 0.04],
    },
    doors: [
      { side: 'E', offset: 0, width: 2.0, height: 2.5, floorOffset: 0, target: 'R023', targetSide: 'W' },
      { side: 'N', offset: 0, width: 2.2, height: 2.6, floorOffset: -2.4, target: 'R031', targetSide: 'S' },
    ],
  },

  // ─────────────────────────────── F-1 (y = -2.4) ─────────────────────────────
  {
    id: 'R031',
    name: 'Ночной синий бассейн',
    floor: -1,
    module: 'nightBlueHall',
    cx: -17.68, cy: -2.4, cz: -18.44,
    w: 14, l: 20, h: 4.6,
    wallTile: 'cobaltMicro', floorTile: 'cobaltMicro',
    waterY: -0.14,
    echo: 'hall',
    light: {
      fogColor: 0x0d2638, fogDensity: 0.028,
      hemiSky: 0x4b99c9, hemiGround: 0x091d30, hemiInt: 0.62,
      sunInt: 0.25, sunColor: 0x7fd2ff,
      bakeAmbient: 0.34, bounceRGB: [0.0, 0.08, 0.18],
    },
    doors: [
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R025', targetSide: 'N' },
    ],
  },

  // ─────────────────────────────── F1 (y = +2.0) ──────────────────────────────
  {
    id: 'R026',
    name: 'Тренировочная чаша',
    floor: 1,
    module: 'lapPool',
    cx: 13.44, cy: 2.0, cz: -37.88,
    w: 10, l: 20, h: 4.8,
    wallTile: 'whiteMosaic', floorTile: 'floorWalkway',
    waterY: -0.14,
    echo: 'hall',
    light: {
      fogColor: 0xd0e8e4, fogDensity: 0.017,
      hemiSky: 0xe6f8fa, hemiGround: 0x206864, hemiInt: 0.92,
      sunInt: 1.0, sunColor: 0xebfcff,
      bakeAmbient: 0.58, bounceRGB: [0.0, 0.14, 0.14],
    },
    doors: [
      { side: 'S', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R046', targetSide: 'N' },
      { side: 'E', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R020', targetSide: 'W' },
    ],
  },

  {
    id: 'R020',
    name: 'Фуксия-павильон',
    floor: 1,
    module: 'pinkPavilion',
    cx: 24.88, cy: 2.0, cz: -37.88,
    w: 12, l: 16, h: 6.2,
    wallTile: 'whiteMosaic', floorTile: 'whiteMosaic',
    waterY: -0.14,
    echo: 'hall',
    light: {
      fogColor: 0x5c1042, fogDensity: 0.022,
      hemiSky: 0xff59bc, hemiGround: 0x350e3d, hemiInt: 0.85,
      sunInt: 0.4, sunColor: 0xff70c8,
      bakeAmbient: 0.44, bounceRGB: [0.18, 0.02, 0.12],
    },
    doors: [
      { side: 'W', offset: 0, width: 2.2, height: 2.6, floorOffset: 0, target: 'R026', targetSide: 'E' },
    ],
  },
];
