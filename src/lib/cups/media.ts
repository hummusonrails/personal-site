// Photos and videos for the cup pages, kept in the database in parts small enough for one request each. Photos are
// converted to JPEG (at most 2400 px) in Ben's browser before upload; videos keep their format and get a poster frame.
import { all, get, one, run, now, type Row } from './db';

export const PART = 1_000_000;
export const MAX_PHOTO = 4_000_000;
export const MAX_VIDEO = 300 * 1024 * 1024;
const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm' };

export const listMedia = (everything = false) =>
  all(`SELECT * FROM cups_media WHERE complete = 1 AND kind != 'poster' ${everything ? '' : 'AND hidden = 0'} ORDER BY position, id`);

/**
 * A file name never used before: browsers keep media for a year, so a deleted file's name must not come back with
 * other bytes behind it.
 */
async function freeName(stem: string, ext: string) {
  const base = stem.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'media';
  let name: string;
  do name = `${base}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  while (await get('SELECT 1 FROM cups_media WHERE file = ?', name));
  return name;
}

/** Start an upload: a row that stays off the site until every part is in. */
export async function startMedia({ name, kind, size, caption }: { name: string; kind: string; size: number; caption?: string }) {
  if (!['photo', 'video', 'poster'].includes(kind)) throw new Error('Not a photo or video.');
  if (!(size > 0) || size > (kind === 'video' ? MAX_VIDEO : MAX_PHOTO)) throw new Error(kind === 'video' ? 'Videos must be under 300 MB.' : 'That photo is too large.');
  const ext = kind === 'video' ? (/\.webm$/i.test(name) ? '.webm' : '.mp4') : '.jpg';
  const file = await freeName(kind === 'poster' ? `${name}-poster` : name, ext);
  const position = (await one('SELECT MAX(position) n FROM cups_media')) + 1;
  await run('INSERT INTO cups_media (file, kind, type, size, caption, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    file, kind, TYPES[ext], size, String(caption || '').slice(0, 200) || null, position, now());
  return (await get('SELECT * FROM cups_media WHERE file = ?', file))!;
}

export async function addPart(id: number, n: number, bytes: Uint8Array) {
  const m = await get('SELECT * FROM cups_media WHERE id = ? AND complete = 0', id);
  if (!m) throw new Error('No upload in progress.');
  if (!Number.isInteger(n) || n < 0 || n * PART >= m.size || bytes.length > PART) throw new Error('Bad part.');
  await run('INSERT INTO cups_media_parts (media_id, n, bytes) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET bytes = excluded.bytes', id, n, bytes);
}

/** Every part is in: check the size and show it (with its poster, for a video). */
export async function finishMedia(id: number, posterId?: number) {
  const m = await get('SELECT * FROM cups_media WHERE id = ?', id);
  if (!m) throw new Error('No such upload.');
  const got = await one('SELECT SUM(length(bytes)) n FROM cups_media_parts WHERE media_id = ?', id);
  if (got !== m.size) throw new Error(`Only ${got} of ${m.size} bytes arrived. Try the upload again.`);
  const head = bytesOf((await get('SELECT bytes FROM cups_media_parts WHERE media_id = ? AND n = 0', id))!.bytes);
  const isType = m.type === 'image/jpeg' ? head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
    : m.type === 'video/webm' ? head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3
    : String.fromCharCode(...head.subarray(4, 8)) === 'ftyp';
  if (!isType) {
    await removeMedia(id);
    throw new Error(m.type === 'image/jpeg' ? "That file isn't a photo the site can show." : "That file isn't an MP4, MOV or WebM video.");
  }
  const poster = posterId ? await get("SELECT file FROM cups_media WHERE id = ? AND kind = 'poster' AND complete = 1", posterId) : null;
  await run('UPDATE cups_media SET complete = 1, poster = ? WHERE id = ?', poster?.file || null, id);
  return m;
}

/** Delete a file and its poster. */
export async function removeMedia(id: number) {
  const m = await get('SELECT * FROM cups_media WHERE id = ?', id);
  if (!m) return;
  const ids = [id, ...(m.poster ? (await all('SELECT id FROM cups_media WHERE file = ?', m.poster)).map((r) => r.id) : [])];
  for (const i of ids) {
    await run('DELETE FROM cups_media_parts WHERE media_id = ?', i);
    await run('DELETE FROM cups_media WHERE id = ?', i);
  }
  return m;
}

export async function moveMedia(id: number, dir: string) {
  const rows = await listMedia(true);
  const i = rows.findIndex((r) => r.id === id);
  const j = i + (dir === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  for (const [k, r] of rows.entries()) await run('UPDATE cups_media SET position = ? WHERE id = ?', k + 1, r.id);
}

/** Uploads that never finished, left from a closed tab: cleared after a day. */
export async function clearStale() {
  const stale = await all('SELECT id FROM cups_media WHERE complete = 0 AND created_at < ?', new Date(Date.now() - 864e5).toISOString());
  for (const r of stale) await removeMedia(r.id);
}

const bytesOf = (v: unknown) => (v instanceof ArrayBuffer ? new Uint8Array(v) : (v as Uint8Array));

/** Serve a file: a photo whole, a video one part per range request, as browsers ask for them. */
export async function serveMedia(file: string, request: Request): Promise<Response> {
  const m: Row | undefined = await get('SELECT * FROM cups_media WHERE file = ? AND complete = 1', file);
  if (!m) return new Response('Not found', { status: 404 });
  const headers: Record<string, string> = {
    'Content-Type': m.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable',
    // Vercel's edge keeps a copy for five minutes only, so a file deleted in the admin is gone from the site soon after.
    'Vercel-CDN-Cache-Control': 'max-age=300',
  };
  if (m.kind !== 'video') {
    const parts = (await all('SELECT bytes FROM cups_media_parts WHERE media_id = ? ORDER BY n', m.id)).map((p) => bytesOf(p.bytes));
    const body = new Uint8Array(m.size);
    let at = 0;
    for (const p of parts) { body.set(p, at); at += p.length; }
    return new Response(body as BodyInit, { headers: { ...headers, 'Content-Length': String(m.size) } });
  }
  headers['Accept-Ranges'] = 'bytes';
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  const start = range ? Number(range[1]) : 0;
  if (start >= m.size) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${m.size}` } });
  const n = Math.floor(start / PART);
  const p = await get('SELECT bytes FROM cups_media_parts WHERE media_id = ? AND n = ?', m.id, n);
  const chunk = bytesOf(p!.bytes);
  const askedEnd = range && range[2] ? Number(range[2]) : m.size - 1;
  const end = Math.min(askedEnd, n * PART + chunk.length - 1, m.size - 1);
  const body = chunk.subarray(start - n * PART, end - n * PART + 1);
  return new Response(body as BodyInit, {
    status: 206,
    headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${m.size}`, 'Content-Length': String(body.length) },
  });
}
