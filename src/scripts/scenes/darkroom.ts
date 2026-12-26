import { linkProgram } from './gl';
import { scene, type SceneFrame } from './scene';
import { arrows, swipe } from './swipe';
import vertex from './strip.vert.glsl?raw';
import fragment from './strip.frag.glsl?raw';

interface Print {
  caption: HTMLElement;
  source: string;
  full: string;
  width: number;
  alt: string;
  image: HTMLImageElement;
}

// Ease the bend on wide screens so the negative continues out of frame.
function curvature(aspect: number) {
  return Math.max(.08, Math.min(.36, 4 / (aspect * aspect) - .18));
}

function filmstrip(canvas: HTMLCanvasElement, prints: Print[]) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, depth: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = linkProgram(gl, vertex, fragment);
  gl.useProgram(program);
  const uniform = (key: string) => gl.getUniformLocation(program, key);
  const sheet = uniform('sheet'), tilt = uniform('tilt'), aspect = uniform('aspect');
  const phase = uniform('phase'), key = uniform('key'), curve = uniform('curve');
  const textures = new Map<HTMLImageElement, WebGLTexture>();

  function expose(image: HTMLImageElement) {
    if (!image.complete || !image.naturalWidth) return;
    const gpu = gl!;
    const existing = textures.get(image);
    if (existing) return existing;
    const texture = gpu.createTexture();
    gpu.bindTexture(gpu.TEXTURE_2D, texture);
    gpu.texImage2D(gpu.TEXTURE_2D, 0, gpu.RGBA, gpu.RGBA, gpu.UNSIGNED_BYTE, image);
    gpu.generateMipmap(gpu.TEXTURE_2D);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_MIN_FILTER, gpu.LINEAR_MIPMAP_LINEAR);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_WRAP_S, gpu.CLAMP_TO_EDGE);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_WRAP_T, gpu.CLAMP_TO_EDGE);
    textures.set(image, texture);
    return texture;
  }

  return (f: SceneFrame, index: number, offset: number) => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(2, devicePixelRatio, Math.sqrt(1_650_000 / (width*height)));
    const w = Math.round(width*scale), h = Math.round(height*scale);
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(aspect, width / height);
    gl.uniform1f(curve, curvature(width / height));
    gl.uniform1f(phase, f.time * .46);
    gl.uniform2f(tilt, f.x, f.y);
    const draw = (n: number, x: number) => {
      const print = prints[n];
      const texture = expose(print.image);
      if (!texture) return false;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform2f(sheet, x, print.width);
      gl.uniform1f(key, Math.exp(-x*x*1.8));
      gl.drawArrays(gl.TRIANGLES, 0, 6*48);
      return true;
    };
    const visible = draw(index, offset);
    for (const dir of [-1,1]) {
      let edge = offset + dir * prints[index].width * .5;
      for (let i=1; i<prints.length && dir*edge < Math.min(2.9,width/height); i++) {
        const n = (index+i*dir+prints.length)%prints.length;
        draw(n, edge+dir*prints[n].width*.5);
        edge += dir*prints[n].width;
      }
    }
    if (!visible) delete canvas.dataset.render;
    else if (!canvas.dataset.render) canvas.dataset.render = 'webgl';
  };
}

export function darkroom(root: HTMLElement) {
  const film = root.querySelector<HTMLAnchorElement>('.film')!;
  const fallback = film.querySelector<HTMLImageElement>('.proof')!;
  const canvas = film.querySelector('canvas')!;
  const viewer = document.querySelector<HTMLDialogElement>('.enlarger')!;
  const photo = viewer.querySelector('img')!;
  const download = root.querySelector<HTMLAnchorElement>('.download')!;
  const original = viewer.querySelector('a')!;
  const links = document.querySelectorAll<HTMLAnchorElement>('.mk-photo');
  const prints: Print[] = [...root.querySelectorAll<HTMLElement>('[data-photo]')].map((caption, i) => ({
    caption, source: caption.dataset.photo!, full: links[i].href,
    width: .054 + .816*.893*Number(caption.dataset.width)/Number(caption.dataset.height),
    alt: caption.dataset.alt!, image: new Image(),
  }));

  let render: ReturnType<typeof filmstrip>;
  let index = 0, drag = 0, offset = 0;
  function setup() {
    try { render = filmstrip(canvas, prints); }
    catch (e) { console.warn('Using individual photo previews', e); }
  }
  setup();
  const clock = scene(root, f => {
    offset = f.moving ? offset + (drag - offset)*(1 - Math.exp(-11*f.dt)) : 0;
    render?.(f, index, offset);
  }, { ambient: !!render });

  function develop() {
    for (const print of prints) {
      if (!print.image.src) {
        print.image.onload = clock.invalidate;
        print.image.src = print.source;
      }
    }
  }
  if (render) develop();
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    render = undefined;
    delete canvas.dataset.render;
  });
  canvas.addEventListener('webglcontextrestored', () => { setup(); develop(); clock.invalidate(); });

  function enlarge() {
    const print = prints[index];
    photo.src = print.full;
    photo.alt = print.alt;
    original.href = print.full;
    viewer.querySelector('p')!.textContent = print.caption.textContent;
  }
  function select(delta: number) {
    const prev = prints[index];
    const dir = Math.sign(delta);
    for (let i = 0; i < Math.abs(delta); i++) {
      const next = (index + dir + prints.length) % prints.length;
      offset += dir * (prints[index].width + prints[next].width) * .5;
      index = next;
    }
    const print = prints[index];
    if (!clock.moving() || viewer.open || Math.abs(offset) > 3) offset = 0;
    prev.caption.hidden = true;
    print.caption.hidden = false;
    film.href = download.href = print.full;
    fallback.src = print.source;
    fallback.alt = print.alt;
    if (viewer.open) enlarge();
    clock.invalidate();
  }
  arrows(root, select);
  arrows(viewer, select);
  swipe(film, select, ratio => { drag = ratio * film.clientWidth / film.clientHeight; });
  swipe(photo, select);
  film.addEventListener('click', event => {
    if (!viewer.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (event.detail && canvas.dataset.render) {
      // Invert the strip's centerline projection, then walk the actual print
      // widths. A wide monitor can show several photos on each side.
      const { left, width, height } = film.getBoundingClientRect();
      const u = (event.clientX - left - width / 2) / height;
      const x = u / Math.sqrt(Math.max(.01, 1 - curvature(width / height) * u * u)) - offset;
      const dir = Math.sign(x);
      let delta = 0, edge = prints[index].width * .5;
      while (edge < Math.abs(x) && Math.abs(delta) < prints.length - 1) {
        delta += dir;
        edge += prints[(index + delta + prints.length) % prints.length].width;
      }
      if (delta) return select(delta);
    }
    offset = 0;
    enlarge();
    viewer.showModal();
  });
  viewer.querySelector('button.close')!.addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => { clock.invalidate(); film.focus({ preventScroll: true }); });
}
