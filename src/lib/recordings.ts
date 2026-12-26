export function recordingId(link: string) {
  const url = new URL(link);
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1)
    : /^(www\.)?youtube\.com$/.test(url.hostname)
      ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:live|embed)\/([^/]+)/)?.[1]
      : null;
  return id && /^[\w-]{11}$/.test(id) ? id : undefined;
}

// Links still work if scripting or embedded video is unavailable.
export function recordingPlayer(link: HTMLAnchorElement) {
  const { youtubeId, title, conference } = link.dataset;
  const url = new URL(`https://www.youtube.com/embed/${youtubeId}`);
  url.searchParams.set('autoplay', '1');
  const start = new URL(link.href).searchParams.get('t')?.match(/^(\d+)s?$/)?.[1];
  if (start) url.searchParams.set('start', start);

  const player = document.createElement('iframe');
  player.title = `${title} - ${conference}`;
  player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
  player.allowFullscreen = true;
  player.src = url.href;
  return player;
}
