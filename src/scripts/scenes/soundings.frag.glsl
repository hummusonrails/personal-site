#version 300 es
precision highp float;
uniform vec2 viewport;
uniform vec2 pointer;
uniform float time;
uniform vec3 instrument;  // center and width in CSS pixels
uniform vec3 bounds;      // left, top and bottom edges of the controls
uniform vec4 pulse;       // source, elapsed time and hit strength
uniform float example;
uniform vec3 color;
in vec2 uv;
out vec4 result;

// Sum the slopes of crossing swells. Increasingly short ripples refract
// the same strip of light, breaking up the reflections along each crest.
vec3 sea(vec2 p) {
  vec2 q = p * vec2(1.55, 2.5) + .075 * pointer;
  float frequency = 7.8;
  float strength = .56;
  vec2 course = vec2(.49, .87);
  vec2 slope = vec2(0.);
  float height = 0.;
  for (int i=0; i<9; i++) {
    float phase = dot(q,course)*frequency + time*(.52 * sqrt(frequency));
    float h = sin(phase);
    float d = cos(phase);
    slope += course * d * strength * (.82 + .48*h);
    height += h * strength;
    q += .078 * course * h * strength;
    course = mat2(-.707,.707,-.707,-.707) * course;
    frequency *= 1.69;
    strength *= .77;
  }
  vec3 n = normalize(vec3(slope * .71,1.));
  vec2 reflected = p * vec2(2.3,1.2) + .64*n.xy + .10*pointer;
  float distanceFromLamp = abs(reflected.x + .65*reflected.y + .075);
  float crest = pow(max(0.,dot(n,normalize(vec3(.33,.6,1.)))),16.);
  float glint = .008/(.007 + distanceFromLamp*distanceFromLamp);
  vec3 water = vec3(.006,.055,.102) * (1.+.4*height);
  water += vec3(.04,.38,.89) * (.12+crest*.55) * (.56 + 1.12*glint);
  water += vec3(.42,.94,1.) * glint*(.14+1.1*crest);
  return water;
}

vec3 sonar(vec2 p) {
  float r = length(p);
  float phi = atan(p.y,p.x);
  float edge = abs(fract(4.*r+.5)-.5);
  float rings = .007 / (.008+edge);
  float ticks = smoothstep(.79,1.,cos(phi * 168.)) * (1.-smoothstep(.0,.023,abs(r-.745)));
  float sweep = mod(time * .45 - phi + 6.283,6.283);
  float echo = exp(-sweep*7.) + .4*exp(-sweep*130.);
  return vec3(.17,.72,1.)*(.30*rings+.20*ticks + .48*echo)*(1.-smoothstep(.43,1.,r));
}

vec3 network(vec2 p) {
  vec2 q = p+.035*pointer;
  float t = time*.26 + example;
  float curve = .16*sin(q.x*3.7+t) + .18*sin(q.x*5.2-t) + .08*cos(q.x*11. - t*.84);
  q.y += curve * cos(q.y * 4.+example);
  float v = q.y * 32.;
  float u = q.x * 45. + 2.*sin(q.y*2.+t) - t*2.2;
  float wire = .013/(.045+abs(fract(v+.5)-.5));
  float dotLight = max(0., 1. - 4.*length(fract(vec2(u,v)+.5)-.5));
  float flash = .5+.5*sin(floor(v+.5)*11.17 + t + u*.19);
  return color * (wire + (.52+.7*flash)*dotLight) * (.1+.9*flash);
}

void main() {
  vec2 p = (uv*viewport-instrument.xy)/instrument.z;
  vec3 light;
  float distanceFromBoard = length(p);
  if (example < .5) {
    light = sea(p) + sonar(p);
    light *= .32+.68*smoothstep(.40,.57,max(abs(p.x),abs(p.y)));
  } else {
    light = network(p) * (.09+.91*smoothstep(.36,.68, distanceFromBoard));
    light += color * .23 * exp(-distanceFromBoard*1.35);
  }
  if (pulse.z < 2.) {
    float r = length((uv*viewport-pulse.xy)/instrument.z);
    float d = r - .75*pulse.z;
    float ripple = .010/(.011+abs(d)) + .18*exp(-abs(13.*d))*(1.+sin(d*120.));
    light += (pulse.w > 1. ? vec3(1.,.39,.09) : color) * ripple * (1.-pulse.z*.5);
  }
  float fade = (1.-smoothstep(.61,1.24,distanceFromBoard)) * smoothstep(.16,.44,uv.y);
  // Keep the waves out of the text column, including in stacked layouts.
  vec2 pixel = uv * viewport;
  float below = smoothstep(bounds.y-70.,bounds.y+56.,pixel.y);
  float above = 1.-smoothstep(bounds.z-56.,bounds.z+52.,pixel.y);
  float right = bounds.x < .25*viewport.x ? 1. : smoothstep(bounds.x-140.,bounds.x+40.,pixel.x);
  float space = below * above * right;
  if (example > .5) {
    float nearTools = smoothstep(0.,90.,min(pixel.y-bounds.y, bounds.z-pixel.y));
    space *= .2 + .8*nearTools;
  }
  result = vec4(vec3(.025,.03,.05) + fade*light*(.04+.96*space),1.);
}
