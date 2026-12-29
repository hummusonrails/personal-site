// Cup admin in the browser: the photo and video upload, and a confirm step before a delete.
const API = '/api/admin/cups';
const PART = 1_000_000;
const MAX_PHOTO = 4_000_000;
const MAX_SIDE = 2400;

async function post(path: string, body: BodyInit, type = 'application/json') {
  const res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'Content-Type': type }, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `The upload stopped (${res.status}).`);
  return data;
}

/** Any photo the browser can open, as a JPEG at most 2400 px on its longer side and under 4 MB. */
async function toJpeg(file: File | Blob, maxSide = MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.84, 0.75, 0.65]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_PHOTO) return blob;
  }
  throw new Error('That photo is too large even after resizing.');
}

/** A frame from the video's first second, for its poster. Null when the browser can't play the file. */
function posterOf(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const done = (b: Blob | null) => { URL.revokeObjectURL(url); resolve(b); };
    video.muted = true;
    video.preload = 'auto';
    video.onloadeddata = () => { video.currentTime = Math.min(1, video.duration / 2 || 0); };
    video.onseeked = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => done(b), 'image/jpeg', 0.82);
    };
    video.onerror = () => done(null);
    setTimeout(() => done(null), 15000);
    video.src = url;
  });
}

async function send(blob: Blob, name: string, kind: string, caption: string, onPart: (n: number, of: number) => void, poster?: number) {
  const { id } = await post('media/start', JSON.stringify({ name, kind, size: blob.size, caption }));
  const parts = Math.ceil(blob.size / PART);
  for (let n = 0; n < parts; n++) {
    onPart(n, parts);
    await post(`media/${id}/part/${n}`, blob.slice(n * PART, (n + 1) * PART), 'application/octet-stream');
  }
  await post(`media/${id}/done`, JSON.stringify(poster ? { poster } : {}));
  return id as number;
}

function mountUpload(form: HTMLFormElement) {
  const status = form.querySelector<HTMLElement>('[data-upload-status]')!;
  const button = form.querySelector('button')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const files = [...(form.elements.namedItem('files') as HTMLInputElement).files!];
    const caption = (form.elements.namedItem('caption') as HTMLInputElement).value.trim();
    if (!files.length) return;
    button.disabled = true;
    const failed: string[] = [];
    let added = 0;
    for (const [i, file] of files.entries()) {
      const label = files.length > 1 ? `${file.name} (${i + 1} of ${files.length})` : file.name;
      try {
        if (file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(file.name)) {
          if (file.size > 300 * 1024 * 1024) throw new Error('videos must be under 300 MB');
          status.textContent = `Making a poster for ${label}…`;
          const frame = await posterOf(file);
          const poster = frame ? await send(frame, file.name, 'poster', '', () => {}) : undefined;
          await send(file, file.name, 'video', caption, (n, of) => { status.textContent = `Uploading ${label}: part ${n + 1} of ${of}…`; }, poster);
        } else {
          status.textContent = `Resizing ${label}…`;
          let jpeg: Blob;
          try { jpeg = await toJpeg(file); } catch { throw new Error("this browser can't open it; try Safari, or export it as a JPEG"); }
          await send(jpeg, file.name, 'photo', caption, () => { status.textContent = `Uploading ${label}…`; });
        }
        added++;
      } catch (err) {
        failed.push(`${file.name} (${(err as Error).message})`);
      }
    }
    const params = new URLSearchParams(failed.length
      ? { err: `${added ? `Added ${added}. ` : ''}Couldn't add ${failed.join(', ')}` }
      : { ok: `Added ${added} file${added === 1 ? '' : 's'}.` });
    location.href = `${location.pathname}?${params}`;
  });
}

export function mountCupsAdmin() {
  const upload = document.querySelector<HTMLFormElement>('[data-media-upload]');
  if (upload) mountUpload(upload);
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-confirm]');
    if (!b) return;
    if (b.dataset.armed) {
      // A double click is still one decision.
      if (Date.now() - Number(b.dataset.armed) < 500) e.preventDefault();
      return;
    }
    e.preventDefault();
    const label = b.textContent;
    const note = document.createElement('span');
    note.className = 'hint confirm-note';
    note.setAttribute('role', 'alert');
    note.textContent = b.dataset.confirm!;
    b.parentElement!.append(note);
    b.dataset.armed = String(Date.now());
    b.textContent = 'Delete now';
    setTimeout(() => { delete b.dataset.armed; b.textContent = label; note.remove(); }, 8000);
  });
  // Drop the one-time message from the address, so a reload doesn't show it again.
  const url = new URL(location.href);
  if (url.searchParams.has('ok') || url.searchParams.has('err')) {
    url.searchParams.delete('ok'); url.searchParams.delete('err');
    history.replaceState(null, '', url);
  }
}
