import * as THREE from 'three';
import { HALL, PLAYER } from '../config.js';

export class PlayerController {
  constructor(scene, camera, collider, cameraRig, waterSystem, shadowsEnabled = true) {
    this.scene = scene;
    this.camera = camera;
    this.collider = collider;
    this.cameraRig = cameraRig;
    this.waterSystem = waterSystem;

    this.footPos = new THREE.Vector3(HALL.spawn.x, HALL.spawn.y, HALL.spawn.z);
    this.velocity = new THREE.Vector3();
    this.wantCrouch = false;
    this.isCrouching = false;
    this.eyeHeight = PLAYER.eyeStand;
    this.flashlightOn = false;
    this.waterDepth = 0;
    this.rippleTimer = 0;

    // Тусклый фонарик с мягкими краями и лёгким запаздыванием
    this.flashTarget = new THREE.Object3D();
    this.flashlight = new THREE.SpotLight(0xfff4df, 0, 14.0, Math.PI * 0.23, 0.72, 1.5);
    this.flashlight.castShadow = shadowsEnabled;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.camera.near = 0.2;
    this.flashlight.shadow.camera.far = 14.0;
    this.flashlight.shadow.bias = -0.001;
    this.flashlight.target = this.flashTarget;

    this.flashPos = this.camera.position.clone();
    this.flashLook = new THREE.Vector3(0, 0, -5);
    scene.add(this.flashlight);
    scene.add(this.flashTarget);

    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._camPosGoal = new THREE.Vector3();
  }

  toggleCrouch() {
    this.wantCrouch = !this.wantCrouch;
  }

  setCrouch(val) {
    this.wantCrouch = !!val;
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 3.8 : 0.0;
    return this.flashlightOn;
  }

  setShadowsEnabled(enabled) {
    this.flashlight.castShadow = enabled;
  }

  update(dt, input, settings) {
    // 1. Ввод взгляда
    const look = input.consumeLook();
    this.cameraRig.addLook(look.dx, look.dy, settings.sensitivity);

    // 2. Присед (под низким потолком встать нельзя)
    if (this.wantCrouch) {
      this.isCrouching = true;
    } else if (this.isCrouching) {
      if (this.collider.canStand(this.footPos)) {
        this.isCrouching = false;
      }
    }

    const targetHeight = this.isCrouching ? PLAYER.crouchHeight : PLAYER.standHeight;
    const targetEye = this.isCrouching ? PLAYER.eyeCrouch : PLAYER.eyeStand;
    const eyeAlpha = 1.0 - Math.exp(-dt * 9.0);
    this.eyeHeight += (targetEye - this.eyeHeight) * eyeAlpha;

    // 3. Глубина воды и замедление движения
    this.waterDepth = this.collider.getWaterDepth(this.footPos.x, this.footPos.z, this.footPos.y);
    let waterSlow = 1.0;
    if (this.waterDepth > 0.72) waterSlow = 0.56;
    else if (this.waterDepth > 0.35) waterSlow = 0.68;
    else if (this.waterDepth > 0.08) waterSlow = 0.84;

    // 4. Движение по XZ относительно текущего поворота камеры
    const axes = input.getMoveAxes();
    const isSprinting = input.isSprinting() && !this.isCrouching && axes.z < 0.05 && (Math.abs(axes.x) + Math.abs(axes.z) > 0.1);
    const baseSpeed = this.isCrouching ? PLAYER.crouchSpeed : (isSprinting ? PLAYER.runSpeed : PLAYER.walkSpeed);
    const speed = baseSpeed * waterSlow;

    const yaw = this.cameraRig.currentYaw;
    this._fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this._right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this._moveDir.set(0, 0, 0)
      .addScaledVector(this._fwd, -axes.z)
      .addScaledVector(this._right, axes.x);

    const accel = 1.0 - Math.exp(-dt * 12.0);
    this.velocity.x += (this._moveDir.x * speed - this.velocity.x) * accel;
    this.velocity.z += (this._moveDir.z * speed - this.velocity.z) * accel;
    this.velocity.y -= PLAYER.gravity * dt;

    // Перемещение + BVH коллизия
    this.footPos.x += this.velocity.x * dt;
    this.footPos.z += this.velocity.z * dt;
    this.footPos.y += this.velocity.y * dt;

    const res = this.collider.resolveCapsule(this.footPos, targetHeight, PLAYER.radius, PLAYER.stepHeight);
    if (res.hitGround && this.velocity.y < 0) {
      this.velocity.y = 0;
    }

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const speedNorm = THREE.MathUtils.clamp(horizSpeed / PLAYER.runSpeed, 0, 1);

    // 5. Круги на воде при ходьбе в бассейне/канале
    if (this.waterDepth > 0.03 && horizSpeed > 0.25) {
      this.rippleTimer -= dt;
      if (this.rippleTimer <= 0) {
        const strength = isSprinting ? 0.30 : (this.isCrouching ? 0.11 : 0.20);
        this.waterSystem.addRipple(this.footPos.x, this.footPos.z, strength, isSprinting ? 0.50 : 0.38);
        this.rippleTimer = isSprinting ? 0.16 : 0.28;
      }
    }

    // 6. Обновление камеры
    this.cameraRig.update(dt, {
      footPos: this.footPos,
      eyeHeight: this.eyeHeight,
      speedNorm,
      isSprinting,
      isCrouching: this.isCrouching,
      smoothCamera: settings.smoothCamera,
      headBobbing: settings.headBobbing,
    });

    // 7. Запаздывающий фонарик
    const fAlpha = 1.0 - Math.exp(-dt * 11.0);
    this._camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this._camPosGoal.copy(this.camera.position).addScaledVector(this._right, 0.14);
    this._camPosGoal.y -= 0.12;
    this.flashPos.lerp(this._camPosGoal, fAlpha);
    this.flashlight.position.copy(this.flashPos);

    const lookGoal = this._moveDir.copy(this.camera.position).addScaledVector(this._camFwd, 6.0);
    this.flashLook.lerp(lookGoal, fAlpha * 0.88);
    this.flashTarget.position.copy(this.flashLook);
    this.flashTarget.updateMatrixWorld();
  }

  dispose() {
    this.scene.remove(this.flashlight);
    this.scene.remove(this.flashTarget);
    this.flashlight.dispose();
  }
}
