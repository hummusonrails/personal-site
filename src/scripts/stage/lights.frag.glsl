#version 300 es
precision mediump float;

in vec4 tint;
in float softness;
out vec4 light;

void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float alpha = tint.a * (1. - smoothstep(.48 * (1. - softness), 1., d));
  light = vec4(tint.rgb * alpha, alpha);
}
