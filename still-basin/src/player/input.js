import { Joystick } from './joystick.js';

export class InputManager {
  constructor(canvas, joystickZone, joystickKnob, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.joystick = new Joystick(joystickZone, joystickKnob);

    this.keys = new Set();
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.lookPointerId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;
    this.enabled = false;
    this.pointerLocked = false;

    this.touchCrouch = false;
    this.touchSprint = false;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onPointerLockChange = this._handlePointerLockChange.bind(this);
    this._onTouchLookDown = this._handleTouchLookDown.bind(this);
    this._onTouchLookMove = this._handleTouchLookMove.bind(this);
    this._onTouchLookUp = this._handleTouchLookUp.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);

    this.canvas.addEventListener('pointerdown', this._onTouchLookDown);
    this.canvas.addEventListener('pointermove', this._onTouchLookMove);
    this.canvas.addEventListener('pointerup', this._onTouchLookUp);
    this.canvas.addEventListener('pointercancel', this._onTouchLookUp);
  }

  requestPointerLock() {
    if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
    try {
      this.canvas.requestPointerLock?.();
    } catch {}
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch {}
  }

  _handlePointerLockChange() {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  }

  _handleKeyDown(e) {
    if (e.repeat && ['KeyC', 'KeyF', 'KeyH', 'Escape'].includes(e.code)) return;
    this.keys.add(e.code);

    if (e.code === 'KeyF' && this.enabled) this.callbacks.onToggleFlashlight?.();
    if (e.code === 'KeyC' && this.enabled) this.callbacks.onToggleCrouch?.();
    if (e.code === 'KeyH') this.callbacks.onToggleUI?.();
    if (e.code === 'Escape' && this.enabled) this.callbacks.onTogglePause?.();
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  _handleMouseMove(e) {
    if (!this.enabled || !this.pointerLocked) return;
    this.lookDeltaX += e.movementX || 0;
    this.lookDeltaY += e.movementY || 0;
  }

  _handleTouchLookDown(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      if (!this.pointerLocked) this.requestPointerLock();
      return;
    }
    if (this.lookPointerId !== null) return;
    e.preventDefault();
    this.lookPointerId = e.pointerId;
    this.lastLookX = e.clientX;
    this.lastLookY = e.clientY;
    try { this.canvas.setPointerCapture(e.pointerId); } catch {}
  }

  _handleTouchLookMove(e) {
    if (!this.enabled || e.pointerId !== this.lookPointerId) return;
    e.preventDefault();
    this.lookDeltaX += (e.clientX - this.lastLookX) * 1.45;
    this.lookDeltaY += (e.clientY - this.lastLookY) * 1.45;
    this.lastLookX = e.clientX;
    this.lastLookY = e.clientY;
  }

  _handleTouchLookUp(e) {
    if (e.pointerId !== this.lookPointerId) return;
    this.lookPointerId = null;
  }

  getMoveAxes() {
    let x = this.joystick.x;
    let z = this.joystick.y; // -1 вперёд, +1 назад
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }

  isSprinting() {
    return this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  consumeLook() {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  reset() {
    this.keys.clear();
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.lookPointerId = null;
    this.joystick.reset();
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    this.canvas.removeEventListener('pointerdown', this._onTouchLookDown);
    this.canvas.removeEventListener('pointermove', this._onTouchLookMove);
    this.canvas.removeEventListener('pointerup', this._onTouchLookUp);
    this.canvas.removeEventListener('pointercancel', this._onTouchLookUp);
    this.joystick.dispose();
  }
}
