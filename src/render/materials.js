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
        // Плавное затухание по вертикали (сверху мягко начинается, книзу растворяется)
        float vFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        vFade = pow(vFade, 1.45);
        // Мягкое затухание боковых граней (исчезает жёсткий силуэт конуса)
        float edge = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float sideFade = pow(edge, 2.8);
        float alpha = vFade * sideFade * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}

export function createMaterials(maxAniso = 4) {
  const disposables = [];
  const trackTex = (set) => {
    for (const v of Object.values(set)) {
      if (v && v.isTexture) disposables.push(v);
    }
    return set;
  };

  // 1) Мелкая белая мозаика стен (0.8 м, 10×10 → 8×8 см)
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

  // 2) Мокрый пол — крупная плитка 25×25 см (1.0 м, 4×4) + лужи
  const wetFloorTile = trackTex(createGridTileSet({
    size: 512,
    tiles: 4,
    groutPx: 3.0,
    baseRGB: [224, 232, 233],
    groutRGB: [152, 164, 167],
    tintRGB: [-4, 5, 8],
    colorJitter: 8,
    tileRoughness: 0.15,
    groutRoughness: 0.80,
    wetPuddles: true,
    seed: 23,
    maxAniso,
  }));

  // 3) Бирюзовая мозаика бассейнов (0.6 м, 10×10 → 6×6 см)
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

  const plaster = trackTex(createPlasterSet(256, 313));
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
      roughness: 0.90,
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
      roughness: 0.07,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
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
      color: 0xdbe5e8,
      roughness: 0.16,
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

    skylightGlow: new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.9, 2.08, 2.18),
      side: THREE.DoubleSide,
    }),

    lightShaft: createSoftLightShaftMaterial(),

    alcoveDeep: new THREE.MeshStandardMaterial({
      color: 0x264147,
      roughness: 0.72,
      metalness: 0.04,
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
