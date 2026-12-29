export class HudController {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.hudEl = document.getElementById('hud');
    this.btnShowUI = document.getElementById('btn-show-ui');
    this.btnHideUI = document.getElementById('btn-hide-ui');
    this.btnFullscreen = document.getElementById('btn-fullscreen');
    this.btnPause = document.getElementById('btn-pause');
    this.btnFlashlight = document.getElementById('btn-flashlight');
    this.btnCrouch = document.getElementById('btn-crouch');
    this.btnSprint = document.getElementById('btn-sprint');
    this.underwaterTint = document.getElementById('underwater-tint');
    this.statsEl = document.getElementById('hud-stats');

    this.uiHidden = false;
    this.bind();
  }

  bind() {
    this.btnHideUI?.addEventListener('click', (e) => { e.stopPropagation(); this.toggleUI(true); });
    this.btnShowUI?.addEventListener('click', (e) => { e.stopPropagation(); this.toggleUI(false); });
    this.btnPause?.addEventListener('click', (e) => { e.stopPropagation(); this.callbacks.onPause?.(); });
    this.btnFullscreen?.addEventListener('click', (e) => { e.stopPropagation(); this.toggleFullscreen(); });

    this.btnFlashlight?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const on = this.callbacks.onToggleFlashlight?.();
      this.setFlashlightState(!!on);
    });

    this.btnCrouch?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const active = this.callbacks.onToggleCrouch?.();
      this.setCrouchState(!!active);
    });

    this.btnSprint?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const active = this.callbacks.onToggleSprint?.();
      this.setSprintState(!!active);
    });
  }

  toggleUI(forceHidden) {
    this.uiHidden = typeof forceHidden === 'boolean' ? forceHidden : !this.uiHidden;
    this.hudEl?.classList.toggle('hidden-ui', this.uiHidden);
    if (this.btnShowUI) this.btnShowUI.hidden = !this.uiHidden;
  }

  setFlashlightState(on) {
    this.btnFlashlight?.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  setCrouchState(on) {
    this.btnCrouch?.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  setSprintState(on) {
    this.btnSprint?.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  setUnderwater(active) {
    this.underwaterTint?.classList.toggle('active', active);
  }

  setStats(text) {
    if (!this.statsEl) return;
    this.statsEl.hidden = !text;
    this.statsEl.textContent = text;
  }

  async toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        const el = document.documentElement;
        await (el.requestFullscreen?.() || el.webkitRequestFullscreen?.());
        try { await screen.orientation?.lock?.('landscape'); } catch {}
      } else {
        await (document.exitFullscreen?.() || document.webkitExitFullscreen?.());
      }
    } catch {}
  }
}
