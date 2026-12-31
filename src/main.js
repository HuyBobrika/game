import * as THREE from 'three';
import { installErrorHandlers, attachWebGLErrorHandlers, showError } from './core/errorOverlay.js';
import { getSettings, updateSettings } from './core/settings.js';
import { HALL, QUALITY_PRESETS } from './config.js';
import { createRenderer, computeRenderSize } from './render/renderer.js';
import { createMaterials } from './render/materials.js';
import { PostPipeline } from './render/postprocess.js';
import { buildReferenceRoom } from './world/referenceRoom.js';
import { WorldCollider } from './world/collision.js';
import { WaterSystem } from './world/waterSystem.js';
import { InputManager } from './player/input.js';
import { CameraRig } from './player/cameraRig.js';
import { PlayerController } from './player/controller.js';
import { HudController } from './ui/hud.js';

installErrorHandlers();

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingFill = document.getElementById('loading-fill');
const loadingText = document.getElementById('loading-text');
const startScreen = document.getElementById('start-screen');
const pauseScreen = document.getElementById('pause-screen');
const btnStart = document.getElementById('btn-start');
const btnResume = document.getElementById('btn-resume');

const selQuality = document.getElementById('sel-quality');
const selResolution = document.getElementById('sel-resolution');
const chkSmooth = document.getElementById('chk-smooth');
const chkBob = document.getElementById('chk-bob');

const setProgress = (pct, text) => {
  if (loadingFill) loadingFill.style.width = `${pct}%`;
  if (loadingText) loadingText.textContent = text;
};

const yieldFrame = () => new Promise((r) => requestAnimationFrame(r));

const params = new URLSearchParams(window.location.search);
const showDebugStats = params.get('debug') === '1';

