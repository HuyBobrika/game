import * as THREE from 'three';
import {
  createGridTileSet,
  createBrickTileSet,
  createPlasterSet,
  createPuddleMaskTexture,
  createDrainGrateTexture,
  createSignTexture,
  createSwimmerSignTexture,
  createClockFaceTexture,
} from './textures.js';

/**
 * Проецирует UV по мировым координатам (метры), чтобы плитка не растягивалась.
 */
export function applyWorldBoxUVs(geometry, metersPerRepeat = 1.0, offsetX = 0, offsetY = 0, offsetZ = 0) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1.0 / metersPerRepeat;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offsetX;
    const y = pos.getY(i) + offsetY;
    const z = pos.getZ(i) + offsetZ;
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u, v;
    if (ny >= nx && ny >= nz) {
      u = x * inv;
      v = z * inv;
    } else if (nx >= nz) {
      u = z * inv;
      v = y * inv;
    } else {
      u = x * inv;
      v = y * inv;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function createSoftLightShaftMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0.84, 0.96, 1.0) },
      uOpacity: { value: 0.085 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float vFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        vFade = pow(vFade, 1.45);
        float edge = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float sideFade = pow(edge, 2.8);
        float alpha = vFade * sideFade * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}

function makeTileMat(set, normalScale = 0.5, roughness = 1.0, metalness = 0.02) {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: set.roughnessMap,
    roughness,
    metalness,
  });
}

