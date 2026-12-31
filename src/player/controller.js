import * as THREE from 'three';
import { PLAYER } from '../config.js';

export class PlayerController {
  constructor(scene, camera, collider, cameraRig, waterSystem, spawnPoint, shadowsEnabled = true) {
    this.scene = scene;
    this.camera = camera;
    this.collider = collider;
    this.cameraRig = cameraRig;
    this.waterSystem = waterSystem;

    this.footPos = new THREE.Vector3(spawnPoint.x, spawnPoint.y, spawnPoint.z);
    this.camPosY = spawnPoint.y;
    this.velocity = new THREE.Vector3();
    this.wantCrouch = false;
    this.isCrouching = false;
    this.noclip = false;
    this.eyeHeight = PLAYER.eyeStand;
    this.flashlightOn = false;
    this.waterDepth = 0;
    this.rippleTimer = 0;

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
    this._smoothFoot = new THREE.Vector3();
  }

  teleportTo(pt) {
    if (!pt) return;
    this.footPos.set(pt.x, pt.y, pt.z);
    this.camPosY = pt.y;
    this.velocity.set(0, 0, 0);
    if (typeof pt.yaw === 'number') {
      this.cameraRig.targetYaw = pt.yaw;
      this.cameraRig.currentYaw = pt.yaw;
      this.cameraRig.targetPitch = 0;
      this.cameraRig.currentPitch = 0;
    }
  }

  toggleNoclip() {
    this.noclip = !this.noclip;
    this.velocity.set(0, 0, 0);
    return this.noclip;
  }

  toggleCrouch() {
    this.wantCrouch = !this.wantCrouch;
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 4.2 : 0.0;
    return this.flashlightOn;
  }

  setShadowsEnabled(enabled) {
    this.flashlight.castShadow = enabled;
  }

  update(dt, input, settings) {
    const look = input.consumeLook();
    this.cameraRig.addLook(look.dx, look.dy, settings.sensitivity);

    const axes = input.getMoveAxes();

    if (this.noclip) {
      // Режим полёта сквозь стены (?debug=1)
      this.isCrouching = false;
      this.waterDepth = 0;
      const spd = input.isSprinting() ? PLAYER.noclipSpeed * 1.8 : PLAYER.noclipSpeed;
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(this.cameraRig.currentPitch, this.cameraRig.currentYaw, 0, 'YXZ')
      );
      this._fwd.set(0, 0, -1).applyQuaternion(q);
      this._right.set(1, 0, 0).applyQuaternion(q);
      this.footPos.addScaledVector(this._fwd, -axes.z * spd * dt);
      this.footPos.addScaledVector(this._right, axes.x * spd * dt);
      if (input.keys.has('KeyE') || input.keys.has('Space')) this.footPos.y += spd * 0.7 * dt;
      if (input.keys.has('KeyQ') || this.wantCrouch) this.footPos.y -= spd * 0.7 * dt;
      this.camPosY = this.footPos.y;
      this._smoothFoot.copy(this.footPos);

      this.cameraRig.update(dt, {
        footPos: this._smoothFoot,
        eyeHeight: this.eyeHeight,
        speedNorm: 0,
        isSprinting: false,
        isCrouching: false,
        smoothCamera: settings.smoothCamera,
        headBobbing: false,
      });
    } else {
      if (this.wantCrouch) {
        this.isCrouching = true;
      } else if (this.isCrouching && this.collider.canStand(this.footPos)) {
        this.isCrouching = false;
      }

      const targetHeight = this.isCrouching ? PLAYER.crouchHeight : PLAYER.standHeight;
      const targetEye = this.isCrouching ? PLAYER.eyeCrouch : PLAYER.eyeStand;
      this.eyeHeight += (targetEye - this.eyeHeight) * (1.0 - Math.exp(-dt * 9.0));

      this.waterDepth = this.collider.getWaterDepth(this.footPos.x, this.footPos.z, this.footPos.y);
      let waterSlow = 1.0;
      if (this.waterDepth > 0.72) waterSlow = 0.56;
      else if (this.waterDepth > 0.35) waterSlow = 0.68;
      else if (this.waterDepth > 0.08) waterSlow = 0.84;

      const isSprinting =
        input.isSprinting() &&
        !this.isCrouching &&
        axes.z < 0.05 &&
        Math.abs(axes.x) + Math.abs(axes.z) > 0.1;
      const baseSpeed = this.isCrouching
        ? PLAYER.crouchSpeed
        : isSprinting
          ? PLAYER.runSpeed
          : PLAYER.walkSpeed;
      const speed = baseSpeed * waterSlow;

      const yaw = this.cameraRig.currentYaw;
      this._fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      this._right.set(Math.cos(yaw), 0, -Math.sin(yaw));
      this._moveDir
        .set(0, 0, 0)
        .addScaledVector(this._fwd, -axes.z)
        .addScaledVector(this._right, axes.x);

      const accel = 1.0 - Math.exp(-dt * 12.0);
      this.velocity.x += (this._moveDir.x * speed - this.velocity.x) * accel;
      this.velocity.z += (this._moveDir.z * speed - this.velocity.z) * accel;
      this.velocity.y -= PLAYER.gravity * dt;

      this.collider.moveAndSlide(this.footPos, this.velocity, dt, targetHeight, PLAYER.radius, PLAYER.stepHeight);

      this.camPosY += (this.footPos.y - this.camPosY) * (1.0 - Math.exp(-dt * 14.0));
      this._smoothFoot.set(this.footPos.x, this.camPosY, this.footPos.z);

      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const speedNorm = THREE.MathUtils.clamp(horizSpeed / PLAYER.runSpeed, 0, 1);

      if (this.waterDepth > 0.03 && horizSpeed > 0.25) {
        this.rippleTimer -= dt;
        if (this.rippleTimer <= 0) {
          const strength = isSprinting ? 0.30 : this.isCrouching ? 0.11 : 0.20;
          this.waterSystem.addRipple(this.footPos.x, this.footPos.z, strength, isSprinting ? 0.50 : 0.38);
          this.rippleTimer = isSprinting ? 0.16 : 0.28;
        }
      }

      this.cameraRig.update(dt, {
        footPos: this._smoothFoot,
        eyeHeight: this.eyeHeight,
        speedNorm,
        isSprinting,
        isCrouching: this.isCrouching,
        smoothCamera: settings.smoothCamera,
        headBobbing: settings.headBobbing,
      });
    }

    // Запаздывающий фонарик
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
