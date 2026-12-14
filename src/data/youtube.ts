// Public selections from @HummusOnRails for the first render and feed outages.
// Keep the matching hqdefault.jpg files in public/static/images/youtube.
export const featuredVideos = [
  { id: 'PGXGYCHC54I', title: 'MCP Inspector 2.17 fails empty skills. The wrong skill still passes.', published: '2026-12-02T09:24:16.000Z' },
  { id: 'RUIlBLA8e6E', title: 'Codex Cloud has a desktop. I gave it a browser game to play.', published: '2026-12-01T11:36:36.000Z' },
  { id: '4ATI1PPBljY', title: 'Astra vs Sol: 10 Minutes. One Prompt. Ship or Fail.', published: '2026-11-23T07:25:34.000Z' },
];

export const featuredShorts = [
  { id: 'cZC1NXpBYL0', title: 'I tested GPT-6.3 Astra on my Monday problem' },
  { id: '_F66KFEPnNg', title: 'Codex Cloud plays a browser game and scores 34' },
  { id: 'vYV1gY1Qqyg', title: 'Codex Cloud localhost:3000 is the cloud machine, not your Mac' },
  { id: 'yDu3erbHo64', title: 'Codex Cloud plays the browser game it built, Hummus Rush' },
  { id: 'mflznWKPEs4', title: 'Astra Beats Sol on Output Token Efficiency' },
  { id: 'WiyDf4JsCQ4', title: 'Astra Spots Its Blocked Spawn, Ships in 9:23' },
];

const local = new Set([...featuredVideos, ...featuredShorts].map(({ id }) => id));
export function thumbnailUrl(id: string) {
  return local.has(id) ? `/static/images/youtube/${id}.jpg` : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function thumbnailPreview(id: string) {
  return local.has(id) ? `/previews/youtube-${id}.avif` : undefined;
}