async function bootstrap() {
  const settings = getSettings();
  let preset = QUALITY_PRESETS[settings.quality] || QUALITY_PRESETS.medium;

  setProgress(12, 'Инициализация WebGL2…');
  await yieldFrame();

  const renderer = createRenderer(canvas);
  attachWebGLErrorHandlers(renderer);

  if (!renderer.capabilities.isWebGL2) {
    showError('WebGL2 недоступен', 'Для игры требуется современный браузер с поддержкой WebGL2.');
    return;
  }

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
  const scene = new THREE.Scene();
  const dryFogColor = new THREE.Color(0xd7ecef);
  const wetFogColor = new THREE.Color(0x166d78);
  const dryFogDensity = 0.017;
  scene.background = dryFogColor.clone();
  scene.fog = new THREE.FogExp2(dryFogColor, dryFogDensity);

  let sizeInfo = computeRenderSize(stageEl, settings.resolution);
  renderer.setPixelRatio(1);
  renderer.setSize(sizeInfo.renderW, sizeInfo.renderH, false);

  const camera = new THREE.PerspectiveCamera(settings.fov, sizeInfo.aspect, 0.08, 90);

  setProgress(35, 'Генерация процедурной плитки…');
  await yieldFrame();
  const materials = createMaterials(maxAniso);

  setProgress(60, 'Построение Белого зала 001…');
  await yieldFrame();
  const room = buildReferenceRoom(materials, preset.shadowsEnabled, preset.shadowMapSize);
  scene.add(room.group);
  renderer.shadowMap.enabled = preset.shadowsEnabled;

  // Запекаем лёгкое окружение (PMREM) для бликов глянцевых колонн и хрома
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xcce4e8);
  const envTop = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 2.15, 2.2), side: THREE.DoubleSide })
  );
  envTop.rotation.x = Math.PI / 2;
  envTop.position.y = 8;
  envScene.add(envTop);
  const envBottom = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: 0x1d7c86, side: THREE.DoubleSide })
  );
  envBottom.rotation.x = -Math.PI / 2;
  envBottom.position.y = -4;
  envScene.add(envBottom);
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.9;
  envTop.geometry.dispose();
  envTop.material.dispose();
  envBottom.geometry.dispose();
  envBottom.material.dispose();
  pmrem.dispose();

  setProgress(78, 'Подготовка столкновений и воды…');
  await yieldFrame();
  const collider = new WorldCollider(room.colliderGeometries);
  const waterSystem = new WaterSystem(renderer, scene, camera, materials, preset, sizeInfo.renderW, sizeInfo.renderH);

  const cameraRig = new CameraRig(camera, HALL.spawn.yaw);
  const controller = new PlayerController(scene, camera, collider, cameraRig, waterSystem, preset.shadowsEnabled);

  setProgress(92, 'Сборка освещения и постобработки…');
  await yieldFrame();
  const post = new PostPipeline(renderer, scene, camera, sizeInfo.renderW, sizeInfo.renderH, preset);

  let started = false;
  let paused = false;
  let touchSprint = false;

  const hud = new HudController({
    onPause: () => setPaused(true),
    onToggleFlashlight: () => {
      const on = controller.toggleFlashlight();
      hud.setFlashlightState(on);
      return on;
    },
    onToggleCrouch: () => {
      controller.toggleCrouch();
      hud.setCrouchState(controller.wantCrouch);
      return controller.wantCrouch;
    },
    onToggleSprint: () => {
      touchSprint = !touchSprint;
      input.touchSprint = touchSprint;
      hud.setSprintState(touchSprint);
      return touchSprint;
    },
  });

  const input = new InputManager(canvas, document.getElementById('joystick-zone'), document.getElementById('joystick-knob'), {
    onToggleFlashlight: () => hud.setFlashlightState(controller.toggleFlashlight()),
    onToggleCrouch: () => {
      controller.toggleCrouch();
      hud.setCrouchState(controller.wantCrouch);
    },
    onToggleUI: () => hud.toggleUI(),
    onTogglePause: () => setPaused(!paused),
  });

  if (selQuality) selQuality.value = settings.quality;
  if (selResolution) selResolution.value = String(settings.resolution);
  if (chkSmooth) chkSmooth.checked = settings.smoothCamera;
  if (chkBob) chkBob.checked = settings.headBobbing;

  function applyResizeAndQuality(rebuild = false) {
    const s = getSettings();
    preset = QUALITY_PRESETS[s.quality] || QUALITY_PRESETS.medium;
    sizeInfo = computeRenderSize(stageEl, s.resolution);
    renderer.setSize(sizeInfo.renderW, sizeInfo.renderH, false);
    renderer.shadowMap.enabled = preset.shadowsEnabled;

    if (room.sunLight) {
      room.sunLight.castShadow = preset.shadowsEnabled;
      if (room.sunLight.shadow.mapSize.x !== preset.shadowMapSize) {
        room.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        if (room.sunLight.shadow.map) {
          room.sunLight.shadow.map.dispose();
          room.sunLight.shadow.map = null;
        }
      }
    }

    controller.setShadowsEnabled(preset.shadowsEnabled);
    camera.aspect = sizeInfo.aspect;
    camera.fov = s.fov;
    camera.updateProjectionMatrix();

    waterSystem.resize(preset, sizeInfo.renderW, sizeInfo.renderH);
    if (rebuild) {
      post.rebuild(preset, sizeInfo.renderW, sizeInfo.renderH);
    } else {
      post.setSize(sizeInfo.renderW, sizeInfo.renderH);
    }
  }

  selQuality?.addEventListener('change', () => {
    updateSettings({ quality: selQuality.value });
    applyResizeAndQuality(true);
  });
  selResolution?.addEventListener('change', () => {
    updateSettings({ resolution: Number(selResolution.value) });
    applyResizeAndQuality(true);
  });
  chkSmooth?.addEventListener('change', () => updateSettings({ smoothCamera: chkSmooth.checked }));
  chkBob?.addEventListener('change', () => updateSettings({ headBobbing: chkBob.checked }));

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => applyResizeAndQuality(false), 120);
  });

  function setPaused(val) {
    if (!started) return;
    paused = val;
    pauseScreen.hidden = !paused;
    input.enabled = !paused;
    if (paused) {
      input.reset();
      input.exitPointerLock();
    } else {
      input.requestPointerLock();
    }
  }

  btnStart?.addEventListener('click', () => {
    started = true;
    startScreen.hidden = true;
    paused = false;
    input.enabled = true;
    input.requestPointerLock();
  });

  btnResume?.addEventListener('click', () => setPaused(false));

  controller.update(0.016, input, getSettings());
  waterSystem.updateAndRenderPrepasses(0.016, controller.footPos);
  post.render();

  setProgress(100, 'Готово');
  loadingScreen.hidden = true;
  startScreen.hidden = false;

  const timer = new THREE.Timer();
  let fpsFrames = 0;
  let fpsTime = 0;
  let currentFps = 0;

  function frame(timestamp) {
    requestAnimationFrame(frame);
    timer.update(timestamp);
    const dt = Math.min(0.05, Math.max(0.001, timer.getDelta()));

    if (started && !paused) {
      controller.update(dt, input, getSettings());
    }

    const underwater = camera.position.y < HALL.waterY;
    hud.setUnderwater(underwater);
    scene.fog.color.copy(underwater ? wetFogColor : dryFogColor);
    scene.fog.density = underwater ? 0.34 : dryFogDensity;
    scene.background.copy(scene.fog.color);

    waterSystem.updateAndRenderPrepasses(dt, controller.footPos);
    post.render();

    if (showDebugStats) {
      fpsFrames++;
      fpsTime += dt;
      if (fpsTime >= 0.4) {
        currentFps = Math.round(fpsFrames / fpsTime);
        fpsFrames = 0;
        fpsTime = 0;
        const p = controller.footPos;
        hud.setStats(
          `FPS ${currentFps} | ${getSettings().quality} ${sizeInfo.renderW}x${sizeInfo.renderH}\n` +
          `XYZ ${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)} | вода ${controller.waterDepth.toFixed(2)}м`
        );
      }
    }
  }

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  showError('Ошибка запуска игры', err);
});