export function createMaterials(maxAniso = 4) {
  const disposables = [];
  const track = (obj) => {
    if (!obj) return obj;
    if (obj.isTexture || obj.isMaterial) {
      disposables.push(obj);
    } else {
      for (const v of Object.values(obj)) {
        if (v && (v.isTexture || v.isMaterial)) disposables.push(v);
      }
    }
    return obj;
  };

  // 12 видов процедурной плитки (мировой масштаб задаётся при построении комнат)
  const whiteMosaicSet = track(createGridTileSet({ size: 512, tiles: 10, groutPx: 3.2, baseRGB: [232, 237, 238], groutRGB: [170, 179, 182], tintRGB: [-2, 6, 10], colorJitter: 9, tileRoughness: 0.14, seed: 11, maxAniso }));
  const wetFloorSet    = track(createGridTileSet({ size: 512, tiles: 4,  groutPx: 3.0, baseRGB: [224, 232, 233], groutRGB: [152, 164, 167], tintRGB: [-4, 5, 8], colorJitter: 8, tileRoughness: 0.15, wetPuddles: true, seed: 23, maxAniso }));
  const aquaMosaicSet  = track(createGridTileSet({ size: 512, tiles: 10, groutPx: 3.0, baseRGB: [148, 214, 216], groutRGB: [192, 224, 224], tintRGB: [-22, 10, 16], colorJitter: 18, tileRoughness: 0.12, seed: 37, maxAniso }));
  const creamLargeSet  = track(createGridTileSet({ size: 256, tiles: 4,  groutPx: 2.2, baseRGB: [226, 220, 198], groutRGB: [158, 152, 134], tintRGB: [6, 3, -6], colorJitter: 10, tileRoughness: 0.18, wetPuddles: true, seed: 47, maxAniso }));
  const subwayWhiteSet = track(createBrickTileSet({ size: 256, cols: 4, rows: 8, groutPx: 2.2, baseRGB: [230, 235, 236], groutRGB: [162, 170, 172], tintRGB: [-2, 4, 6], tileRoughness: 0.11, seed: 59, maxAniso }));
  const oliveSquareSet = track(createGridTileSet({ size: 256, tiles: 6,  groutPx: 2.2, baseRGB: [204, 206, 168], groutRGB: [140, 142, 112], tintRGB: [-6, 4, -10], colorJitter: 12, tileRoughness: 0.22, seed: 71, maxAniso }));
  const taupePoolSet   = track(createGridTileSet({ size: 256, tiles: 5,  groutPx: 2.4, baseRGB: [178, 174, 162], groutRGB: [118, 114, 106], tintRGB: [6, 2, -4], colorJitter: 14, tileRoughness: 0.20, wetPuddles: true, seed: 83, maxAniso }));
  const cobaltMicroSet = track(createGridTileSet({ size: 256, tiles: 10, groutPx: 2.0, baseRGB: [44, 92, 132], groutRGB: [28, 52, 78], tintRGB: [-8, 12, 22], colorJitter: 16, tileRoughness: 0.14, seed: 97, maxAniso }));
  const emeraldBrickSet= track(createBrickTileSet({ size: 256, cols: 4, rows: 8, groutPx: 2.0, baseRGB: [38, 112, 108], groutRGB: [26, 70, 68], tintRGB: [-6, 16, 12], colorJitter: 14, tileRoughness: 0.13, seed: 109, maxAniso }));
  const blackMosaicSet = track(createGridTileSet({ size: 256, tiles: 8,  groutPx: 2.0, baseRGB: [36, 40, 44], groutRGB: [72, 78, 82], tintRGB: [-4, 2, 4], colorJitter: 8, tileRoughness: 0.11, seed: 127, maxAniso }));
  const darkMicroSet   = track(createGridTileSet({ size: 256, tiles: 10, groutPx: 1.8, baseRGB: [78, 76, 70], groutRGB: [48, 46, 42], tintRGB: [4, 2, -2], colorJitter: 10, tileRoughness: 0.24, wetPuddles: true, seed: 139, maxAniso }));
  const acousticSet    = track(createGridTileSet({ size: 256, tiles: 4,  groutPx: 3.4, baseRGB: [204, 208, 206], groutRGB: [128, 132, 130], tintRGB: [0, 0, 0], colorJitter: 5, tileRoughness: 0.80, groutRoughness: 0.90, normalStrength: 1.4, seed: 149, maxAniso }));
  const plasterSet     = track(createPlasterSet(256, 313));
  const puddleMask     = track(createPuddleMaskTexture(256, 777));
  const drainTex       = track(createDrainGrateTexture(256, maxAniso));
  const signNoDiving   = track(createSignTexture('NO', 'DIVING'));
  const signNoRunning  = track(createSignTexture('NO', 'RUNNING'));
  const signQuiet      = track(createSignTexture('QUIET', 'ZONE'));
  const swimmerTex     = track(createSwimmerSignTexture());
  const clockTex       = track(createClockFaceTexture());

  const materials = {
    // Основные материалы плитки (с vertexColors для запечённого AO)
    whiteMosaic:  track(makeTileMat(whiteMosaicSet, 0.55, 1.0, 0.02)),
    floorWalkway: track(makeTileMat(wetFloorSet, 0.45, 0.90, 0.04)),
    aquaMosaic:   track(makeTileMat(aquaMosaicSet, 0.50, 1.0, 0.02)),
    creamLarge:   track(makeTileMat(creamLargeSet, 0.48, 0.95, 0.03)),
    subwayWhite:  track(makeTileMat(subwayWhiteSet, 0.52, 0.95, 0.03)),
    oliveSquare:  track(makeTileMat(oliveSquareSet, 0.46, 0.96, 0.02)),
    taupePool:    track(makeTileMat(taupePoolSet, 0.50, 0.92, 0.03)),
    cobaltMicro:  track(makeTileMat(cobaltMicroSet, 0.52, 0.92, 0.05)),
    emeraldBrick: track(makeTileMat(emeraldBrickSet, 0.50, 0.92, 0.04)),
    blackMosaic:  track(makeTileMat(blackMosaicSet, 0.48, 0.88, 0.06)),
    darkMicro:    track(makeTileMat(darkMicroSet, 0.45, 0.95, 0.03)),
    acousticGrid: track(makeTileMat(acousticSet, 0.35, 1.0, 0.0)),

    ceilingPlaster: track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: plasterSet.map,
      roughnessMap: plasterSet.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    })),

    columnGlossy: track(new THREE.MeshPhysicalMaterial({
      color: 0xf4f9fa,
      vertexColors: true,
      roughness: 0.07,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
    })),

    chrome: track(new THREE.MeshStandardMaterial({ color: 0xdbe5e8, roughness: 0.16, metalness: 0.94 })),
    pipeMat: track(new THREE.MeshStandardMaterial({ color: 0xc8d2d5, roughness: 0.34, metalness: 0.72 })),
    ventDark: track(new THREE.MeshStandardMaterial({ color: 0x3b484c, roughness: 0.55, metalness: 0.6 })),
    woodBench: track(new THREE.MeshStandardMaterial({ color: 0x8b623b, roughness: 0.58, metalness: 0.05 })),
    blueLocker: track(new THREE.MeshStandardMaterial({ color: 0x265c8a, roughness: 0.42, metalness: 0.45 })),
    bluePlastic: track(new THREE.MeshStandardMaterial({ color: 0x1a4f96, roughness: 0.34, metalness: 0.08 })),
    leatherDark: track(new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.52, metalness: 0.08 })),
    whitePlastic: track(new THREE.MeshStandardMaterial({ color: 0xe6edf0, roughness: 0.32, metalness: 0.05 })),
    yellowPartition: track(new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: 0.48, metalness: 0.08 })),

    drainGrate: track(new THREE.MeshStandardMaterial({ map: drainTex, roughness: 0.45, metalness: 0.72 })),
    alcoveDeep: track(new THREE.MeshStandardMaterial({ color: 0x1a282c, roughness: 0.85, metalness: 0.02 })),

    // Светящиеся поверхности (>1.0 для мягкого bloom под AgX)
    skylightGlow: track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.08, 2.18), side: THREE.DoubleSide })),
    lightWarm:    track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.82, 1.38), side: THREE.DoubleSide })),
    lightCool:    track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 1.98, 2.12), side: THREE.DoubleSide })),
    lightCyan:    track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 2.05, 2.25), side: THREE.DoubleSide })),
    lightPink:    track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.35, 0.52, 1.55), side: THREE.DoubleSide })),
    lightLime:    track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.88, 2.15, 1.32), side: THREE.DoubleSide })),
    neonPink:     track(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.35, 1.75) })),

    lightShaft: track(createSoftLightShaftMaterial()),

    // Таблички, знак пловца, часы
    signNoDiving:  track(new THREE.MeshStandardMaterial({ map: signNoDiving, roughness: 0.38 })),
    signNoRunning: track(new THREE.MeshStandardMaterial({ map: signNoRunning, roughness: 0.38 })),
    signQuiet:     track(new THREE.MeshStandardMaterial({ map: signQuiet, roughness: 0.38 })),
    signSwimmer:   track(new THREE.MeshStandardMaterial({ map: swimmerTex, transparent: true, alphaTest: 0.5, roughness: 0.35 })),
    clockFace:     track(new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.30 })),

    puddleMask,
  };

  materials.dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return materials;
}
