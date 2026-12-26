import { linkProgram, screen } from './gl';
import type { SceneFrame } from './scene';

/** A small, single-pass fragment shader. All scenes have a CSS / photograph
 * underneath, including during context loss or in browsers without WebGL. */
export function atmosphere(canvas: HTMLCanvasElement, source: string, budget: number, extra?: (
  gl: WebGL2RenderingContext,
  uniform: (key: string) => WebGLUniformLocation | null,
) => (f: SceneFrame) => void) {
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: false, depth: false, powerPreference: 'low-power',
  });
  if (!gl) return;
  let paint: ((f: SceneFrame) => void) | undefined;
  let last: SceneFrame | undefined;
  function setup() {
    const context = gl!;
    const program = linkProgram(context, screen, source);
    const uniform = (key: string) => context.getUniformLocation(program, key);
    const view = uniform('viewport'), pointer = uniform('pointer'), time = uniform('time');
    const apply = extra?.(context, uniform);
    context.useProgram(program);
    canvas.dataset.render = 'webgl';
    return (frame: SceneFrame) => {
      const { width, height } = frame;
      const scale = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(budget / (width * height)));
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        context.viewport(0, 0, w, h);
      }
      context.uniform2f(view, width, height);
      context.uniform2f(pointer, frame.x, frame.y);
      context.uniform1f(time, frame.time);
      apply?.(frame);
      context.drawArrays(context.TRIANGLES, 0, 3);
    };
  }
  function prepare() {
    try { paint = setup(); } catch (e) { console.warn('Scene lighting unavailable', e); }
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    paint = undefined;
    delete canvas.dataset.render;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    prepare();
    if (last) paint?.(last);
  });
  prepare();
  return (frame: SceneFrame) => {
    if (!frame.width || !frame.height) return;
    last = frame;
    paint?.(frame);
  };
}
