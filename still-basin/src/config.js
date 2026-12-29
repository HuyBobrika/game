export const STORAGE_KEY = 'still-basin.settings.v1';

export const HALL = {
  width: 18.0,
  length: 24.0,
  height: 6.2,
  waterY: -0.14,
  poolFloorY: -1.04,
  canalFloorY: -0.34,
  canalHalfWidth: 0.9,
  bridgeHalfWidth: 1.4,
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
  stepHeight: 0.34,
  walkSpeed: 3.1,
  runSpeed: 5.3,
  crouchSpeed: 1.75,
  gravity: 18.0,
  smoothCameraTau: 0.12, // 0.10–0.15 с независимо от FPS
};

export const DEFAULT_SETTINGS = {
  quality: 'medium', // low | medium | high
  resolution: 720,   // 480 | 720 | 1080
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

// Профили с учётом Android Chrome / Adreno 725
export const QUALITY_PRESETS = {
  low: {
    aoEnabled: false,
    aoHalfRes: true,
    aoSamples: 4,
    denoiseSamples: 2,
    bloomEnabled: false,
    smaaEnabled: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    waterReflection: false,
    waterReflectionSize: 256,
    floorReflection: false,
    floorReflectionSize: 256,
    refractionScale: 0.5,
    rippleSize: 64,
    maxPixelRatio: 1.0,
  },
  medium: {
    aoEnabled: true,
    aoHalfRes: true,
    aoSamples: 8,
    denoiseSamples: 4,
    bloomEnabled: true,
    smaaEnabled: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    waterReflection: true,
    waterReflectionSize: 512,
    floorReflection: false,
    floorReflectionSize: 512,
    refractionScale: 0.75,
    rippleSize: 128,
    maxPixelRatio: 1.5,
  },
  high: {
    aoEnabled: true,
    aoHalfRes: false,
    aoSamples: 16,
    denoiseSamples: 6,
    bloomEnabled: true,
    smaaEnabled: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    waterReflection: true,
    waterReflectionSize: 1024,
    floorReflection: true,
    floorReflectionSize: 512,
    refractionScale: 1.0,
    rippleSize: 256,
    maxPixelRatio: 2.0,
  },
};
