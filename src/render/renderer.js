import * as THREE from 'three';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    antialias: false, // SMAA в postprocessing
    stencil: false,
    depth: true,
  });

  // Тонмаппинг выполняется ToneMappingEffect(AGX) в конце EffectComposer
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r186+: PCFSoftShadowMap удалён
  renderer.autoClear = true;

  return renderer;
}

/**
 * Точное разрешение рендера по выбранному режиму (480p / 720p / 1080p)
 * независимо от профиля качества графики.
 */
export function computeRenderSize(stageEl, targetHeight) {
  const rect = stageEl.getBoundingClientRect();
  const cssW = Math.max(320, Math.round(rect.width));
  const cssH = Math.max(180, Math.round(rect.height));
  const aspect = cssW / cssH;

  const renderH = Math.max(240, Math.round(targetHeight));
  const renderW = Math.max(320, Math.round(renderH * aspect));

  return { cssW, cssH, renderW, renderH, aspect };
}
