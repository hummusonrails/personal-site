import { columns, rows } from '@/lib/life';

// Both surfaces edit one board. The stage uses the inverse of its optical
// projection, so dragging always follows the same cells as the light shader.
export function boardInput(
  surface: HTMLCanvasElement,
  board: Uint8Array,
  cursor: { x: number; y: number },
  pause: () => void,
  draw: () => void,
  describe: () => void,
  toBoard: (x: number, y: number) => number,
) {
  let paint: { id: number; value: number; x: number; y: number } | undefined;

  function point(e: PointerEvent) {
    const rect = surface.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const v = toBoard(u, (e.clientY - rect.top) / rect.height);
    return {
      x: Math.min(columns - 1, Math.floor(u * columns)),
      y: Math.min(rows - 1, Math.max(0, Math.floor(v * rows))),
    };
  }
  surface.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary) return;
    pause();
    surface.setPointerCapture(e.pointerId);
    const { x, y } = point(e);
    paint = { x, y, id: e.pointerId, value: 1 - board[y * columns + x] };
    board[y * columns + x] = paint.value;
    Object.assign(cursor, { x, y });
    draw();
  });
  surface.addEventListener('pointermove', e => {
    if (!paint || e.pointerId !== paint.id) return;
    const { x, y } = point(e);
    // Fill intervening cells on quick pen or touch swipes.
    const dx = x - paint.x;
    const dy = y - paint.y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    if (!steps) return;
    for (let i = 1; i <= steps; i++) {
      board[Math.round(paint.y + dy * i / steps) * columns + Math.round(paint.x + dx * i / steps)] = paint.value;
    }
    Object.assign(cursor, { x, y });
    Object.assign(paint, cursor);
    draw();
  });
  surface.addEventListener('lostpointercapture', () => { paint = undefined; });
  surface.addEventListener('focus', () => { draw(); describe(); });
  surface.addEventListener('blur', draw);
  surface.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowLeft': cursor.x = (cursor.x + columns - 1) % columns; break;
      case 'ArrowRight': cursor.x = (cursor.x + 1) % columns; break;
      case 'ArrowUp': cursor.y = (cursor.y + rows - 1) % rows; break;
      case 'ArrowDown': cursor.y = (cursor.y + 1) % rows; break;
      case ' ':
      case 'Enter': board[cursor.y * columns + cursor.x] ^= 1; break;
      default: return;
    }
    e.preventDefault();
    pause();
    draw();
    describe();
  });
}
