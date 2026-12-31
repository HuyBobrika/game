import * as THREE from 'three';
import { installErrorHandlers, attachWebGLErrorHandlers, showError } from './core/errorOverlay.js';
import { getSettings, updateSettings } from './core/settings.js';
import { QUALITY_PRESETS } from './config.js';
import { createRenderer, computeRenderSize } from './render/renderer.js';
import { createMaterials } from './render/materials.js';
import { PostPipeline } from './render/postprocess.js';
import { LightingRig } from './core/lighting.js';
import { DebugPanel } from './core/debug.js';
import { ROOMS_15 } from './world/data/rooms15.js';
import { World } from './world/worldBuilder.js';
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

async function bootstrap() {
  const settings = getSettings();
  let preset = QUALITY_PRESETS[settings.quality] || QUALITY_PRESETS.medium;

  setProgress(10, 'Инициализация WebGL2…');
  await yieldFrame();

  const renderer = createRenderer(canvas);
  attachWebGLErrorHandlers(renderer);

  if (!renderer.capabilities.isWebGL2) {
    showError('WebGL2 недоступен', 'Для игры требуется современный браузер с поддержкой WebGL2.');
    return;
  }

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
  const scene = new THREE.Scene();

  let sizeInfo = computeRenderSize(stageEl, settings.resolution);
  renderer.setPixelRatio(1);
  renderer.setSize(sizeInfo.renderW, sizeInfo.renderH, false);

  const camera = new THREE.PerspectiveCamera(settings.fov, sizeInfo.aspect, 0.08, 95);

  setProgress(28, 'Генерация 12 видов плитки и табличек…');
  await yieldFrame();
  const materials = createMaterials(maxAniso);

  setProgress(54, 'Сборка 15 комнат и проверка карты…');
  await yieldFrame();
  const world = new World(ROOMS_15, materials, preset.shadowsEnabled);
  scene.add(world.group);

  if (!world.validation.ok) {
    showError('Проверка карты (validator.js)', world.validation.errors.join('\n'));
  }

  const startRoom = world.getRoomDef('R001');
  const lighting = new LightingRig(scene, startRoom, preset.shadowsEnabled, preset.shadowMapSize);
  renderer.shadowMap.enabled = preset.shadowsEnabled;

  // Лёгкий PMREM для бликов глянцевых колонн, труб и хрома
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xcce4e8);
  const envTop = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 2.15, 2.2), side: THREE.DoubleSide })
  );
  envTop.rotation.x = Math.PI / 2; envTop.position.y = 8; envScene.add(envTop);
  const envBottom = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: 0x1d7c86, side: THREE.DoubleSide })
  );
  envBottom.rotation.x = -Math.PI / 2; envBottom.position.y = -4; envScene.add(envBottom);
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.85;
  envTop.geometry.dispose(); envTop.material.dispose();
  envBottom.geometry.dispose(); envBottom.material.dispose();
  pmrem.dispose();

  setProgress(76, 'Построение BVH-коллизий и воды…');
  await yieldFrame();
  const collider = new WorldCollider(world.allColliderGeos, world);
  const waterSystem = new WaterSystem(renderer, scene, camera, materials, world, preset, sizeInfo.renderW, sizeInfo.renderH);

  const spawn = startRoom.spawn || { x: 0, y: 0, z: 9.8, yaw: 0 };
  const cameraRig = new CameraRig(camera, spawn.yaw);
  const controller = new PlayerController(scene, camera, collider, cameraRig, waterSystem, spawn, preset.shadowsEnabled);

  setProgress(92, 'Сборка постобработки (N8AO + AgX + SMAA)…');
  await yieldFrame();
  const post = new PostPipeline(renderer, scene, camera, sizeInfo.renderW, sizeInfo.renderH, preset);

  let started = false;
  let paused = false;
  let touchSprint = false;
  let activeRoomId = 'R001';

  const debugPanel = new DebugPanel(world, {
    onTeleport: (roomId) => {
      const pt = world.getTeleportPoint(roomId);
      if (!pt) return;
      controller.teleportTo(pt);
      activeRoomId = roomId;
      world.updateVisibility(roomId, 2);
      lighting.setTargetRoom(world.getRoomDef(roomId), true);
    },
    onToggleNoclip: () => controller.toggleNoclip(),
  });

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

    lighting.applyShadowPreset(preset.shadowsEnabled, preset.shadowMapSize);
    controller.setShadowsEnabled(preset.shadowsEnabled);
    camera.aspect = sizeInfo.aspect;
    camera.fov = s.fov;
    camera.updateProjectionMatrix();

    waterSystem.resize(preset, sizeInfo.renderW, sizeInfo.renderH);
    if (rebuild) post.rebuild(preset, sizeInfo.renderW, sizeInfo.renderH);
    else post.setSize(sizeInfo.renderW, sizeInfo.renderH);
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

  // Первый кадр до старта
  controller.update(0.016, input, getSettings());
  waterSystem.updateAndRenderPrepasses(0.016, controller.footPos);
  post.render();

  setProgress(100, 'Готово');
  loadingScreen.hidden = true;
  startScreen.hidden = false;

  const timer = new THREE.Timer();

  function frame(timestamp) {
    requestAnimationFrame(frame);
    timer.update(timestamp);
    const dt = Math.min(0.05, Math.max(0.001, timer.getDelta()));

    if (started && !paused) {
      controller.update(dt, input, getSettings());
    }

    // Определение текущей комнаты + куллинг соседей + плавная смена света
    const detectedId = world.findRoomAt(controller.footPos, activeRoomId);
    if (detectedId !== activeRoomId) {
      activeRoomId = detectedId;
      world.updateVisibility(activeRoomId, 2);
      lighting.setTargetRoom(world.getRoomDef(activeRoomId), false);
    }

    const underwater = world.getWaterSurfaceAboveCamera(camera.position) !== null;
    hud.setUnderwater(underwater);
    lighting.update(dt, underwater);

    waterSystem.updateAndRenderPrepasses(dt, controller.footPos);
    post.render();

    const curDef = world.getRoomDef(activeRoomId);
    debugPanel.tick(dt, {
      quality: getSettings().quality,
      renderW: sizeInfo.renderW,
      renderH: sizeInfo.renderH,
      roomId: activeRoomId,
      roomName: curDef?.name || '',
      floor: curDef?.floor ?? 0,
      pos: controller.footPos,
      waterDepth: controller.waterDepth,
    });
  }

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  showError('Ошибка запуска игры', err);
});
