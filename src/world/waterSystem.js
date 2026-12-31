import * as THREE from 'three';
import { FULLSCREEN_VERT, RIPPLE_SIM_FRAG } from '../render/shaders/rippleShader.js';
import {
  WATER_VERT,
  WATER_FRAG,
  FLOOR_REFL_VERT,
  FLOOR_REFL_FRAG,
} from '../render/shaders/waterShader.js';

const RIPPLE_WORLD_SIZE = 10.0;

export class WaterSystem {
  constructor(renderer, scene, camera, materials, world, preset, renderW, renderH) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.materials = materials;
    this.world = world;
    this.preset = preset;

    this.time = 0;
    this.activeWaterY = -0.14;
    this.activeFloorY = 0.0;

    this.reflCamera = new THREE.PerspectiveCamera();
    this.waterTexMatrix = new THREE.Matrix4();
    this.floorTexMatrix = new THREE.Matrix4();
    this.biasMatrix = new THREE.Matrix4().set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );

    this.waterClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.14);
    this.floorClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.005);

    this.rippleCenter = new THREE.Vector2(0, 0);
    this.pendingDropPos = new THREE.Vector2(-10, -10);
    this.pendingDropStrength = 0;
    this.pendingDropRadius = 0.05;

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
    this.rippleType = renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.waterMeshes = [];     // [{ mesh, mat, roomId, waterY, cx, cz }]
    this.floorReflMeshes = []; // [{ mesh, roomId, y }]

    this.initTargets(preset, renderW, renderH);
    this.createRoomWaterMeshes();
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

    this.waterReflTarget = preset.waterReflection
      ? new THREE.WebGLRenderTarget(preset.waterReflectionSize, preset.waterReflectionSize, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          type: THREE.HalfFloatType,
        })
      : null;

    this.floorReflTarget = preset.floorReflection
      ? new THREE.WebGLRenderTarget(preset.floorReflectionSize, preset.floorReflectionSize, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          type: THREE.HalfFloatType,
        })
      : null;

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

    for (const wm of this.waterMeshes) {
      wm.mat.uniforms.uRefractionTex.value = this.refractionTarget.texture;
      wm.mat.uniforms.uDepthTex.value = this.refractionTarget.depthTexture;
      wm.mat.uniforms.uReflectionTex.value = this.waterReflTarget ? this.waterReflTarget.texture : this.refractionTarget.texture;
      wm.mat.uniforms.uHasReflection.value = this.waterReflTarget ? 1.0 : 0.0;
      wm.mat.uniforms.uRippleTexel.value = 1 / rSize;
    }

    if (this.floorReflMat) {
      this.floorReflMat.uniforms.uReflectionTex.value = this.floorReflTarget
        ? this.floorReflTarget.texture
        : this.refractionTarget.texture;
    }
  }

  createRoomWaterMeshes() {
    this.floorReflMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_REFL_VERT,
      fragmentShader: FLOOR_REFL_FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uTextureMatrix: { value: this.floorTexMatrix },
        uReflectionTex: { value: this.floorReflTarget ? this.floorReflTarget.texture : this.refractionTarget.texture },
        uPuddleMask: { value: this.materials.puddleMask },
      },
    });

    for (const [roomId, entry] of this.world.roomEntries) {
      const def = entry.def;
      const fogColor = new THREE.Color(def.light?.fogColor ?? 0xd7ecef);
      const fogDensity = def.light?.fogDensity ?? 0.017;

      // Позиции условных бликов над комнатой
      const lx0 = new THREE.Vector3(def.cx - def.w * 0.25, def.cy + def.h, def.cz - def.l * 0.25);
      const lx1 = new THREE.Vector3(def.cx + def.w * 0.25, def.cy + def.h, def.cz - def.l * 0.25);
      const lx2 = new THREE.Vector3(def.cx - def.w * 0.25, def.cy + def.h, def.cz + def.l * 0.25);
      const lx3 = new THREE.Vector3(def.cx + def.w * 0.25, def.cy + def.h, def.cz + def.l * 0.25);
      const lx4 = new THREE.Vector3(def.cx, def.cy + def.h, def.cz);

      for (const wa of entry.waterAreas) {
        const mat = new THREE.ShaderMaterial({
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
            uShallowColor: { value: new THREE.Color(wa.shallowColor) },
            uDeepColor: { value: new THREE.Color(wa.deepColor) },
            uFogColor: { value: fogColor.clone() },
            uFogDensity: { value: fogDensity },
            uLightPos0: { value: lx0 },
            uLightPos1: { value: lx1 },
            uLightPos2: { value: lx2 },
            uLightPos3: { value: lx3 },
            uLightPos4: { value: lx4 },
          },
        });

        const g = new THREE.PlaneGeometry(wa.x1 - wa.x0, wa.z1 - wa.z0, 1, 1);
        g.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(g, mat);
        const cx = (wa.x0 + wa.x1) * 0.5;
        const cz = (wa.z0 + wa.z1) * 0.5;
        mesh.position.set(cx, wa.waterY, cz);
        mesh.renderOrder = 2;
        this.scene.add(mesh);
        this.waterMeshes.push({ mesh, mat, roomId, waterY: wa.waterY, cx, cz });
      }

      for (const s of entry.wetFloorSlabs) {
        const g = new THREE.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0, 1, 1);
        g.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(g, this.floorReflMat);
        mesh.position.set((s.x0 + s.x1) * 0.5, s.y + 0.005, (s.z0 + s.z1) * 0.5);
        mesh.renderOrder = 1;
        this.scene.add(mesh);
        this.floorReflMeshes.push({ mesh, roomId, y: s.y });
      }
    }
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
    this.pendingDropStrength = 0;
    return writeRT.texture;
  }

  renderPlanar(planeY, clipPlane, targetRT, texMatrix) {
    const cam = this.camera;
    const rc = this.reflCamera;

    rc.fov = cam.fov;
    rc.aspect = cam.aspect;
    rc.near = cam.near;
    rc.far = cam.far;
    rc.updateProjectionMatrix();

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
    const vis = this.world.visibleRoomIds;

    // 1. Обновляем видимость воды и ищем ближайший уровень воды для отражений
    let anyVisibleWater = false;
    let nearestDist = Infinity;
    let nearestWaterY = this.activeWaterY;

    for (const wm of this.waterMeshes) {
      const show = vis.has(wm.roomId);
      wm.mesh.visible = show;
      if (show) {
        anyVisibleWater = true;
        const d = Math.hypot(wm.cx - playerPos.x, wm.cz - playerPos.z) + Math.abs(wm.waterY - playerPos.y) * 2.5;
        if (d < nearestDist) {
          nearestDist = d;
          nearestWaterY = wm.waterY;
        }
      }
    }
    this.activeWaterY = nearestWaterY;
    this.waterClipPlane.constant = -nearestWaterY + 0.01;

    // Видимость отражающих луж пола (только на High и для текущей комнаты!)
    const curRoom = this.world.getRoomDef(this.world.currentRoomId);
    this.activeFloorY = curRoom ? curRoom.cy : 0;
    this.floorClipPlane.constant = -this.activeFloorY - 0.005;

    let anyVisibleFloorRefl = false;
    for (const fm of this.floorReflMeshes) {
      const show = !!this.floorReflTarget && fm.roomId === this.world.currentRoomId && Math.abs(fm.y - this.activeFloorY) < 0.05;
      fm.mesh.visible = show;
      if (show) anyVisibleFloorRefl = true;
    }

    const prevTarget = this.renderer.getRenderTarget();

    // Прячем воду и отражения пола на время предпроходов
    for (const wm of this.waterMeshes) wm.mesh.visible = false;
    for (const fm of this.floorReflMeshes) fm.mesh.visible = false;

    if (anyVisibleWater) {
      const rippleTex = this.stepRipples(dt, playerPos);

      // Рефракция + глубина
      this.renderer.setRenderTarget(this.refractionTarget);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);

      // Планарное отражение ближайшего уровня воды
      let hasRefl = false;
      if (this.waterReflTarget && this.camera.position.y > nearestWaterY + 0.02) {
        this.renderPlanar(nearestWaterY, this.waterClipPlane, this.waterReflTarget, this.waterTexMatrix);
        hasRefl = true;
      }

      for (const wm of this.waterMeshes) {
        if (!vis.has(wm.roomId)) continue;
        wm.mesh.visible = true;
        wm.mat.uniforms.uTime.value = this.time;
        wm.mat.uniforms.uNear.value = this.camera.near;
        wm.mat.uniforms.uFar.value = this.camera.far;
        wm.mat.uniforms.uRippleTex.value = rippleTex;
        // Отражение применяем только к воде на том же этаже, что и плоскость отражения
        const samePlane = hasRefl && Math.abs(wm.waterY - nearestWaterY) < 0.08;
        wm.mat.uniforms.uHasReflection.value = samePlane ? 1.0 : 0.0;
      }
    }

    if (anyVisibleFloorRefl && this.floorReflTarget && this.camera.position.y > this.activeFloorY + 0.05) {
      this.renderPlanar(this.activeFloorY, this.floorClipPlane, this.floorReflTarget, this.floorTexMatrix);
      for (const fm of this.floorReflMeshes) {
        if (fm.roomId === this.world.currentRoomId && Math.abs(fm.y - this.activeFloorY) < 0.05) {
          fm.mesh.visible = true;
        }
      }
    }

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
    for (const wm of this.waterMeshes) {
      wm.mesh.geometry.dispose();
      wm.mat.dispose();
    }
    this.waterMeshes = [];
    for (const fm of this.floorReflMeshes) {
      fm.mesh.geometry.dispose();
    }
    this.floorReflMeshes = [];
    this.floorReflMat?.dispose();
    this.simGeo?.dispose();
    this.simMat?.dispose();
  }
}
