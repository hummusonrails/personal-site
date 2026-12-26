/** Print one edition directly into a texture. The article, date and links
 * are also real HTML. No screenshots and no network request for the art. */
export type Essay = { title: string; date: string; excerpt: string; href: string };

export function printPage(ctx: CanvasRenderingContext2D, essay: Essay, index: number) {
  const w = 900, h = 1250;
  ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0);
  ctx.fillStyle = '#fff8e9';
  ctx.fillRect(0, 0, w, h);

  const ink = '#181717';
  const rule = (y: number, width = 2) => ctx.fillRect(55, y, 790, width);
  function wrap(s: string, width: number) {
    const lines = [];
    let line = '';
    for (const word of s.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.font = 'italic 46px Georgia, serif';
  ctx.fillText('Ben Greenberg', 55, 84);
  ctx.textAlign = 'right';
  ctx.font = '28px Georgia, serif';
  ctx.fillText(essay.date, 845, 84);
  rule(105, 4);
  rule(114, 1);
  ctx.textAlign = 'left';
  let size = 96;
  let lines;
  do {
    ctx.font = 'bold ' + size + 'px Georgia, serif';
    lines = wrap(essay.title, 792);
    if (size * lines.length <= 348 && lines.every(line => ctx.measureText(line).width <= 800)) break;
    size -= 2;
  } while (size > 38);
  lines.forEach((line, i) => ctx.fillText(line, 52, 131 + size * (.94 + i), 798));
  const top = 173 + lines.length * size;
  rule(top - 10);
  illustration(ctx, top + 15, 847 - top, new URL(essay.href).pathname);
  rule(888);

  ctx.fillStyle = ink;
  ctx.font = '25px Georgia, serif';
  const columns = wrap(essay.excerpt, 377);
  const n = Math.min(8, Math.ceil(columns.length / 2));
  columns.slice(0,n*2).forEach((line, i) => {
    if (i === n*2 - 1 && columns.length > n*2) line = line.replace(/[.,]?$/, '…');
    ctx.fillText(line, i < n ? 55 : 466, 937 + 31 * (i%n), 380);
  });
  rule(1184, 3);
  ctx.font = '24px Georgia, serif';
  ctx.fillText('bengreenberg.dev', 55, 1222);
  ctx.textAlign = 'right';
  ctx.fillText(String(index + 1).padStart(2, '0'), 845, 1222);
}

// A two-ink, plotter-style landscape. Each issue gets a different waveform.
export function illustration(ctx: CanvasRenderingContext2D, top: number, height: number, path: string) {
  // Keep each landscape with its article as new stories get published.
  const slug = path.split('/').filter(Boolean).pop() || '';
  const seed = Array.from(slug).reduce((n, c) => (35 * n + c.charCodeAt(0)) >>> 0, 0) % 360;
  const edition = seed % 5;
  const accent = ['#fb4d18','#096db7','#df2c1e','#1c8b79','#dc731a'][edition];
  ctx.save();
  ctx.translate(55, top);
  ctx.scale(790, height);
  ctx.beginPath();
  ctx.rect(0, 0, 1, 1);
  ctx.clip();
  ctx.beginPath();
  const radius = Math.min(.183, .38 * height / 790);
  ctx.ellipse(.66 - .25 * (seed % 2), .42, radius, radius * 790 / height, 0, 0, 2*Math.PI);
  ctx.fillStyle = accent;
  ctx.fill();
  const ridge = (x: number, depth: number) => {
    const a = x * (7 + edition*.8) + seed * Math.PI / 180;
    const hill = Math.sin(a-depth*2.7)*.19 + Math.sin(2.3*a+2.6*depth)*.07 + Math.sin(4.1*a+depth*13.)*.021;
    return .44 + depth * .7 - hill - .088*Math.cos(.7*a+depth*9.);
  };
  const rows = height < 180 ? 17 : 57;
  for (let i = 0; i <= rows; i++) {
    ctx.beginPath();
    for (let j = 0; j <= 200; j++) {
      const x = j/200;
      ctx.lineTo(x, ridge(x, i/rows));
    }
    ctx.lineTo(1, 2);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fillStyle = '#161517';
    ctx.fill();
    ctx.lineWidth = rows === 17 ? .009 : .0023;
    ctx.strokeStyle = i % (rows === 17 ? 5 : 9) === 3 ? accent : '#fff5e1';
    ctx.stroke();
  }
  ctx.restore();
}
