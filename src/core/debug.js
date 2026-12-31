/**
 * Режим отладки (?debug=1): FPS, разрешение, комната/этаж, статус валидатора,
 * телепорт по номеру комнаты и полёт сквозь стены (Noclip / клавиша V).
 */
export class DebugPanel {
  constructor(world, callbacks) {
    this.world = world;
    this.callbacks = callbacks;
    this.root = document.getElementById('debug-panel');
    this.statsEl = document.getElementById('debug-stats');
    this.selRoom = document.getElementById('debug-room-select');
    this.btnTp = document.getElementById('debug-tp-btn');
    this.btnNoclip = document.getElementById('debug-noclip-btn');

    this.enabled = new URLSearchParams(window.location.search).get('debug') === '1';
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.fps = 0;

    if (!this.enabled || !this.root) return;
    this.root.hidden = false;

    for (const r of world.getRoomList()) {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = `${r.id} · F${r.floor} · ${r.name}`;
      this.selRoom.appendChild(opt);
    }

    this.btnTp?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTeleport?.(this.selRoom.value);
    });

    this.btnNoclip?.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = this.callbacks.onToggleNoclip?.();
      this.setNoclipState(!!on);
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat) {
        const on = this.callbacks.onToggleNoclip?.();
        this.setNoclipState(!!on);
      }
    });
  }

  setNoclipState(on) {
    if (!this.btnNoclip) return;
    this.btnNoclip.textContent = on ? 'Полёт: ВКЛ' : 'Полёт: ВЫКЛ';
    this.btnNoclip.classList.toggle('active', on);
  }

  tick(dt, info) {
    if (!this.enabled || !this.statsEl) return;
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime < 0.35) return;

    this.fps = Math.round(this.fpsFrames / this.fpsTime);
    this.fpsFrames = 0;
    this.fpsTime = 0;

    const v = this.world.validation;
    const vText = v.ok ? `OK ${v.reachableCount}/${v.roomCount}` : `ERR:${v.errors.length}`;
    const p = info.pos;
    this.statsEl.textContent =
      `FPS ${this.fps} | ${info.quality} ${info.renderW}x${info.renderH} | Карта: ${vText}\n` +
      `${info.roomId} (F${info.floor}) ${info.roomName}\n` +
      `XYZ ${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)} | вода ${info.waterDepth.toFixed(2)}м`;
  }
}
