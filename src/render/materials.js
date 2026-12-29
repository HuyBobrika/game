import * as THREE from 'three';
import { createGridTileSet, createPlasterSet, createPuddleMaskTexture } from './textures.js';

/**
 * Перезаписывает UV по мировым координатам (box projection),
 * чтобы плитка всегда имела точный физический размер в метрах без растяжений.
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

export function createMaterials(maxAniso = 4) {
  const disposables = [];
  const trackTex = (set) => {
    for (const v of Object.values(set)) {
      if (v && v.isTexture) disposables.push(v);
    }
    return set;
  };

  // 1) Мелкая белая мозаика стен (1 сетка = 0.8 м, 10×10 плиток → плитка 8×8 см)
  const whiteMosaic = trackTex(createGridTileSet({
    size: 512,
    tiles: 10,
    groutPx: 3.2,
    baseRGB: [232, 237, 238],
    groutRGB: [170, 179, 182],
    tintRGB: [-2, 6, 10],
    colorJitter: 9,
    tileRoughness: 0.14,
    groutRoughness: 0.86,
    wetPuddles: false,
    seed: 11,
    maxAniso,
  }));

  // 2) Мокрый пол — крупная белая плитка 25×25 см (1 сетка = 1.0 м, 4×4 плитки) + лужи
  const wetFloorTile = trackTex(createGridTileSet({
    size: 512,
    tiles: 4,
    groutPx: 3.0,
    baseRGB: [224, 232, 233],
    groutRGB: [152, 164, 167],
    tintRGB: [-4, 5, 8],
    colorJitter: 8,
    tileRoughness: 0.16,
    groutRoughness: 0.80,
    wetPuddles: true,
    seed: 23,
    maxAniso,
  }));

  // 3) Бирюзовая мозаика бассейнов (1 сетка = 0.6 м, 10×10 плиток → 6×6 см)
  const aquaMosaic = trackTex(createGridTileSet({
    size: 512,
    tiles: 10,
    groutPx: 3.0,
    baseRGB: [148, 214, 216],
    groutRGB: [192, 224, 224],
    tintRGB: [-22, 10, 16],
    colorJitter: 18,
    tileRoughness: 0.12,
    groutRoughness: 0.82,
    wetPuddles: false,
    seed: 37,
    maxAniso,
  }));

  // 4) Белая штукатурка потолка и колодцев
  const plaster = trackTex(createPlasterSet(256, 313));

  // Маска луж для планарного отражения пола (High quality)
  const puddleMask = createPuddleMaskTexture(256, 777);
  disposables.push(puddleMask);

  const materials = {
    wallMosaic: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: whiteMosaic.map,
      normalMap: whiteMosaic.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: whiteMosaic.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),

    floorWalkway: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: wetFloorTile.map,
      normalMap: wetFloorTile.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: wetFloorTile.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
    }),

    poolTile: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: aquaMosaic.map,
      normalMap: aquaMosaic.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: aquaMosaic.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    }),

    columnGlossy: new THREE.MeshPhysicalMaterial({
      color: 0xf4f9fa,
      vertexColors: true,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.85,
    }),

    ceilingPlaster: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: plaster.map,
      roughnessMap: plaster.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    }),

    chrome: new THREE.MeshStandardMaterial({
      color: 0xd9e3e6,
      roughness: 0.18,
      metalness: 0.94,
    }),

    pipeMat: new THREE.MeshStandardMaterial({
      color: 0xc8d2d5,
      roughness: 0.34,
      metalness: 0.72,
    }),

    ventDark: new THREE.MeshStandardMaterial({
      color: 0x3b484c,
      roughness: 0.55,
      metalness: 0.6,
    }),

    // Светящиеся диффузоры световых колодцев (ярче 1.0 для мягкого bloom + AgX)
    skylightGlow: new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.85, 2.02, 2.12),
      side: THREE.DoubleSide,
    }),

    // Мягкий объёмный луч из колодца
    lightShaft: new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.82, 0.95, 1.0),
      transparent: true,
      opacity: 0.042,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),

    // Мягкая тёмная ниша закрытых арок (подсказка на будущие комнаты)
    alcoveDeep: new THREE.MeshStandardMaterial({
      color: 0x2a454b,
      roughness: 0.65,
      metalness: 0.05,
    }),

    puddleMask,
  };

  for (const mat of Object.values(materials)) {
    if (mat && mat.isMaterial) disposables.push(mat);
  }

  materials.dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return materials;
}
