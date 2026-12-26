#version 300 es
precision highp float;

in vec2 uv;
out vec4 light;
uniform vec2 viewport;
uniform vec2 pointer;
uniform float time;

float hash(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float vapor(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
// Elliptical beam through thin smoke, pivoting around the actual lamp.
float shaft(vec2 p, float slope, float spread) {
  float a = (p.x + p.y * slope) / (.009 + spread * max(0., p.y));
  return exp(-a*a) * smoothstep(-.01,.025,p.y) / (1. + 2.9 * p.y*p.y);
}
void main() {
  float aspect = viewport.x / viewport.y;
  // Match the 2:1 photograph cropped to cover, anchored on its right edge.
  vec2 p = (uv - vec2(1.,0.)) * vec2(min(aspect,2.),min(1.,2./aspect)) + vec2(2.,0.);
  float t = .28 * time;
  vec2 q = p * 5. + vec2(t * .67, -.23*t);
  float haze = .46 * vapor(q + vapor(q * 1.8 - t * .64))
             + .23 * vapor(q * 3.2 - t * .37) + .085 * vapor(q * 9.) + .24;
  float s = .16 * sin(t) - pointer.x * .46;
  float a = shaft(p - vec2(1.274,.198), 1.32 + s, .33);
  float b = shaft(p - vec2(1.543,.133), 1.02 - s, .15);
  float c = shaft(p - vec2(1.887,.05), .86 + s + .27 * cos(t*1.4), .26);
  vec3 glow = vec3(1.,.52,.24) * (a + .8*b + 1.25*c) * haze;
  glow += vec3(.27,.44,1.) * shaft(p - vec2(2.14,.05), .38 + s, .17) * (.28+haze);
  light = vec4(glow, 1.);
}
