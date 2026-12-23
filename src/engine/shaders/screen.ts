// The lit face of one panel in the project deck (engine/world/Screens.ts). It shows a screenshot at
// full strength, can move in on one region, and can close a light on that region: the rest of the
// screen dims and drains, and four short accent corners mark what the light is on. Under the pointer
// the light is a circle that follows it.

export const SCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SCREEN_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform float uReady;  // 0 until the picture has loaded, eases to 1
uniform vec4 uCover;   // the part of the picture that fits the face: x, y, w, h, y down
uniform vec3 uView;    // centre and zoom of the view on the face
uniform vec4 uFocus;   // centre and half size of the light, in face coordinates before the view
uniform float uSpot;   // 0 even light, 1 closed on the region
uniform vec3 uPointer; // position on the face, and how much the pointer has taken over
uniform float uLit;    // brightness of the whole face; panels further back are dimmer
uniform float uAspect;
uniform vec3 uAccent;
varying vec2 vUv;

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  vec2 sq = vec2(uAspect, 1.0);

  // Rounded corners of the glass.
  float edge = box((p - 0.5) * sq, 0.5 * sq, 0.045);
  float aa = max(fwidth(edge), 1e-4);
  float alpha = 1.0 - smoothstep(-aa, 0.0, edge);
  if (alpha <= 0.0) discard;

  vec2 q = (p - 0.5) / uView.z + uView.xy;
  vec2 t = uCover.xy + q * uCover.zw;
  vec3 pic = texture2D(uMap, vec2(t.x, 1.0 - t.y)).rgb;
  vec3 col = mix(vec3(0.012, 0.013, 0.015), pic, uReady);

  // The light, in face units: a rounded box round the region, or a circle at the pointer.
  vec2 c = (uFocus.xy - uView.xy) * uView.z + 0.5;
  vec2 h = uFocus.zw * uView.z * sq;
  float region = box((p - c) * sq, h, 0.03);
  float ring = length((p - uPointer.xy) * sq) - 0.2;
  float d = mix(region, ring, uPointer.z);
  float dark = smoothstep(-0.01, mix(0.16, 0.1, uPointer.z), d) * uSpot;
  // A white page has to fall much further than a dark one to read as unlit.
  float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float fall = mix(0.34, 0.055, smoothstep(0.0, 0.5, grey));
  col = mix(col, mix(col, vec3(grey), 0.7) * fall, dark);

  // Accent corners on the region.
  vec2 m = abs((p - c) * sq);
  float w = max(fwidth(region) * 1.3, 0.0035);
  float line = 1.0 - smoothstep(w * 0.5, w, abs(region - 0.012));
  float arm = step(h.x - 0.055, m.x) * step(h.y - 0.055, m.y);
  col = mix(col, uAccent, line * arm * uSpot * uSpot * (1.0 - uPointer.z));

  col *= pow(uLit, mix(1.0, 2.4, smoothstep(0.0, 0.5, grey)));

  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;
