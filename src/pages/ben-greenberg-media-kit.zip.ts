import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import type { APIRoute } from 'astro';
import { bios, mediaPhotos, photoUsage } from '@/data/media';
import { PROFILE } from '@/data/profile';

export const prerender = true;

// Build a single static file. Originals go into the ZIP byte for byte.
export const GET: APIRoute = () => {
  const files: Record<string, Uint8Array> = {};
  for (const photo of mediaPhotos) {
    files['Photos/' + photo.file] = readFileSync('public/static/images/' + photo.file);
  }
  for (const bio of bios) files['Bios/' + bio.label + '.txt'] = strToU8(bio.text + '\n');
  files['Read me.txt'] = strToU8([
    PROFILE.name, PROFILE.site, PROFILE.email, '', photoUsage, '',
    ...mediaPhotos.map(photo => photo.file + '   ' + photo.caption), '',
  ].join('\n'));
  const archive = zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) });
  return new Response(new Uint8Array(archive), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="ben-greenberg-media-kit.zip"' },
  });
};
