import { columns, rows } from '@/lib/life';
import vertex from './lights.vert.glsl?raw';
import fragment from './lights.frag.glsl?raw';
import atmosphere from './atmosphere.frag.glsl?raw';

const screen = `#version 300 es
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(corner.x, 1. - corner.y);
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

type Frame = {
  time: number;
  pointer: [number, number];
  globe: [number, number, number];
  stage: [number, number, number];
  camera: [number, number];
  wall: [number, number, number, number];
  grid: [number, number, number, number];
  progress: [number, number];
};

function pass(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const program = gl.createProgram()!;
  const attach = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || 'Failed to compile stage lighting');
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  };
  attach(gl.VERTEX_SHADER, vs);
  attach(gl.FRAGMENT_SHADER, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'Failed to link stage lighting');
  }
  const location = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    viewport: location('viewport'), pixelRatio: location('pixelRatio'),
    time: location('time'), pointer: location('pointer'), stage: location('stage'),
    globe: location('globe'), camera: location('camera'), progress: location('progress'),
    grid: location('grid'), wall: location('wall'), population: location('population'),
  };
  return {
    resize(width: number, height: number, ratio: number) {
      gl.useProgram(program);
      gl.uniform1i(u.population, 1);
      gl.uniform2f(u.viewport, width, height);
      gl.uniform1f(u.pixelRatio, ratio);
    },
    bind(frame: Frame) {
      gl.useProgram(program);
      gl.uniform1f(u.time, frame.time);
      gl.uniform2f(u.pointer, ...frame.pointer);
      gl.uniform3f(u.stage, ...frame.stage);
      gl.uniform3f(u.globe, ...frame.globe);
      gl.uniform2f(u.camera, ...frame.camera);
      gl.uniform4f(u.wall, ...frame.wall);
      gl.uniform4f(u.grid, ...frame.grid);
      gl.uniform2f(u.progress, ...frame.progress);
    },
  };
}

export function projection(canvas: HTMLCanvasElement, map: HTMLImageElement) {
  const gl = canvas.getContext('webgl2', {
    alpha: true, depth: false, antialias: false, powerPreference: 'low-power',
  });
  if (!gl) return;
  const sky = pass(gl, screen, atmosphere);
  const points = pass(gl, vertex, fragment);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // Unit 0 always holds land. Unit 1 gets one byte per cell when Life changes.
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, columns, rows, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const buffer = gl.createFramebuffer();
  const color = gl.createRenderbuffer();
  let w = 0, h = 0, blank = true;
  let cssWidth = 0, cssHeight = 0, pixelRatio = 0;
  return {
    upload(board: Uint8Array) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, columns, rows, gl.RED, gl.UNSIGNED_BYTE, board);
    },
    resize(width: number, height: number) {
      if (!width || !height) return;
      // The luminous haze can be soft. The points need to stay sharp on a phone.
      const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(2_400_000 / (width * height)));
      // Changing the workshop can move the globe without changing the surface.
      // Resetting canvas dimensions clears the frame and reallocates GPU storage.
      if (width === cssWidth && height === cssHeight && ratio === pixelRatio) return;
      cssWidth = width;
      cssHeight = height;
      pixelRatio = ratio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const scale = Math.min(.5, Math.sqrt(145000 / (width * height)));
      w = Math.max(1, Math.round(width * scale));
      h = Math.max(1, Math.round(height * scale));
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      sky.resize(width, height, ratio);
      points.resize(width, height, ratio);
    },
    draw(frame: Frame) {
      if (frame.progress[1] >= 1) {
        if (!blank) gl.clear(gl.COLOR_BUFFER_BIT);
        blank = true;
        return;
      }
      blank = false;
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.viewport(0, 0, w, h);
      sky.bind(frame);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.BLEND);
      points.bind(frame);
      gl.drawArrays(gl.POINTS, 0, 240 * 144);
    },
  };
}
