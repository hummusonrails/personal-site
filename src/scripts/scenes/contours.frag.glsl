#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 viewport;
uniform vec2 pointer;
uniform float time;

vec3 spectrum(float x) {
  vec3 aqua = mix(vec3(.38,1.,.28), vec3(.08,.83,1.),smoothstep(.05,.45,x));
  vec3 violet = mix(aqua, vec3(.25,.16,.94),smoothstep(.46,.83,x));
  return mix(violet, vec3(1.,.125,.02),smoothstep(.88,1.12,x));
}
float hash(vec2 p) {
  vec3 s = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  s += dot(s,s.yzx+33.33);
  return fract((s.x+s.y)*s.z);
}
void main() {
  float t = time*.21;
  float aspect = viewport.x/viewport.y;
  bool mobile = viewport.x <= 820. || aspect < .93;
  vec2 center = mobile ? vec2(.51,.29) : vec2(.745,.50);
  vec2 p = uv - center - .046*pointer;
  p *= mobile ? vec2(1.18,1.18/aspect) : vec2(aspect,1.);
  p *= mat2(.91,.414,-.414,.91);
  // Continuous isoclines, like the topographic lines on the jacket. Warp the
  // coordinates first so the glowing samples travel along the same curves.
  p.x += .09*sin(6.*p.y+t+.5) + .04*sin(10.*p.y + 2.*p.x - t);
  p.y += .13*sin(3.*p.x+t)*cos(5.*p.y - .5*t) + .045*cos(8.*p.x-t*1.4);
  float r = length(p*vec2(.72,1.27));
  float polar = atan(p.y,p.x);
  float d = r+.024*sin(polar*4.+t+r*6.)+.025*cos(7.*p.y+.7*t);
  float k = d*59.-.6*time;
  float line = abs(fract(k)-.5);
  float aa = max(.028,fwidth(k)*.72);
  float ink = (1.-smoothstep(.015,.015+aa,line)) * min(1.,.084/aa);
  float shade = .7+.3*cos(1.56*floor(k)+.4);
  float a = polar * 7.639437 + .12*time + floor(k)*.82;
  float seed = hash(vec2(floor(a),floor(k)));
  float particle = length(vec2((fract(a)-.5)*max(r,.18)*5.7,fract(k)-.5));
  float node = (1.-smoothstep(.075,.1+aa,particle)) * step(.72,seed);
  float glint = exp(-particle*5.)*step(.84,seed);
  float fade = 1.-smoothstep(.65,1.22,d);
  vec3 pigment = spectrum(d + .068*cos(polar*3.+t) + .06*sin(t));
  vec3 field = pigment * ((ink*shade*.88 + .055 + .065*exp(-line*9.)) + node*1.38 + glint*1.7);
  vec3 glow = vec3(.04,.47,.62)*exp(-4.7*r) + vec3(.05,.08,.13)*fade;
  color = vec4(field*fade + glow,1.);
}
