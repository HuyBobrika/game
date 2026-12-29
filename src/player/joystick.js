/**
 * Мультитач-джойстик на Pointer Events (работает независимо от поворота камеры и кнопок).
 */
export class Joystick {
  constructor(zoneEl, knobEl) {
    this.zoneEl = zoneEl;
    this.knobEl = knobEl;
    this.pointerId = null;
    this.originX = 0;
    this.originY = 0;
    this.maxRadius = 48;
    this.x = 0; // -1..1 (вправо +)
    this.y = 0; // -1..1 (вперёд -)

    this._onDown = this._handleDown.bind(this);
    this._onMove = this._handleMove.bind(this);
    this._onUp = this._handleUp.bind(this);

    this.zoneEl.addEventListener('pointerdown', this._onDown);
    this.zoneEl.addEventListener('pointermove', this._onMove);
    this.zoneEl.addEventListener('pointerup', this._onUp);
    this.zoneEl.addEventListener('pointercancel', this._onUp);
  }

  _handleDown(e) {
    if (this.pointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();
    this.pointerId = e.pointerId;
    try { this.zoneEl.setPointerCapture(e.pointerId); } catch {}

    const rect = this.zoneEl.getBoundingClientRect();
    this.originX = rect.left + rect.width * 0.5;
    this.originY = rect.top + rect.height * 0.5;
    this.maxRadius = Math.min(rect.width, rect.height) * 0.34;
    this._update(e.clientX, e.clientY);
  }

  _handleMove(e) {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    this._update(e.clientX, e.clientY);
  }

  _handleUp(e) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.x = 0;
    this.y = 0;
    this.knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  _update(clientX, clientY) {
    let dx = clientX - this.originX;
    let dy = clientY - this.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > this.maxRadius) {
      const k = this.maxRadius / dist;
      dx *= k;
      dy *= k;
    }
    this.x = dx / Math.max(1, this.maxRadius);
    this.y = dy / Math.max(1, this.maxRadius);
    this.knobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
  }

  reset() {
    this.pointerId = null;
    this.x = 0;
    this.y = 0;
    this.knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  dispose() {
    this.zoneEl.removeEventListener('pointerdown', this._onDown);
    this.zoneEl.removeEventListener('pointermove', this._onMove);
    this.zoneEl.removeEventListener('pointerup', this._onUp);
    this.zoneEl.removeEventListener('pointercancel', this._onUp);
  }
}
