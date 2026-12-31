export const STORAGE_KEY = 'still-basin.settings.v1';

const POOL_WALL_T = 0.12;
const CANAL_WALL_T = 0.06;

// Единый источник правды для непересекающихся плит пола (и оверлея луж на High)
export const DECK_SLABS = [
  [-9.0, 9.0, -12.0, -8.5 - POOL_WALL_T],
  [-9.0, 9.0,   8.5 + POOL_WALL_T, 12.0],
  [-9.0, -7.6 - POOL_WALL_T, -8.5 - POOL_WALL_T, -2.9 + POOL_WALL_T],
  [-2.0 + POOL_WALL_T, 2.0 - POOL_WALL_T, -8.5 - POOL_WALL_T, -2.9 + POOL_WALL_T],
  [ 7.6 + POOL_WALL_T, 9.0, -8.5 - POOL_WALL_T, -2.9 + POOL_WALL_T],
  [-9.0, 9.0, -2.9 + POOL_WALL_T, -0.9 - CANAL_WALL_T],
  [-1.4, 1.4, -0.9 - CANAL_WALL_T,  0.9 + CANAL_WALL_T], // центральный мостик (открыт вдоль Z)
  [-9.0, 9.0,  0.9 + CANAL_WALL_T,  2.9 - POOL_WALL_T],
  [-9.0, -7.6 - POOL_WALL_T,  2.9 - POOL_WALL_T,  8.5 + POOL_WALL_T],
  [-2.0 + POOL_WALL_T, 2.0 - POOL_WALL_T,  2.9 - POOL_WALL_T,  8.5 + POOL_WALL_T],
  [ 7.6 + POOL_WALL_T, 9.0,  2.9 - POOL_WALL_T,  8.5 + POOL_WALL_T],
];

export const HALL = {
  width: 18.0,
  length: 24.0,
  height: 6.2,
  waterY: -0.14,
  poolFloorY: -1.04,
  canalFloorY: -0.34,
  canalHalfWidth: 0.9,
  bridgeHalfWidth: 1.4,
  poolWallT: POOL_WALL_T,
  canalWallT: CANAL_WALL_T,
  pools: [
    { id: 'nw', cx: -4.8, cz: -5.7, w: 5.6, d: 5.6, floorY: -1.04 },
    { id: 'ne', cx:  4.8, cz: -5.7, w: 5.6, d: 5.6, floorY: -1.04 },
    { id: 'sw', cx: -4.8, cz:  5.7, w: 5.6, d: 5.6, floorY: -1.04 },
    { id: 'se', cx:  4.8, cz:  5.7, w: 5.6, d: 5.6, floorY: -1.04 },
  ],
  spawn: { x: 0.0, y: 0.0, z: 9.8, yaw: 0.0 },
};

export const PLAYER = {
  radius: 0.34,
  standHeight: 1.78,
  crouchHeight: 1.12,
  eyeStand: 1.65,
  eyeCrouch: 1.00,
  crouchDuration: 0.4,
  crouchTiltDeg: 7.0,
  stepHeight: 0.38, // уверенно и симметрично перешагивает 0.34 м стенку канала и ступени
  walkSpeed: 3.1,
  runSpeed: 5.3,
  crouchSpeed: 1.75,
  gravity: 18.0,
  smoothCameraTau: 0.12,
};

export const DEFAULT_SETTINGS = {
  quality: 'medium',
  resolution: 720,
  fov: 70,
  sensitivity: 1.0,
  smoothCamera: true,
  headBobbing: true,
  vhs: false,
  chromaticAberration: false,
  motionBlur: false,
  crt: false,
  aspect43: false,
  fisheye: false,
  volMaster: 0.8,
  volFootsteps: 0.85,
  volWater: 0.8,
  volAmbient: 0.7,
};

// Качество НЕ влияет на разрешение — только на эффекты, тени, AO и отражения
export const QUALITY_PRESETS = {
  low: {
    aoEnabled: false,
    aoHalfRes: true,
    aoSamples: 4,
    denoiseSamples: 2,
    aoIntensity: 1.2,
    bloomEnabled: false,
    bloomIntensity: 0.0,
    smaaEnabled: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    waterReflection: false,
    waterReflectionSize: 256,
    floorReflection: false,
    floorReflectionSize: 256,
    refractionScale: 0.5,
    rippleSize: 64,
  },
  medium: {
    aoEnabled: true,
    aoHalfRes: true,
    aoSamples: 8,
    denoiseSamples: 4,
    aoIntensity: 1.7,
    bloomEnabled: true,
    bloomIntensity: 0.30,
    smaaEnabled: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    waterReflection: true,
    waterReflectionSize: 384,
    floorReflection: false,
    floorReflectionSize: 256,
    refractionScale: 0.75,
    rippleSize: 128,
  },
  high: {
    aoEnabled: true,
    aoHalfRes: true,      // на Adreno 725 в 3 раза быстрее full-res при почти том же качестве
    aoSamples: 12,
    denoiseSamples: 6,
    aoIntensity: 2.15,
    bloomEnabled: true,
    bloomIntensity: 0.42,
    smaaEnabled: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    waterReflection: true,
    waterReflectionSize: 768,
    floorReflection: true,
    floorReflectionSize: 384,
    refractionScale: 1.0,
    rippleSize: 256,
  },
};
