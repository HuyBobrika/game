import * as THREE from 'three';
import { FULLSCREEN_VERT, RIPPLE_SIM_FRAG } from '../render/shaders/rippleShader.js';
import {
  WATER_VERT,
  WATER_FRAG,
  FLOOR_REFL_VERT,
  FLOOR_REFL_FRAG,
} from '../render/shaders/waterShader.js';
import { HALL } from '../config.js';

const RIPPLE_WORLD_SIZE = 10.0; // окно GPU-волн 10×10 м вокруг игрока

export class WaterSystem {
  constructor(renderer, scene, camera, materials, preset, renderW, renderH) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.materials = materials;
    this.preset = preset;

    this.waterY = HALL.waterY;
    this.time = 0;

    // Зеркальная камера и матрицы проекции отражения
    this.reflCamera = new THREE.PerspectiveCamera();
    this.waterTexMatrix = new THREE.Matrix4();
    this.floorTexMatrix = new THREE.Matrix4();
    this.biasMatrix = new THREE.Matrix4().set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );

    this.waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.waterY + 0.01);
    this.floorClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.005);

    this.rippleCenter = new THREE.Vector2(0, 0);
    this.pendingDropPos = new THREE.Vector2(-10, -10);
    this.pendingDropStrength = 0;
    this.pendingDropRadius = 0.05;

    // Мини-сцена для GPU ping-pong ряби
    this.simScene = new THREE.Scene();
    this.simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.simMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: RIPPLE_SIM_FRAG,
      uniforms: {
        uHeightMap: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 128, 1 / 128) },
        uUvShift: { value: new THREE.Vector2(0, 0) },
        uDropPos: { value: new THREE.Vector2(-10, -10) },
        uDropRadius: { value: 0.05 },
        uDropStrength: { value: 0.0 },
        uDamping: { value: 0.968 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const simQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.simMat);
    this.simScene.add(simQuad);
    this.simGeo = simQuad.geometry;

    this.rippleTargets = [null, null];
    this.rippleReadIdx = 0;

    // Поддержка HalfFloat RT на WebGL2
    const caps = renderer.capabilities;
    this.rippleType = caps.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.initTargets(preset, renderW, renderH);
    this.createMeshes();
  }

  initTargets(preset, renderW, renderH) {
    this.disposeTargets();
    this.preset = preset;

    const rw = Math.max(160, Math.round(renderW * preset.refractionScale));
    const rh = Math.max(90, Math.round(renderH * preset.refractionScale));

    this.refractionTarget = new THREE.WebGLRenderTarget(rw, rh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.refractionTarget.depthTexture = new THREE.DepthTexture(rw, rh);
    this.refractionTarget.depthTexture.type = THREE.UnsignedIntType;

    this.waterReflTarget = null;
    if (preset.waterReflection) {
      const s = preset.waterReflectionSize;
      this.waterReflTarget = new THREE.WebGLRenderTarget(s, s, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.HalfFloatType,
      });
    }

    this.floorReflTarget = null;
    if (preset.floorReflection) {
      const s = preset.floorReflectionSize;
      this.floorReflTarget = new THREE.WebGLRenderTarget(s, s, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.HalfFloatType,
      });
    }

    const rSize = preset.rippleSize;
    for (let i = 0; i < 2; i++) {
      this.rippleTargets[i] = new THREE.WebGLRenderTarget(rSize, rSize, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: this.rippleType,
        depthBuffer: false,
        stencilBuffer: false,
      });
    }
    this.simMat.uniforms.uTexel.value.set(1 / rSize, 1 / rSize);

    if (this.waterMat) {
      this.waterMat.uniforms.uRefractionTex.value = this.refractionTarget.texture;
      this.waterMat.uniforms.uDepthTex.value = this.refractionTarget.depthTexture;
      this.waterMat.uniforms.uReflectionTex.value = this.waterReflTarget ? this.waterReflTarget.texture : this.refractionTarget.texture;
      this.waterMat.uniforms.uHasReflection.value = this.waterReflTarget ? 1.0 : 0.0;
      this.waterMat.uniforms.uRippleTexel.value = 1 / rSize;
    }

    if (this.floorReflMesh) {
      this.floorReflMesh.visible = !!this.floorReflTarget;
      if (this.floorReflTarget) {
        this.floorReflMat.uniforms.uReflectionTex.value = this.floorReflTarget.texture;
      }
    }
  }

  createMeshes() {
    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uTextureMatrix: { value: this.waterTexMatrix },
        uRefractionTex: { value: this.refractionTarget.texture },
        uDepthTex: { value: this.refractionTarget.depthTexture },
        uReflectionTex: { value: this.waterReflTarget ? this.waterReflTarget.texture : this.refractionTarget.texture },
        uRippleTex: { value: this.rippleTargets[0].texture },
        uRippleCenter: { value: this.rippleCenter },
        uRippleWorldSize: { value: RIPPLE_WORLD_SIZE },
        uRippleTexel: { value: 1 / this.preset.rippleSize },
        uHasReflection: { value: this.waterReflTarget ? 1.0 : 0.0 },
        uTime: { value: 0 },
        uNear: { value: this.camera.near },
        uFar: { value: this.camera.far },
        uShallowColor: { value: new THREE.Color(0x88e6e8) },
        uDeepColor: { value: new THREE.Color(0x16808d) },
        uFogColor: { value: new THREE.Color(0xd7ecef) },
        uFogDensity: { value: 0.024 },
        uLightPos0: { value: new THREE.Vector3(-4.8, 6.2, -5.7) },
        uLightPos1: { value: new THREE.Vector3( 4.8, 6.2, -5.7) },
        uLightPos2: { value: new THREE.Vector3(-4.8, 6.2,  5.7) },
        uLightPos3: { value: new THREE.Vector3( 4.8, 6.2,  5.7) },
        uLightPos4: { value: new THREE.Vector3( 0.0, 6.4,  0.0) },
      },
    });

    // Один общий лист воды под полом (перекрывает все 4 бассейна и канал)
    const waterGeo = new THREE.PlaneGeometry(HALL.width - 0.04, HALL.length - 0.04, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.y = this.waterY;
    this.waterMesh.renderOrder = 2;
    this.scene.add(this.waterMesh);

    // Оверлей отражения мокрых луж (только на высоком качестве)
    this.floorReflMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_REFL_VERT,
      fragmentShader: FLOOR_REFL_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTextureMatrix: { value: this.floorTexMatrix },
        uReflectionTex: { value: this.floorReflTarget ? this.floorReflTarget.texture : this.refractionTarget.texture },
        uPuddleMask: { value: this.materials.puddleMask },
      },
    });
    const floorReflGeo = new THREE.PlaneGeometry(HALL.width, HALL.length, 1, 1);
    floorReflGeo.rotateX(-Math.PI / 2);
    this.floorReflMesh = new THREE.Mesh(floorReflGeo, this.floorReflMat);
    this.floorReflMesh.position.y = 0.004;
    this.floorReflMesh.visible = !!this.floorReflTarget;
    this.floorReflMesh.renderOrder = 1;
    this.scene.add(this.floorReflMesh);
  }

  addRipple(worldX, worldZ, strength = 0.24, radiusMeters = 0.42) {
    const u = (worldX - this.rippleCenter.x) / RIPPLE_WORLD_SIZE + 0.5;
    const v = (worldZ - this.rippleCenter.y) / RIPPLE_WORLD_SIZE + 0.5;
    if (u >= 0.05 && u <= 0.95 && v >= 0.05 && v <= 0.95) {
      this.pendingDropPos.set(u, v);
      this.pendingDropStrength = Math.max(-0.5, Math.min(0.5, strength));
      this.pendingDropRadius = radiusMeters / RIPPLE_WORLD_SIZE;
    }
  }

  stepRipples(dt, playerPos) {
    const rSize = this.preset.rippleSize;
    const texelWorld = RIPPLE_WORLD_SIZE / rSize;
    // Привязка окна ряби к сетке текселей — волны не «плывут» при ходьбе
    const snappedX = Math.round(playerPos.x / texelWorld) * texelWorld;
    const snappedZ = Math.round(playerPos.z / texelWorld) * texelWorld;
    const shiftX = (snappedX - this.rippleCenter.x) / RIPPLE_WORLD_SIZE;
    const shiftZ = (snappedZ - this.rippleCenter.y) / RIPPLE_WORLD_SIZE;
    this.rippleCenter.set(snappedX, snappedZ);

    const readRT = this.rippleTargets[this.rippleReadIdx];
    const writeRT = this.rippleTargets[1 - this.rippleReadIdx];

    this.simMat.uniforms.uHeightMap.value = readRT.texture;
    this.simMat.uniforms.uUvShift.value.set(shiftX, shiftZ);
    this.simMat.uniforms.uDropPos.value.copy(this.pendingDropPos);
    this.simMat.uniforms.uDropStrength.value = this.pendingDropStrength;
    this.simMat.uniforms.uDropRadius.value = this.pendingDropRadius;
    this.simMat.uniforms.uDamping.value = Math.pow(0.962, Math.min(2.0, dt * 60));

    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(writeRT);
    this.renderer.render(this.simScene, this.simCamera);
    this.renderer.setRenderTarget(prevTarget);

    this.rippleReadIdx = 1 - this.rippleReadIdx;
    this.waterMat.uniforms.uRippleTex.value = writeRT.texture;
    this.pendingDropStrength = 0;
  }

  renderPlanar(planeY, clipPlane, targetRT, texMatrix) {
    const cam = this.camera;
    const rc = this.reflCamera;

    rc.fov = cam.fov;
    rc.aspect = cam.aspect;
    rc.near = cam.near;
    rc.far = cam.far;
    rc.updateProjectionMatrix();

    // Зеркалим позицию и направление взгляда относительно planeY
    const pos = cam.position;
    rc.position.set(pos.x, 2 * planeY - pos.y, pos.z);

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    forward.y = -forward.y;
    const target = rc.position.clone().add(forward);

    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    up.y = -up.y;
    rc.up.copy(up);
    rc.lookAt(target);
    rc.updateMatrixWorld();

    texMatrix.copy(this.biasMatrix);
    texMatrix.multiply(rc.projectionMatrix);
    texMatrix.multiply(rc.matrixWorldInverse);

    const prevClips = this.renderer.clippingPlanes;
    this.renderer.clippingPlanes = [clipPlane];
    this.renderer.setRenderTarget(targetRT);
    this.renderer.clear();
    this.renderer.render(this.scene, rc);
    this.renderer.clippingPlanes = prevClips;
  }

  updateAndRenderPrepasses(dt, playerPos) {
    this.time += dt;
    this.waterMat.uniforms.uTime.value = this.time;
    this.waterMat.uniforms.uNear.value = this.camera.near;
    this.waterMat.uniforms.uFar.value = this.camera.far;

    this.stepRipples(dt, playerPos);

    const prevTarget = this.renderer.getRenderTarget();
    const wasWaterVis = this.waterMesh.visible;
    const wasFloorReflVis = this.floorReflMesh.visible;

    this.waterMesh.visible = false;
    this.floorReflMesh.visible = false;

    // 1) Рефракция + глубина
    this.renderer.setRenderTarget(this.refractionTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // 2) Планарное отражение воды (если камера выше поверхности)
    if (this.waterReflTarget && this.camera.position.y > this.waterY + 0.02) {
      this.renderPlanar(this.waterY, this.waterClipPlane, this.waterReflTarget, this.waterTexMatrix);
      this.waterMat.uniforms.uHasReflection.value = 1.0;
    } else {
      this.waterMat.uniforms.uHasReflection.value = 0.0;
    }

    // 3) Планарное отражение мокрых луж пола (только на High)
    if (this.floorReflTarget && this.camera.position.y > 0.05) {
      this.renderPlanar(0.0, this.floorClipPlane, this.floorReflTarget, this.floorTexMatrix);
    }

    this.waterMesh.visible = wasWaterVis;
    this.floorReflMesh.visible = wasFloorReflVis;
    this.renderer.setRenderTarget(prevTarget);
  }

  resize(preset, renderW, renderH) {
    this.initTargets(preset, renderW, renderH);
  }

  disposeTargets() {
    if (this.refractionTarget) this.refractionTarget.dispose();
    if (this.waterReflTarget) this.waterReflTarget.dispose();
    if (this.floorReflTarget) this.floorReflTarget.dispose();
    for (let i = 0; i < 2; i++) {
      if (this.rippleTargets[i]) this.rippleTargets[i].dispose();
      this.rippleTargets[i] = null;
    }
  }

  dispose() {
    this.disposeTargets();
    this.waterMesh?.geometry.dispose();
    this.waterMat?.dispose();
    this.floorReflMesh?.geometry.dispose();
    this.floorReflMat?.dispose();
    this.simGeo?.dispose();
    this.simMat?.dispose();
  }
}
