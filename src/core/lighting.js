import * as THREE from 'three';

/**
 * Плавно переводит глобальный свет, туман и фон между комнатами,
 * не ломая атмосферу резкими скачками при пересечении порога.
 */
export class LightingRig {
  constructor(scene, initialDef, shadowsEnabled = true, shadowMapSize = 1024) {
    this.scene = scene;
    const l = initialDef.light || {};

    this.dryFogColor = new THREE.Color(l.fogColor ?? 0xd7ecef);
    this.wetFogColor = new THREE.Color(0x166d78);
    this.targetFogColor = this.dryFogColor.clone();
    this.dryFogDensity = l.fogDensity ?? 0.017;
    this.targetFogDensity = this.dryFogDensity;

    this.scene.background = this.dryFogColor.clone();
    this.scene.fog = new THREE.FogExp2(this.dryFogColor, this.dryFogDensity);

    this.hemi = new THREE.HemisphereLight(l.hemiSky ?? 0xeef9fb, l.hemiGround ?? 0x2c868f, l.hemiInt ?? 0.95);
    scene.add(this.hemi);

    this.targetHemiSky = new THREE.Color(l.hemiSky ?? 0xeef9fb);
    this.targetHemiGround = new THREE.Color(l.hemiGround ?? 0x2c868f);
    this.targetHemiInt = l.hemiInt ?? 0.95;

    this.sun = new THREE.DirectionalLight(l.sunColor ?? 0xf6fcff, l.sunInt ?? 1.35);
    this.sun.position.set(4, 18, 5);
    this.sun.castShadow = shadowsEnabled;
    this.sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 48;
    const sc = 16;
    this.sun.shadow.camera.left = -sc;
    this.sun.shadow.camera.right = sc;
    this.sun.shadow.camera.top = sc;
    this.sun.shadow.camera.bottom = -sc;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.targetSunColor = new THREE.Color(l.sunColor ?? 0xf6fcff);
    this.targetSunInt = l.sunInt ?? 1.35;
  }

  setTargetRoom(def, instant = false) {
    if (!def || !def.light) return;
    const l = def.light;
    this.targetFogColor.setHex(l.fogColor ?? 0xd7ecef);
    this.targetFogDensity = l.fogDensity ?? 0.017;
    this.targetHemiSky.setHex(l.hemiSky ?? 0xeef9fb);
    this.targetHemiGround.setHex(l.hemiGround ?? 0x2c868f);
    this.targetHemiInt = l.hemiInt ?? 0.9;
    this.targetSunColor.setHex(l.sunColor ?? 0xf6fcff);
    this.targetSunInt = l.sunInt ?? 1.0;

    // Держим карту теней над текущей комнатой
    this.sun.target.position.set(def.cx, def.cy, def.cz);
    this.sun.position.set(def.cx + 3.5, def.cy + def.h + 9.0, def.cz + 4.5);

    if (instant) {
      this.dryFogColor.copy(this.targetFogColor);
      this.dryFogDensity = this.targetFogDensity;
      this.hemi.color.copy(this.targetHemiSky);
      this.hemi.groundColor.copy(this.targetHemiGround);
      this.hemi.intensity = this.targetHemiInt;
      this.sun.color.copy(this.targetSunColor);
      this.sun.intensity = this.targetSunInt;
    }
  }

  applyShadowPreset(enabled, mapSize) {
    this.sun.castShadow = enabled;
    if (this.sun.shadow.mapSize.x !== mapSize) {
      this.sun.shadow.mapSize.set(mapSize, mapSize);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }

  update(dt, underwater) {
    const a = 1.0 - Math.exp(-dt * 2.8);
    this.dryFogColor.lerp(this.targetFogColor, a);
    this.dryFogDensity += (this.targetFogDensity - this.dryFogDensity) * a;
    this.hemi.color.lerp(this.targetHemiSky, a);
    this.hemi.groundColor.lerp(this.targetHemiGround, a);
    this.hemi.intensity += (this.targetHemiInt - this.hemi.intensity) * a;
    this.sun.color.lerp(this.targetSunColor, a);
    this.sun.intensity += (this.targetSunInt - this.sun.intensity) * a;

    this.scene.fog.color.copy(underwater ? this.wetFogColor : this.dryFogColor);
    this.scene.fog.density = underwater ? 0.34 : this.dryFogDensity;
    this.scene.background.copy(this.scene.fog.color);
  }
}
