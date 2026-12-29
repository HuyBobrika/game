import * as THREE from 'three';
import { PLAYER } from '../config.js';

export class CameraRig {
  constructor(camera, yaw = 0) {
    this.camera = camera;
    this.targetYaw = yaw;
    this.targetPitch = 0;
    this.currentYaw = yaw;
    this.currentPitch = 0;

    this.bobPhase = 0;
    this.bobAmount = 0;
    this.crouchBlend = 0; // 0 = стоим, 1 = присели
    this.tiltRad = THREE.MathUtils.degToRad(PLAYER.crouchTiltDeg);
    this.time = 0;

    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  addLook(dx, dy, sensitivity = 1.0) {
    const scale = 0.0022 * sensitivity;
    this.targetYaw -= dx * scale;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - dy * scale,
      -Math.PI * 0.47,
      Math.PI * 0.47
    );
  }

  update(dt, { footPos, eyeHeight, speedNorm, isSprinting, isCrouching, smoothCamera, headBobbing }) {
    this.time += dt;

    // Независимая от FPS плавная камера (экспоненциальное сглаживание tau ≈ 0.12 с)
    if (smoothCamera) {
      const alpha = 1.0 - Math.exp(-dt / PLAYER.smoothCameraTau);
      this.currentYaw += (this.targetYaw - this.currentYaw) * alpha;
      this.currentPitch += (this.targetPitch - this.currentPitch) * alpha;
    } else {
      this.currentYaw = this.targetYaw;
      this.currentPitch = this.targetPitch;
    }

    // Плавный переход приседа (за 0.4 с)
    const targetCrouch = isCrouching ? 1 : 0;
    const rate = dt / PLAYER.crouchDuration;
    if (this.crouchBlend < targetCrouch) {
      this.crouchBlend = Math.min(targetCrouch, this.crouchBlend + rate);
    } else if (this.crouchBlend > targetCrouch) {
      this.crouchBlend = Math.max(targetCrouch, this.crouchBlend - rate);
    }
    const easedCrouch = this.crouchBlend * this.crouchBlend * (3 - 2 * this.crouchBlend);

    // Head bobbing
    const targetBob = headBobbing ? speedNorm * (isSprinting ? 1.0 : 0.58) : 0;
    this.bobAmount += (targetBob - this.bobAmount) * (1 - Math.exp(-dt * 10));
    const freq = isSprinting ? 11.2 : 7.4;
    if (speedNorm > 0.08) this.bobPhase += dt * freq;

    const bobY = Math.sin(this.bobPhase) * 0.048 * this.bobAmount;
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.022 * this.bobAmount;
    const bobRoll = Math.sin(this.bobPhase * 0.5) * (isSprinting ? 0.018 : 0.008) * this.bobAmount;

    // Завал камеры вбок на ~7° и лёгкое «ручное» покачивание в приседе
    const handSwayRoll = Math.sin(this.time * 1.45) * 0.012 * easedCrouch;
    const handSwayPitch = Math.cos(this.time * 1.05) * 0.008 * easedCrouch;
    const roll = this.tiltRad * easedCrouch + bobRoll + handSwayRoll;

    this.camera.position.set(footPos.x, footPos.y + eyeHeight + bobY, footPos.z);
    this.euler.set(this.currentPitch + handSwayPitch, this.currentYaw, roll, 'YXZ');
    this.camera.quaternion.setFromEuler(this.euler);

    // Лёгкое боковое смещение шага в локальных осях камеры
    if (Math.abs(bobX) > 1e-4) {
      const right = new THREE.Vector3(Math.cos(this.currentYaw), 0, -Math.sin(this.currentYaw));
      this.camera.position.addScaledVector(right, bobX);
    }
  }
}
