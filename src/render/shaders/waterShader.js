export const WATER_VERT = /* glsl */ `
uniform mat4 uTextureMatrix;
varying vec3 vWorldPos;
varying vec4 vScreenPos;
varying vec4 vReflCoord;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vReflCoord = uTextureMatrix * wp;
  vec4 clip = projectionMatrix * viewMatrix * wp;
  vScreenPos = clip;
  gl_Position = clip;
}
`;

export const WATER_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uRefractionTex;
uniform sampler2D uDepthTex;
uniform sampler2D uReflectionTex;
uniform sampler2D uRippleTex;

uniform vec2 uRippleCenter;
uniform float uRippleWorldSize;
uniform float uRippleTexel;

uniform float uHasReflection;
uniform float uTime;
uniform float uNear;
uniform float uFar;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uLightPos0;
uniform vec3 uLightPos1;
uniform vec3 uLightPos2;
uniform vec3 uLightPos3;
uniform vec3 uLightPos4;

varying vec3 vWorldPos;
varying vec4 vScreenPos;
varying vec4 vReflCoord;

float linearizeDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

// Двухслойная интерференционная каустика (дёшево и без швов)
float causticPattern(vec2 p, float t) {
  vec2 a = p * 2.35;
  vec2 b = p * 3.1 + vec2(1.7, -2.3);
  float c1 = sin(a.x * 1.9 + t * 1.15 + sin(a.y * 1.7 - t * 0.85));
  float c2 = sin(b.y * 2.1 - t * 1.05 + sin(b.x * 1.6 + t * 0.92));
  float c3 = cos((a.x + b.y) * 1.4 + t * 0.72);
  float v = 1.0 - abs(c1 + c2 * 0.8 + c3 * 0.5) * 0.45;
  return pow(clamp(v, 0.0, 1.0), 4.5);
}

// Аналитические волны + GPU-круги вокруг игрока
vec3 computeWaterNormal(vec2 wp, float t) {
  float w1 = cos(wp.x * 1.75 + wp.y * 1.15 + t * 1.35) * 0.011;
  float w2 = cos(wp.x * -1.35 + wp.y * 2.25 - t * 1.05) * 0.009;
  float w3 = sin(wp.x * 3.4 - wp.y * 2.9 + t * 1.75) * 0.005;
  float w4 = cos(wp.x * 0.85 + wp.y * -1.6 + t * 0.75) * 0.008;

  vec2 nXZ = vec2(
    w1 * 1.75 - w2 * 1.35 + w3 * 3.4 + w4 * 0.85,
    w1 * 1.15 + w2 * 2.25 - w3 * 2.9 - w4 * 1.6
  );

  // Высота ряби от игрока из ping-pong карты
  vec2 rUv = (wp - uRippleCenter) / uRippleWorldSize + 0.5;
  if (rUv.x > 0.02 && rUv.x < 0.98 && rUv.y > 0.02 && rUv.y < 0.98) {
    float hL = texture2D(uRippleTex, rUv + vec2(-uRippleTexel, 0.0)).r;
    float hR = texture2D(uRippleTex, rUv + vec2( uRippleTexel, 0.0)).r;
    float hD = texture2D(uRippleTex, rUv + vec2(0.0, -uRippleTexel)).r;
    float hU = texture2D(uRippleTex, rUv + vec2(0.0,  uRippleTexel)).r;
    float edgeFade = smoothstep(0.02, 0.14, min(min(rUv.x, 1.0 - rUv.x), min(rUv.y, 1.0 - rUv.y)));
    nXZ += vec2(hL - hR, hD - hU) * 1.65 * edgeFade;
  }

  return normalize(vec3(-nXZ.x, 1.0, -nXZ.y));
}

float skylightSpec(vec3 lightPos, vec3 wp, vec3 viewDir, vec3 N) {
  vec3 L = lightPos - wp;
  float d = length(L);
  L /= max(d, 0.001);
  vec3 H = normalize(L + viewDir);
  float spec = pow(max(dot(N, H), 0.0), 160.0);
  float broad = pow(max(dot(N, H), 0.0), 22.0) * 0.08;
  float att = 1.0 / (1.0 + d * d * 0.028);
  return (spec * 1.45 + broad) * att;
}

