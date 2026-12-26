#version 300 es
precision highp float;

uniform vec2 viewport;
uniform vec2 pointer;
uniform float time;
uniform vec3 globe;
uniform vec2 progress;
uniform highp sampler2D population;
uniform vec4 wall;
uniform vec3 stage;   // Intro's bottom edge in px, stacked layout, night lighting
in vec2 uv;
out vec4 haze;

// Low-frequency drifting haze catches two moving spotlights behind the speaker.
// This pass uses a small render target. The lamps themselves are full resolution.
float value(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float mist(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(value(i), value(i + vec2(1, 0)), f.x),
             mix(value(i + vec2(0, 1)), value(i + 1.), f.x), f.y);
}
float beam(vec2 p, float angle) {
  float width = .035 + .18 * p.y;
  float range = (p.x + angle * p.y) / width;
  return exp(-range * range) / (1. + 2. * p.y);
}
void main() {
  vec2 frag = uv * viewport;
  vec4 sky = vec4(0.);
  if (progress.x < 1. && frag.y <= stage.x) {
    float t = time * .19;
    vec2 mouse = pointer.x < 0. ? vec2(0.) : (pointer - .5);
    vec2 p = vec2(uv.x, (frag.y - stage.x) / viewport.y + 1.);
    vec2 q = p * vec2(5.5, 4.) + vec2(-t, t * .57);
    float density = mist(q) * .49 + mist(q * 2.3 - t * 1.3) * .26 + .34;
    float sway = .15 * sin(t * 1.48) - mouse.x * .25;
    float amber = beam(p - vec2(mix(.64,.3,stage.y), -.14), .38 + sway);
    float violet = beam(p - vec2(.93, -.07), .21 - .19 * cos(t) - mouse.x * .42);
    amber += .33 * beam(p - vec2(.63,-.04), .65 + sway);
    vec3 key = mix(vec3(1., .68, .33), vec3(.56, .52, 1.), stage.z);
    float falloff = (1. - smoothstep(.48,.98,p.y)) * (1. - progress.x);
    float brightness = max(0., density * falloff);
    sky = vec4(key * amber + vec3(.4,.5,1.) * violet, (amber + violet) * .66) * brightness;
    if (wall.z > 0.) {
      vec2 v = (frag - wall.xy) / wall.zw - .5;
      v.y = (v.y - .22 * v.x * v.x + .025) / (.9 + .35 * v.x * v.x);
      vec2 board = abs(v) - .5;
      float bounds = 1. - smoothstep(0., .028, max(board.x, board.y));
      float live = texture(population, v + .5).r * 255. * bounds;
      vec3 halo = mix(vec3(1.,.32,.04), vec3(.12,.46,1.), smoothstep(-.29,.29,v.x));
      sky = sky * .48 + vec4(halo,.4) * live * .83 * (1. - progress.x);
    }
  }
  if (progress.x > .60) {
    vec2 delta = (frag - globe.xy) / globe.z;
    float radius = length(delta);
    float sun = clamp(.38 - dot(delta, vec2(.39,.62)), 0., 1.);
    float rim = abs(radius - 1.);
    float light = (.13 + sun * sun) * exp(-rim * 9.);
    vec3 air = vec3(.29,.58,1.) * light * .78;
    air += vec3(.64,.83,1.) * exp(-rim * 79.) * sun * .65;
    float shadow = (1. - smoothstep(.96,1.,radius)) * .87;
    sky += vec4(air + vec3(.016,.043,.096) * shadow, max(light * .52,shadow))
           * smoothstep(.69,1.,progress.x) * (1. - smoothstep(.0,.19,progress.y));
  }
  haze = sky;
}
