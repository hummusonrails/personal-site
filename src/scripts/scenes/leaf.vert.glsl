#version 300 es
precision highp float;
uniform float aspect;
uniform vec4 pose;   // page center, scale and roll in radians
uniform vec4 curve;  // yaw, pitch, bend and corner lift
uniform float phase;
uniform bool shadow;
out vec2 tex;
out vec3 surface;

void main() {
  // Sheet of 48 x 28 quads. Exact cylindrical bending keeps the lines
  // of type equally spaced as the loose edge rolls away from the reader.
  int corners[6] = int[6](0,1,2,2,1,3);
  int i = gl_VertexID / 6;
  int corner = corners[gl_VertexID % 6];
  vec2 cell = vec2(i % 48 + corner % 2, i / 48 + corner / 2) / vec2(48.,28.);
  tex = shadow ? cell * 1.4 - .2 : cell;
  vec2 page = (tex - .5) * vec2(.72,1.);
  float k = curve.z;
  float angle = page.x * k;
  vec3 p = vec3(sin(angle)/k, page.y, (1.-cos(angle))/k);
  p.z += .022 * sin(page.y*5.3 + phase + page.x*3.) * (.15+tex.x);
  p.z += curve.w * smoothstep(.9, 2., tex.x + tex.y);
  float c = cos(curve.x), s = sin(curve.x);
  p.xz = mat2(c,s,-s,c) * p.xz;
  c = cos(curve.y); s = sin(curve.y);
  p.yz = mat2(c,s,-s,c) * p.yz;
  c = cos(pose.w); s = sin(pose.w);
  p.xy = mat2(c,s,-s,c) * p.xy;
  surface = p;
  float w = 1. - p.z * .46;
  vec2 pos = (pose.xy + (shadow ? vec2(.018,.038) : vec2(0.))) * w + p.xy * pose.z;
  gl_Position = vec4(pos.x*2./aspect, -pos.y*2., 0., w);
}