void main() {
  vec2 screenUv = (vScreenPos.xy / vScreenPos.w) * 0.5 + 0.5;
  vec3 toCam = cameraPosition - vWorldPos;
  float camDist = length(toCam);
  vec3 V = toCam / max(camDist, 0.001);

  vec3 N = computeWaterNormal(vWorldPos.xz, uTime);
  if (!gl_FrontFacing) N = -N;

  // Глубина до дна без искажения
  float rawDepth = texture2D(uDepthTex, screenUv).r;
  float sceneDist = linearizeDepth(rawDepth);
  float waterDist = linearizeDepth(gl_FragCoord.z);
  float rawThickness = max(0.0, sceneDist - waterDist);

  // Преломлённый UV с защитой от вылета на сухой край (wall/column)
  float refractAmp = clamp(rawThickness * 0.065, 0.0, 0.032) / (1.0 + camDist * 0.08);
  vec2 refrUv = clamp(screenUv + N.xz * refractAmp, 0.002, 0.998);
  float refrRawDepth = texture2D(uDepthTex, refrUv).r;
  float refrSceneDist = linearizeDepth(refrRawDepth);
  float thickness = refrSceneDist - waterDist;
  if (thickness < 0.0) {
    refrUv = screenUv;
    thickness = rawThickness;
  }

  vec3 underCol = texture2D(uRefractionTex, refrUv).rgb;

  // Проекция каустики на дно/ступени/колонны по восстановленной мировой позиции
  vec3 viewRay = -V;
  float eyeDepth = max(0.0, thickness);
  vec3 bottomApprox = vWorldPos + viewRay * eyeDepth;
  float cA = causticPattern(bottomApprox.xz + vec2(0.0, uTime * 0.06), uTime);
  float cB = causticPattern(bottomApprox.xz * 1.15 - vec2(uTime * 0.05, 0.0), uTime * 0.8 + 3.1);
  float caustic = (cA * 0.65 + cB * 0.45);
  float causticMask = smoothstep(0.03, 0.22, eyeDepth) * exp(-eyeDepth * 0.55);
  underCol += vec3(0.45, 0.92, 0.96) * caustic * causticMask * 0.46;

  // Поглощение света по Беру-Ламберту (прозрачный край -> глубокая бирюза)
  vec3 absorption = exp(-eyeDepth * vec3(1.18, 0.34, 0.28));
  float deepMix = 1.0 - exp(-eyeDepth * 1.25);
  vec3 waterTint = mix(uShallowColor, uDeepColor, deepMix);
  vec3 refrColor = underCol * absorption + waterTint * (1.0 - absorption) * 0.62;

  // Планарное отражение
  vec3 reflColor = vec3(0.68, 0.84, 0.88);
  if (uHasReflection > 0.5) {
    vec4 rc = vReflCoord;
    vec2 reflUv = rc.xy / max(rc.w, 0.0001);
    reflUv += N.xz * 0.038;
    reflUv = clamp(reflUv, 0.002, 0.998);
    reflColor = texture2D(uReflectionTex, reflUv).rgb;
  }

  // Эффект Френеля
  float NoV = max(dot(N, V), 0.0);
  float fresnel = 0.035 + 0.965 * pow(1.0 - NoV, 4.2);
  fresnel = clamp(fresnel * 0.92, 0.04, 0.94);

  vec3 color = mix(refrColor, reflColor, fresnel);

  // Зеркальные блики от 5 круглых световых колодцев
  float specSum =
    skylightSpec(uLightPos0, vWorldPos, V, N) +
    skylightSpec(uLightPos1, vWorldPos, V, N) +
    skylightSpec(uLightPos2, vWorldPos, V, N) +
    skylightSpec(uLightPos3, vWorldPos, V, N) +
    skylightSpec(uLightPos4, vWorldPos, V, N);
  color += vec3(0.95, 1.02, 1.06) * specSum * 0.85;

  // Тонкий светлый мениск у кромки воды
  float meniscus = (1.0 - smoothstep(0.0, 0.055, eyeDepth)) * step(0.001, eyeDepth);
  color = mix(color, color + vec3(0.32, 0.42, 0.44), meniscus * 0.55);

  // Если камера под водой — приглушаем и подкрашиваем поверхность снизу
  if (!gl_FrontFacing) {
    color = mix(underCol, vec3(0.18, 0.56, 0.62), 0.38) + vec3(0.3, 0.6, 0.65) * fresnel * 0.5;
  }

  // Экспоненциальная дымка (совпадает со сценой)
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(color, 1.0);
}
`;

// Оверлей планарного отражения мокрых луж на полу (только на качестве High)
export const FLOOR_REFL_VERT = /* glsl */ `
uniform mat4 uTextureMatrix;
varying vec3 vWorldPos;
varying vec4 vReflCoord;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vReflCoord = uTextureMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const FLOOR_REFL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uReflectionTex;
uniform sampler2D uPuddleMask;
varying vec3 vWorldPos;
varying vec4 vReflCoord;

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mask = texture2D(uPuddleMask, vWorldPos.xz * 0.25).r;
  float fresnel = 0.06 + 0.94 * pow(1.0 - max(V.y, 0.0), 4.0);
  vec2 uv = clamp(vReflCoord.xy / max(vReflCoord.w, 0.0001), 0.002, 0.998);
  vec3 refl = texture2D(uReflectionTex, uv).rgb;
  float alpha = clamp(mask * fresnel * 0.52, 0.0, 0.45);
  gl_FragColor = vec4(refl, alpha);
}
`;
