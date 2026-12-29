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
 * Рассчитывает размер внутреннего буфера под выбранное разрешение (480p/720p/1080p)
 * с учётом реального размера контейнера #stage и лимита DPR.
 */
export function computeRenderSize(stageEl, targetHeight, maxPixelRatio) {
  const rect = stageEl.getBoundingClientRect();
  const cssW = Math.max(320, Math.round(rect.width));
  const cssH = Math.max(180, Math.round(rect.height));
  const aspect = cssW / cssH;

  // Ограничиваем максимальную высоту выбранным пресетом (480/720/1080)
  const physicalH = Math.min(cssH * Math.min(window.devicePixelRatio || 1, maxPixelRatio), targetHeight);
  const renderH = Math.max(240, Math.round(physicalH));
  const renderW = Math.max(320, Math.round(renderH * aspect));

  return { cssW, cssH, renderW, renderH, aspect };
}
