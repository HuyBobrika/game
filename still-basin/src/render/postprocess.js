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

    // multisampling: 0 критически важен для Adreno 725 и N8AO
    const composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    composer.setPixelRatio(1);
    composer.setSize(width, height, false);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    if (preset.aoEnabled) {
      try {
        const aoPass = new N8AOPostPass(this.scene, this.camera, width, height);
        aoPass.configuration.gammaCorrection = false;
        aoPass.configuration.halfRes = preset.aoHalfRes;
        aoPass.configuration.aoRadius = 1.15;
        aoPass.configuration.distanceFalloff = 0.85;
        aoPass.configuration.intensity = 1.85;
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
          luminanceThreshold: 1.05,
          luminanceSmoothing: 0.25,
          intensity: 0.34,
          radius: 0.62,
        })
      );
    }

    effects.push(
      new VignetteEffect({
        offset: 0.34,
        darkness: 0.30,
      })
    );

    // AgX даёт мягкие «плёночные» пересветы световых колодцев и чистую бирюзу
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
