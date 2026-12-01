// GLSL for the props. They go through the same two passes as Pebble (pebble-shaders.ts): pass 1
// writes data, the post pass turns it into palette colours.
//
//   ink   flat palette colours, written as indices. Picked per face of a box, or by whether the
//         surface faces the light. Optional ruled lines (text on a page, rows of keys).
//   tone  the body's own seven greys, as a soft gradient that the post pass dithers exactly like
//         the stone. For the round metal and clay parts.

import { MATERIAL } from './pebble-shaders';

export const PROP_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vAxis;
  varying vec2 vUv;

  void main() {
    vNormal = normalMatrix * normal;
    vAxis = normal;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const INK_FRAGMENT = /* glsl */ `
  uniform vec3 uLight;
  uniform vec3 uInk;    // palette indices. By light: x lit, y shaded. By face: x front/back, y top/bottom, z sides
  uniform float uFaces; // 1 = pick by the face of the box, 0 = pick by the light
  uniform vec4 uRule;   // ruled lines: x how many (0 = none), y their ink, z thickness 0..1, w which face (-1 = any)
  varying vec3 vNormal;
  varying vec3 vAxis;
  varying vec2 vUv;

  void main() {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 a = abs(vAxis);
    float face = a.z >= a.y && a.z >= a.x ? 0.0 : (a.y >= a.x ? 1.0 : 2.0);

    float ink = uFaces > 0.5
      ? (face < 0.5 ? uInk.x : face < 1.5 ? uInk.y : uInk.z)
      : (dot(n, uLight) > -0.15 ? uInk.x : uInk.y);

    if (uRule.x > 0.5 && (uRule.w < 0.0 || abs(uRule.w - face) < 0.5)) {
      float line = floor(vUv.y * uRule.x);
      float within = fract(vUv.y * uRule.x);
      // Ragged right ends, so the lines read as text.
      float end = 0.9 - 0.34 * fract(sin(line * 12.9898 + 1.7) * 43758.5453);
      if (within > 0.3 && within < 0.3 + uRule.z && vUv.x > 0.12 && vUv.x < end) ink = uRule.y;
    }

    gl_FragColor = vec4(ink / 255.0, ${(MATERIAL.ink / 255).toFixed(6)}, 0.0, 1.0);
  }
`;

export const TONE_FRAGMENT = /* glsl */ `
  uniform vec3 uLight;
  uniform vec2 uRange; // darkest and lightest tone, 0 to 6
  varying vec3 vNormal;

  void main() {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    float wrapped = dot(n, uLight) * 0.5 + 0.5;
    float tone = mix(uRange.x, uRange.y, smoothstep(0.2, 0.8, wrapped));
    gl_FragColor = vec4(clamp(tone, 0.0, 6.0) / 6.0, ${(MATERIAL.body / 255).toFixed(6)}, 0.0, 1.0);
  }
`;
