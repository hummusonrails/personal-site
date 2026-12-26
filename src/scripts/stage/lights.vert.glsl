#version 300 es
precision highp float;

uniform vec2 viewport;
uniform float pixelRatio;
uniform float time;
uniform vec2 pointer;
uniform vec3 globe;     // Screen-space center and radius in CSS pixels
uniform vec2 camera;    // Central longitude and latitude, in radians
uniform vec4 grid;      // Life board x, y, width, height
uniform vec3 stage;
uniform vec2 progress;  // Stage -> globe, globe -> board
uniform sampler2D land;
uniform highp sampler2D population;
uniform vec4 wall;

out vec4 tint;
out float softness;

const float PI = 3.14159265;
const int WIDTH = 240;
const int HEIGHT = 144;

float hash(int index) {
  uint n = uint(index) * 747796405u + 2891336453u;
  uint bits = ((n >> ((n >> 28u) + 4u)) ^ n) * 277803737u;
  return float((bits >> 22u) ^ bits) / 4294967296.;
}

// The same point indices move from the LED wall, onto the spherical
// projection and finally into a six-by-six cluster for each workshop cell.
void main() {
  int id = gl_VertexID;
  vec2 ij = vec2(id % WIDTH, id / WIDTH);
  vec2 st = (ij + 0.5) / vec2(WIDTH, HEIGHT);
  vec2 pos = vec2(0.);
  float size = 0.;
  float alpha = 0.;
  vec3 color = vec3(0.);
  softness = 0.;

  if (progress.x < 1. && wall.z > 0.) {
    vec2 cell = floor(ij / 6.);
    float alive = texelFetch(population, ivec2(cell), 0).r * 255.;
    // Six by six lights per cell. Curve the LED wall around the stage.
    vec2 diode = (mod(ij, 6.) - 2.5) * .14;
    vec2 p = (cell + .5 + diode) / vec2(40., 24.) - .5;
    p.y = p.y * (.9 + .35 * p.x * p.x) + .22 * p.x * p.x - .025;
    pos = wall.xy + (p + .5) * wall.zw;
    float tintMix = smoothstep(.18, .84, st.x + .13 * (st.y - .5));
    color = mix(vec3(1., .65, .28), vec3(.57,.81,1.), tintMix);
    size = max(1.24, wall.z / 240. * 1.14);
    softness = .04;
    alpha = mix(.068, 1., alive);
  } else if (progress.x < 1.) {
    float r = hash(id);
    float s = hash(id + 76);
    bool phone = stage.y > .5;
    float phase = time * 0.31;
    float x = st.x * 1.18 - .09;
    float z = st.y - .5;
    float height = .88 - .38 * x + .18 * sin(6.2 * x + .54 * sin(phase));
    height += .08 * sin(12. * x - phase + z * 1.7);
    float fold = sin(8. * x + phase * .65 + 2.5 * z);
    float y = height + z * (.27 + .18 * fold);
    if (phone) y = y * .47 + .065;
    y += (stage.x - viewport.y) / viewport.y * .62;
    vec2 uv = vec2(x + .05 * z, y);
    vec2 offset = uv - pointer;
    float distanceToPointer = length(offset * vec2(viewport.x / viewport.y, 1.));
    float ripple = exp(-distanceToPointer * 6.);
    uv += offset * ripple * .55;
    uv.y += .03 * ripple * sin(distanceToPointer * 25. - phase * 7.);
    float band = smoothstep(.28, .53, x);
    float intensity = (1. - smoothstep(.13, .5, abs(z))) * (.51 + .49 * max(0., fold));
    color = mix(vec3(1., .47, .18), vec3(.56, .7, 1.), smoothstep(.48, .96, x));
    size = (1.8 + st.y * 1.4) * clamp(viewport.x / 1300., .66, 1.35);
    softness = .36;
    // Leave space between the rows of lamps and keep the left margin quiet.
    alpha = (id / WIDTH) % 4 == 0 ? intensity * band * (.78 + ripple) : 0.;
    if (id % 71 == 0) {
      float depth = hash(id + 523);
      uv = vec2(r + .019 * sin(phase + r * 29.), fract(s + time * (.005 + .012 * depth)));
      color = mix(vec3(1., .74, .42), vec3(.72, .84, 1.), smoothstep(.54,.92,r));
      size = 1.6 + 5.8 * depth * depth;
      softness = depth;
      alpha = (.34 + .27 * sin(phase * 3. + s * 31.)) * smoothstep(.07,.55,r);
    }
    pos = uv * viewport;
  }

  if (progress.x > 0.) {
    float lng = (st.x - .5) * 2. * PI - camera.x;
    float lat = (.5 - st.y) * PI;
    float east = sin(lng) * cos(lat);
    float north = sin(lat) * cos(camera.y) - cos(lat) * cos(lng) * sin(camera.y);
    float front = sin(lat) * sin(camera.y) + cos(lat) * cos(lng) * cos(camera.y);
    vec2 sphere = vec2(east, -north);
    float rim = pow(1. - max(front, 0.), 3.);
    float ground = texture(land, st).a;
    float key = clamp(.42 + north * .5 - east * .43, .0, 1.);
    vec3 ocean = mix(vec3(.18,.25,.43), vec3(.36,.59,1.), key);
    vec3 earth = mix(vec3(.25,.43,.8), vec3(.95,.95,1.), key);
    vec3 ink = mix(ocean, earth, ground);
    ink = mix(ink, vec3(.5,.78,1.), rim);
    float latitude = smoothstep(.01, .61, cos(lat));
    float light = mix(.17, .97, ground) * mix(.27, 1., latitude);
    float dotSize = clamp(globe.z / 99., 1.3, 4.5);
    float scale = mix(.56, 1., ground) + .34 * rim;
    float opacity = (light + rim * .38) * smoothstep(-.02,.13,front);
    vec2 target = globe.xy + sphere * globe.z;
    float scatter = progress.x * (1. - progress.x);
    target += vec2(sin(st.y * 18.), cos(st.x * 13.)) * scatter * globe.z;
    // In the stacked layout the incoming globe clears the caption below it.
    if (stage.y > .5) target.y = min(target.y, globe.y + globe.z);
    pos = mix(pos, target, progress.x);
    color = mix(color, ink, progress.x);
    alpha = mix(alpha, opacity, progress.x);
    size = mix(size, dotSize * scale, progress.x);
    softness = mix(softness, .12, progress.x);
  }

  if (progress.y > 0.) {
    vec2 cell = floor(ij / 6.);
    vec2 sub = (mod(ij, 6.) - 2.5) * .13;
    vec2 target = grid.xy + grid.zw * ((cell + .5 + sub) / vec2(40., 24.));
    float spread = sin(progress.y * PI);
    if (stage.y > .5) {
      // Leave the single-column captions readable. Loosen the points as they
      // travel between the two instruments, then resolve them into the board.
      float travel = smoothstep(.19, .86, progress.y);
      vec2 drift = (vec2(hash(id), hash(id + 361)) - .5) * viewport;
      pos = mix(pos, target, travel) + drift * spread * .46;
      float above = 1. - smoothstep(globe.z, globe.z + 22., pos.y - globe.y);
      float below = smoothstep(grid.y - 45., grid.y, pos.y);
      alpha *= max(max(above,below), .04);
    } else {
      pos = mix(pos, target, progress.y) + vec2(sin(st.y * 8.),cos(st.x * 7.)) * spread * globe.z * .26;
    }
    color = mix(color, vec3(1., .46, .16), progress.y);
    alpha = mix(alpha, .33, smoothstep(.76,.98,progress.y)) * (1. - smoothstep(.88, 1., progress.y));
    size = mix(size, 2.1, progress.y);
  }

  gl_Position = vec4(pos / viewport * vec2(2.,-2.) + vec2(-1.,1.), 0., 1.);
  gl_PointSize = max(1., size * pixelRatio);
  if (alpha < .008) gl_Position.x = -2.;
  tint = vec4(color, alpha);
}
