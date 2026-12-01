// GLSL for Pebble. Two passes:
//
//   1. The scene is drawn into a small render target, one texel per art-pixel. Nothing is coloured
//      yet: red holds a soft "airbrush" shade from 0 to 1, green says which material it is.
//   2. A full-screen pass turns that into pixel art. It snaps every pixel to the palette, dithers
//      between tones with a 4x4 Bayer matrix (only inside the gradients, so flat areas stay
//      flat), makes alpha binary and lays the hand-pixelled overlay (the eyes) on top.

import { COMPANION_PALETTE } from './companion-pose';

export const MATERIAL = { body: 0, leaf: 1, shadow: 2, ink: 3 } as const;

const id = (material: number) => `${(material / 255).toFixed(6)}`;

export const BODY_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying float vHeight;
  varying vec3 vWorld;
  varying vec3 vWorldNormal;

  void main() {
    vNormal = normalMatrix * normal;
    vHeight = position.y;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Matte and soft: wrapped diffuse from one key light, no specular. The output is a tone from 0
// (darkest) to 6 (highlight), still continuous. Everything that faces the light saturates at
// exactly 6, which is what keeps the big face flat; only the crescent turned away from the
// light, the underside and the foot fall towards the shadows.
export const BODY_FRAGMENT = /* glsl */ `
  uniform vec3 uLight;
  uniform vec3 uGlowPos; // a small light, e.g. the laptop screen, in world space
  uniform float uGlow;   // its strength, 0 = off
  varying vec3 vNormal;
  varying float vHeight;
  varying vec3 vWorld;
  varying vec3 vWorldNormal;

  void main() {
    vec3 n = normalize(vNormal);
    float wrapped = dot(n, uLight) * 0.5 + 0.5;

    float tone = 1.3 + 4.7 * smoothstep(0.22, 0.74, wrapped);
    tone -= 1.5 * (1.0 - smoothstep(-0.95, -0.35, n.y));
    tone -= 1.0 * (1.0 - smoothstep(0.0, 0.08, vHeight));

    // Blue carries the glow: how much the small light reaches this point, for the post pass.
    vec3 toGlow = uGlowPos - vWorld;
    float reach = length(toGlow);
    float facing = max(0.0, dot(normalize(vWorldNormal), toGlow / max(reach, 1e-4)));
    float glow = uGlow * pow(facing, 0.6) * (1.0 - smoothstep(0.3, 0.95, reach)) * 1.15;

    gl_FragColor = vec4(clamp(tone, 0.0, 6.0) / 6.0, ${id(MATERIAL.body)}, clamp(glow, 0.0, 1.0), 1.0);
  }
`;

export const LEAF_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vNormal = normalMatrix * normal;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Two tones only: leaf, and leaf shadow for the stem, the midrib and the side turned away.
export const LEAF_FRAGMENT = /* glsl */ `
  uniform vec3 uLight;
  uniform float uTone;   // 1 = blade, 0 = stem (always the shadow tone)
  uniform float uMidrib; // 1 = draw the midrib
  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    float shade = uTone * step(-0.15, dot(n, uLight));
    if (uMidrib > 0.5 && abs(vUv.y) < 0.14 && vUv.x > 0.1 && vUv.x < 0.82) shade = 0.0;
    gl_FragColor = vec4(shade, ${id(MATERIAL.leaf)}, 0.0, 1.0);
  }
`;

// The contact shadow under a jump: a soft disc that the post pass dithers against transparency.
export const SHADOW_FRAGMENT = /* glsl */ `
  uniform float uStrength;
  varying vec2 vUv;

  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float shade = uStrength * (1.0 - r * r);
    gl_FragColor = vec4(shade, ${id(MATERIAL.shadow)}, 0.0, 1.0);
  }
`;

export const POST_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const POST_FRAGMENT = /* glsl */ `
  precision highp float;
  precision highp int;

  uniform sampler2D tScene;   // pass 1: r = shade, g = material, a = coverage
  uniform sampler2D tOverlay; // palette index + 1 per art-pixel, row 0 at the top
  uniform int uGrid;
  uniform vec3 uPalette[${COMPANION_PALETTE.length}]; // Pebble's ten colours, then the props' and hats'
  uniform float uSpread;      // how many tone steps the dither reaches across in the shadows

  const float BAYER[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );

  void main() {
    ivec2 px = ivec2(gl_FragCoord.xy);

    int ink = int(texelFetch(tOverlay, ivec2(px.x, uGrid - 1 - px.y), 0).r * 255.0 + 0.5);
    if (ink > 0) {
      gl_FragColor = vec4(uPalette[ink - 1], 1.0);
      return;
    }

    vec4 texel = texelFetch(tScene, px, 0);
    if (texel.a < 0.5) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float threshold = (BAYER[(px.y & 3) * 4 + (px.x & 3)] + 0.5) / 16.0;
    int material = int(texel.g * 255.0 + 0.5);
    float shade = texel.r;

    if (material == ${MATERIAL.leaf}) {
      gl_FragColor = vec4(shade > 0.5 ? uPalette[8] : uPalette[9], 1.0);
      return;
    }

    if (material == ${MATERIAL.shadow}) {
      gl_FragColor = shade > threshold ? vec4(uPalette[0], 1.0) : vec4(0.0);
      return;
    }

    // Props (companion-shaders.ts): red is a palette index, used as it is.
    if (material == ${MATERIAL.ink}) {
      gl_FragColor = vec4(uPalette[int(shade * 255.0 + 0.5)], 1.0);
      return;
    }

    // Body: seven tones, darkest (0) to highlight (6). Ordered dither: nudge the tone by the Bayer
    // threshold, then snap. A whole tone stays flat. Between light and highlight the nudge is one
    // step (a quiet blend); in the shadows it is wider, so tones further apart get mixed.
    float tone = shade * 6.0;
    float spread = mix(uSpread, 1.0, smoothstep(4.4, 5.1, tone));
    int index = int(clamp(floor(tone + (threshold - 0.5) * spread + 0.5), 0.0, 6.0));
    // Lit green by a small light (the laptop screen): dithered in, the brighter green on the lit
    // tones and the darker one in the shadows, so the airbrushed glow survives as pixels.
    float glow = texel.b;
    if (glow > threshold) {
      gl_FragColor = vec4(index >= 3 && glow > 0.55 ? uPalette[8] : uPalette[9], 1.0);
      return;
    }
    gl_FragColor = vec4(uPalette[index], 1.0);
  }
`;
