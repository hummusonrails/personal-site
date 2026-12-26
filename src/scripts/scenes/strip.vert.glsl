#version 300 es
precision highp float;
uniform float aspect;
uniform float curve;
uniform float phase;
uniform vec2 tilt;
uniform vec2 sheet;
out vec2 uv;
out vec3 geometry;
void main() {
  // Every print is a length of the same continuous curved negative.
  int edges[6] = int[6](0,1,2,2,1,3);
  int corner = edges[gl_VertexID % 6];
  float u = float(gl_VertexID / 6 + corner % 2) / 48.;
  float v = float(corner / 2);
  uv = vec2(u,v);
  float x = sheet.x + (u-.5)*sheet.y;
  float y = v-.5;
  float depth = sqrt(1.+curve*x*x);
  float flex = sin(x * 1.36 + .52*phase);
  float roll = .045*tilt.x + .024*sin(phase);
  float bend = -.083*x*x/(1.+.45*x*x);
  float shift = (.092 + tilt.y*.085)*y;
  float a = .04*tilt.y + .025*flex;
  float yp = .893*y + bend + a + x*roll;
  float w = depth + y*(.034*tilt.y+.025*flex);
  geometry = vec3(x,y,w);
  gl_Position = vec4(2.*(x+.1*shift*tilt.x)/aspect,-2.*yp,0.,w);
}
