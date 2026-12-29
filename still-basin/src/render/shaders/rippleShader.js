export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Ping-pong симуляция волнового уравнения (высота h в R, скорость/пред. высота в G)
export const RIPPLE_SIM_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uHeightMap;
uniform vec2 uTexel;
uniform vec2 uUvShift;     // смещение сетки при движении игрока
uniform vec2 uDropPos;     // UV точки импульса (-10 если нет)
uniform float uDropRadius;
uniform float uDropStrength;
uniform float uDamping;

varying vec2 vUv;

void main() {
  vec2 prevUv = vUv + uUvShift;
  if (prevUv.x < 0.0 || prevUv.x > 1.0 || prevUv.y < 0.0 || prevUv.y > 1.0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec2 state = texture2D(uHeightMap, prevUv).rg;
  float h = state.r;
  float prevH = state.g;

  float l = texture2D(uHeightMap, prevUv + vec2(-uTexel.x, 0.0)).r;
  float r = texture2D(uHeightMap, prevUv + vec2( uTexel.x, 0.0)).r;
  float d = texture2D(uHeightMap, prevUv + vec2(0.0, -uTexel.y)).r;
  float u = texture2D(uHeightMap, prevUv + vec2(0.0,  uTexel.y)).r;

  float nextH = ((l + r + d + u) * 0.5 - prevH) * uDamping;

  // Импульс от ног/тела игрока
  if (uDropStrength != 0.0) {
    float dist = length(vUv - uDropPos);
    float drop = smoothstep(uDropRadius, 0.0, dist);
    nextH += drop * uDropStrength;
  }

  // Плавное затухание у границ окна симуляции
  float border = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  nextH *= smoothstep(0.0, 0.08, border);
  nextH = clamp(nextH, -1.0, 1.0);

  gl_FragColor = vec4(nextH, h, 0.0, 1.0);
}
`;
