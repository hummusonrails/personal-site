#version 300 es
precision highp float;
uniform sampler2D paper;
uniform float illumination;
uniform bool shadow;
uniform vec2 pointer;
in vec2 tex;
in vec3 surface;
out vec4 result;
void main() {
  if (shadow) {
    vec2 q = max(abs(tex - .5) - .48, vec2(0.));
    float a = .78 * exp(-180. * dot(q,q));
    result = vec4(vec3(.021,.009,.004)*a,a);
    return;
  }
  vec3 n = normalize(cross(dFdy(surface),dFdx(surface)));
  vec3 lamp = normalize(vec3(-.24+.5*pointer.x,-.51+.39*pointer.y,1.));
  float diffuse = max(0., dot(n,lamp));
  float spec = pow(max(0., dot(n,normalize(lamp + vec3(0,0,1)))), 27.);
  vec3 ink = texture(paper,tex).rgb;
  float falloff = .87 + .16*cos(tex.y*3. + .25);
  vec3 tint = mix(vec3(.65,.45,.32),vec3(1.03,1.,.98),illumination);
  vec3 rgb = ink * (.47+.67*diffuse) * falloff * tint + vec3(.105,.089,.073) * spec;
  float fibre = fract(sin(dot(floor(tex*vec2(890.,1230.)),vec2(12.98,78.23)))*4375.);
  rgb += (fibre-.5)*.064;
  float rim = step(min(min(tex.x,1.-tex.x), min(tex.y,1.-tex.y)), .002);
  result = vec4(rgb * illumination + vec3(.22,.17,.11) * rim,1.);
}
