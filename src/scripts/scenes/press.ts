import { linkProgram } from './gl';
import { scene, type SceneFrame } from './scene';
import { swipe, arrows } from './swipe';
import { printPage, type Essay } from './print';
import vertex from './leaf.vert.glsl?raw';
import fragment from './leaf.frag.glsl?raw';

function press(canvas: HTMLCanvasElement, essays: Essay[]) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = linkProgram(gl, vertex, fragment);
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const uniform = (key: string) => gl.getUniformLocation(program, key);
  const aspect = uniform('aspect'), pose = uniform('pose'), curve = uniform('curve'), phase = uniform('phase');
  const shadow = uniform('shadow'), light = uniform('illumination'), pointer = uniform('pointer');
  const paper = document.createElement('canvas');
  paper.width = window.innerWidth < 680 ? 612 : 900;
  paper.height = Math.round(paper.width / .72);
  const ctx = paper.getContext('2d')!;
  const textures = essays.map((essay, i) => {
    printPage(ctx, essay, i);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  });
  paper.width = paper.height = 1;
  function draw(f: SceneFrame, selected: number, travel: number) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(1_600_000 / (width * height)));
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
      gl!.viewport(0, 0, w, h);
    }
    const t = f.time * .68;
    const sway = f.moving ? Math.sin(t) * .014 : 0;
    const drift = f.moving ? f.scroll * .17 : 0;
    const origin = f.width < 861 ? 0 : -.025;
    const turn = Math.abs(travel);
    gl!.uniform1f(aspect, width / height);
    gl!.uniform2f(pointer, f.x, f.y);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    function sheet(number: number, x: number, y: number, size: number, roll: number, yaw: number, bend: number, brightness: number, lift = 0) {
      const gpu = gl!;
      gpu.bindTexture(gpu.TEXTURE_2D, textures[(number + textures.length) % textures.length]);
      gpu.uniform4f(pose, origin+x, y+drift*brightness, size, roll);
      gpu.uniform4f(curve, yaw, -.14 + .16*f.y, bend, lift);
      gpu.uniform1f(phase, t + number);
      gpu.uniform1f(light, brightness);
      gpu.uniform1i(shadow, 1);
      gpu.drawArrays(gpu.TRIANGLES, 0, 48*28*6);
      gpu.uniform1i(shadow, 0);
      gpu.drawArrays(gpu.TRIANGLES, 0, 48*28*6);
    }
    // Far leaves drift in opposing directions to the page in hand.
    sheet(selected+2, .34-.055*f.x, -.02-sway, .58, .66+sway, -.64, 1.7, .36);
    sheet(selected-2, -.226-.04*f.x, .05-sway, .586, -.55-sway*2, .32, 1.25, .46);
    sheet(selected-1, -.11-.024*f.x, -.035+sway, .72, -.25+sway, -.21, .76, .69);
    sheet(selected+1, .155-.05*f.x, .02-sway, .775, .32-sway, -.19, 1.5, .79);
    if (turn > .01) {
      sheet(selected + Math.sign(travel), .07*(1-turn), .01, .76+.045*turn, .23-.14*turn, -.15, .66, .98);
    }
    const bend = .89 + .31*Math.sin(t*.83) + turn*2.5;
    sheet(selected, .018*f.x - .89*travel, .012*f.y+sway-.21*turn, .798 + .21*turn,
      .103+sway+.076*f.x-.32*travel, -.12+.24*f.x-.59*travel, bend, 1, .07+.31*turn);
    if (!canvas.dataset.render) canvas.dataset.render = 'webgl';
  }
  return draw;
}

export function writing(root: HTMLElement) {
  const surface = root.querySelector<HTMLAnchorElement>('.editions')!;
  const canvas = surface.querySelector('canvas')!;
  const stories = [...root.querySelectorAll<HTMLElement>('[data-essay]')];
  const essays: Essay[] = stories.map(item => {
    const anchor = item.querySelector('a')!;
    return { title: anchor.textContent!.trim(), href: anchor.href, date: item.querySelector('time')!.textContent!.trim(), excerpt: item.dataset.essay! };
  });
  let render: ReturnType<typeof press>;
  let index = 0, travel = 0, drag = 0;
  let direction = 0;
  const fallback = surface.querySelector<HTMLElement>('.proof')!;
  function prepare() {
    try { render = press(canvas, essays); }
    catch (e) { console.warn('Using flat pages', e); }
  }
  function select(i: number) {
    index = (i + essays.length) % essays.length;
    const essay = essays[index];
    const focused = root.querySelector('[data-essay] :focus');
    stories[index].setAttribute('aria-hidden', 'false');
    if (focused) {
      const target = focused.closest('.journal-actions') ? (focused.classList.contains('journal-button') ? '.journal-button' : '.journal-link') : 'h2 a';
      stories[index].querySelector<HTMLAnchorElement>(target)!.focus({ preventScroll: true });
    }
    stories.forEach((story, n) => { if (n !== index) story.setAttribute('aria-hidden', 'true'); });
    surface.href = essay.href;
    surface.setAttribute('aria-label', 'Read ' + essay.title);
    fallback.querySelector('strong')!.textContent = essay.title;
    fallback.querySelector('small')!.textContent = essay.excerpt;
  }
  prepare();
  const clock = scene(root, f => {
    if (!f.moving || !render) {
      if (direction) select(index + direction);
      travel = direction = 0;
    } else if (direction) {
      travel += direction * (1.35 + 3.3*Math.abs(travel)) * f.dt;
      if (Math.abs(travel) >= 1) {
        select(index + direction);
        travel = direction = 0;
      }
    } else travel += (drag - travel) * (1 - Math.exp(-20*f.dt));
    render?.(f, index, travel);
  }, { ambient: !!render });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    render = undefined;
    delete canvas.dataset.render;
  });
  canvas.addEventListener('webglcontextrestored', () => { prepare(); clock.invalidate(); });
  function step(delta: number) {
    // Resolve an interrupted turn before accepting another key or swipe.
    if (direction) select(index + direction);
    if (render && clock.moving()) {
      direction = delta;
      if (Math.sign(travel) !== delta || Math.abs(travel) > .6) travel = 0;
    } else {
      select(index + delta);
      direction = travel = 0;
    }
    clock.invalidate();
  }
  surface.addEventListener('click', () => {
    if (direction) {
      select(index + direction);
      travel = direction = 0;
    }
  });
  arrows(root, step);
  swipe(surface, step, offset => { drag = -offset; });
}
