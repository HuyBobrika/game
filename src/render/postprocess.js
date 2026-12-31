import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  VignetteEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  SMAAPreset,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { showWarning } from '../core/errorOverlay.js';

export class PostPipeline {
  constructor(renderer, scene, camera, width, height, preset) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = width;
    this.height = height;
    this.composer = null;
    this.n8aoPass = null;
    this.rebuild(preset, width, height);
  }

  rebuild(preset, width = this.width, height = this.height) {
    this.dispose();
    this.width = width;
    this.height = height;
    this.preset = preset;

    const composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    composer.setSize(width, height, false);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    if (preset.aoEnabled) {
      try {
        const aoPass = new N8AOPostPass(this.scene, this.camera, width, height);
        aoPass.configuration.gammaCorrection = false;
        aoPass.configuration.halfRes = preset.aoHalfRes;
        aoPass.configuration.aoRadius = 1.2;
        aoPass.configuration.distanceFalloff = 0.9;
        aoPass.configuration.intensity = preset.aoIntensity ?? 1.85;
        aoPass.configuration.aoSamples = preset.aoSamples;
        aoPass.configuration.denoiseSamples = preset.denoiseSamples;
        aoPass.configuration.color = new THREE.Color(0x0b1d22);
        composer.addPass(aoPass);
        this.n8aoPass = aoPass;
      } catch (err) {
        showWarning('N8AO отключён (fallback)', err);
        this.n8aoPass = null;
      }
    }

    const effects = [];

    if (preset.bloomEnabled) {
      effects.push(
        new BloomEffect({
          mipmapBlur: true,
          luminanceThreshold: 1.02,
          luminanceSmoothing: 0.28,
          intensity: preset.bloomIntensity ?? 0.34,
          radius: 0.65,
        })
      );
    }

    effects.push(
      new VignetteEffect({
        offset: 0.36,
        darkness: 0.28,
      })
    );

    effects.push(
      new ToneMappingEffect({
        mode: ToneMappingMode.AGX,
      })
    );

    if (preset.smaaEnabled) {
      effects.push(
        new SMAAEffect({
          preset: SMAAPreset.MEDIUM,
        })
      );
    }

    const fxPass = new EffectPass(this.camera, ...effects);
    composer.addPass(fxPass);

    this.composer = composer;
  }

  setSize(width, height) {
    this.width = width;
    this.height = height;
    if (this.composer) {
      this.composer.setSize(width, height, false);
    }
  }

  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.n8aoPass = null;
    }
  }
}
