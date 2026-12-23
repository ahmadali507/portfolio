// The flaps of the split-flap board (world/Board.ts). One instance is one letter cell of three
// leaves: the upper leaf, the lower leaf, and the leaf that is falling. `aLeaf` tells them apart.
// A leaf falls about the hinge in the middle of the cell: its front shows the upper half of the old
// letter, its back the lower half of the new one. Light is worked out here and not by scene lights,
// because each leaf also takes the shadow of the one falling past it.

export const flapVertex = /* glsl */ `
attribute float aLeaf;
attribute vec3 aCell;
attribute vec4 aFlip;
uniform vec2 uSize;
varying vec2 vCell;
varying vec2 vBoard;
varying vec3 vNormalW;
varying vec3 vPos;
varying vec4 vLook;
varying float vLeaf;

void main() {
  float angle = aLeaf > 1.5 ? aFlip.z : 0.0;
  float c = cos(angle);
  float s = sin(angle);
  vec3 p = position;
  vec3 n = normal;
  float face = step(0.5, abs(n.z));
  bool back = aLeaf > 1.5 && n.z < -0.5;

  // Which half of which letter this side carries.
  vCell = vec2(p.x / uSize.x, (back ? -p.y : p.y) / uSize.y) + 0.5;
  float glyph = aLeaf > 1.5 ? (back ? aFlip.y : aFlip.x) : (aLeaf < 0.5 ? aFlip.y : aFlip.x);

  // Plastic leaves are never quite flat or quite level, and no two rest the same.
  if (face > 0.5) {
    n.y += (abs(vCell.y - 0.5) - 0.25) * 0.3 * sign(n.z);
    n.xy += vec2(fract(aCell.z * 7.31) - 0.5, aCell.z - 0.5) * vec2(0.03, 0.06);
  }
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  p.z += aLeaf > 1.5 ? 0.02 : -0.02;
  p.xy += aCell.xy;

  vBoard = p.xy;
  vLook = vec4(glyph, face, aFlip.w, aFlip.z);
  vLeaf = aLeaf;
  vNormalW = mat3(modelMatrix) * n;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const flapFragment = /* glsl */ `
uniform sampler2D uGlyphs;
uniform vec2 uGrid;
uniform vec2 uWindow;
varying vec2 vCell;
varying vec2 vBoard;
varying vec3 vNormalW;
varying vec3 vPos;
varying vec4 vLook;
varying float vLeaf;

void main() {
  float id = floor(vLook.x + 0.5);
  vec2 at = vec2(mod(id, uGrid.x), uGrid.y - 1.0 - floor(id / uGrid.x));
  float ink = texture2D(uGlyphs, (at + clamp(vCell, 0.0, 1.0)) / uGrid).r * vLook.y;

  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPos);
  vec3 R = reflect(-V, N);
  float key = max(dot(N, normalize(vec3(-0.45, 0.8, 0.62))), 0.0);

  // The falling leaf hides the light from the leaf behind it, then from the leaf it lands on.
  float fall = vLook.w;
  float shade = 1.0;
  if (vLeaf < 0.5) shade = mix(0.3, 1.0, smoothstep(0.0, 1.3, fall));
  else if (vLeaf < 1.5) shade = 1.0 - 0.7 * smoothstep(0.5, 2.9, fall);
  // The hinge, and the shadow of the case along the top of the window.
  shade *= mix(0.3, 1.0, smoothstep(0.004, 0.034, abs(vCell.y - 0.5)));
  shade *= 1.0 - 0.6 * smoothstep(uWindow.y - 0.55, uWindow.y, vBoard.y);
  shade *= 1.0 - 0.35 * smoothstep(uWindow.x - 0.4, uWindow.x, abs(vBoard.x));

  vec3 leaf = vec3(0.014, 0.0145, 0.017);
  vec3 paint = mix(vec3(0.83, 0.82, 0.78), vec3(1.0, 0.445, 0.018), vLook.z);
  vec3 col = mix(leaf, paint, ink) * (0.36 + 0.16 * N.y + 0.86 * key);
  // Two soft lights in the studio: a wide one overhead and a narrow strip.
  float wide = smoothstep(-0.15, 1.0, R.y);
  float strip = exp(-pow((R.y - 0.16) / 0.07, 2.0)) * smoothstep(-0.7, 0.3, -R.x);
  col += vec3(0.03, 0.031, 0.035) * wide + vec3(0.03, 0.03, 0.032) * strip * (1.0 - 0.6 * ink);

  gl_FragColor = vec4(col * shade, 1.0);
  #include <colorspace_fragment>
}
`;
