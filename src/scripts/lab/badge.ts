import { linkBadge } from './register';
import { lanyard } from './lanyard';

function print(canvas: HTMLCanvasElement, name: string, visits: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const greeting = visits > 1 ? 'Welcome back,' : 'Hello,';
  canvas.setAttribute('aria-label', greeting + ' ' + name + (visits ? '. Visit ' + visits : ''));
  // Everything on the paper is drawn locally, including a distinct field of
  // contour lines for each name. The download uses the same print at 4×.
  let phase = 0;
  for (const ch of name) phase += ch.codePointAt(0)! * .43;
  ctx.fillStyle = '#f8f1e6';
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.roundRect(w * .4, 48, w * .2, 32, 16);
  ctx.fillStyle = '#14151a';
  ctx.fill();
  ctx.font = '500 82px Sohne, sans-serif';
  ctx.fillText(greeting, 60, 199);
  const font = (size: number) => size + 'px Anton, sans-serif';
  ctx.font = font(273);
  const box = ctx.measureText(name);
  const size = Math.floor(273 * Math.min(1, (w - 110) / box.width,
    280 / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent)));
  ctx.font = font(size);
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText(name);
  ctx.fillText(name, 54, 380 + (up - down) / 2, w - 108);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 546, w, 502);
  ctx.clip();
  ctx.fillStyle = '#11132a';
  ctx.fillRect(0, 546, w, 502);
  const ribbon = ctx.createLinearGradient(0, 0, w, 280);
  ribbon.addColorStop(0, '#ff531c');
  ribbon.addColorStop(.52, '#ffc576');
  ribbon.addColorStop(.79, '#96c9ff');
  ribbon.addColorStop(1, '#5478ff');
  ctx.strokeStyle = ribbon;
  ctx.lineWidth = 4;
  for (let line = 0; line < 48; line++) {
    const z = line / 47;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const y = 615 + z * 360 + 120 * Math.sin(x / 235 + z * 3 + phase)
        + 56 * Math.cos(x / 94 - z * 2.7 + phase * .17);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#14151a';
  ctx.font = '500 48px Sohne, sans-serif';
  ctx.fillText('@hummusonrails', 53, 1130);
  const count = visits ? 'Visit ' + visits : 'Guest';
  ctx.fillText(count, w - 53 - ctx.measureText(count).width, 1130);
}

export async function badge(panel: HTMLElement, motion: () => boolean) {
  const canvas = panel.querySelector('canvas')!;
  const form = panel.querySelector('form')!;
  const input = form.querySelector('input')!;
  const checkIn = form.querySelector('button')!;
  const status = panel.querySelector('[role=status]')!;
  const save = panel.querySelector<HTMLButtonElement>('[data-save]')!;
  const clear = panel.querySelector<HTMLButtonElement>('[data-reset]')!;
  const swing = lanyard(panel.querySelector('.swing')!, motion);
  let name = input.value, visits = 0;
  print(canvas, name, visits);
  void Promise.all([document.fonts.load('160px Anton'), document.fonts.load('500 48px Sohne')])
    .then(() => print(canvas, name, visits)).catch(() => { /* Use browser fonts. */ });

  async function load(file: string) {
    const response = await fetch('/wasm/' + file + '.wasm');
    if (!response.ok) throw Error();
    return WebAssembly.compile(await response.arrayBuffer());
  }
  let list: ReturnType<typeof linkBadge>;
  let runtime = 'Rust + Go';
  try {
    const [rust, go] = await Promise.all([load('hello'), load('registry')]);
    list = linkBadge(rust, go);
  } catch {
    runtime = 'JavaScript fallback';
    const names = new Map<string, number>();
    list = {
      visit(value) {
        if (!names.has(value) && names.size >= 128) return 0;
        const n = (names.get(value) || 0) + 1;
        names.set(value, n);
        return n;
      },
      clear() { names.clear(); },
    };
  }
  checkIn.disabled = false;
  status.textContent = runtime + ' · The list stays in this tab.';
  form.addEventListener('submit', event => {
    event.preventDefault();
    const next = input.value.trim().normalize('NFC');
    if (!next || /[\p{Cc}\p{Cf}]/u.test(next)) {
      status.textContent = 'Enter a short name to check in.';
      return;
    }
    const n = list.visit(next);
    if (!n) {
      status.textContent = 'The list is full. Clear it to start over.';
      return;
    }
    name = next;
    visits = n;
    print(canvas, name, visits);
    status.textContent = runtime + ' · ' + canvas.getAttribute('aria-label');
    save.disabled = clear.disabled = false;
    swing();
  });
  clear.addEventListener('click', () => {
    list.clear();
    name = input.value = 'Ada';
    visits = 0;
    print(canvas, name, visits);
    save.disabled = clear.disabled = true;
    status.textContent = 'List cleared.';
    input.focus();
  });
  save.addEventListener('click', () => {
    canvas.toBlob(blob => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'workshop-badge.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  });
}
