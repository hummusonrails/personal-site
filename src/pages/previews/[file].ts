import type { APIRoute, GetStaticPaths } from 'astro';
import { join } from 'node:path';
import { statSync } from 'node:fs';
import sharp from 'sharp';
import { gallery, galleryWidths } from '@/data/gallery';
import { mediaPhotos } from '@/data/media';
import { featuredShorts, featuredVideos } from '@/data/youtube';
import { articleImages } from '@/lib/article-markup.mjs';

// Render only these derivatives, at build time. The press kit and existing
// external links keep pointing to the untouched full-resolution originals.
export const prerender = true;
export const getStaticPaths: GetStaticPaths = async () => [
  ...[420, 680, 880, 1240].map(width => ({
    params: { file: `event-${width}.avif` },
    props: { source: 'ben-event.webp', width },
  })),
  ...[440, 720, 1080, 1422].map(width => ({
    params: { file: `stage-${width}.avif` },
    props: { source: 'ben.jpeg', width },
  })),
  ...gallery.flatMap(photo => galleryWidths(photo.width).map(width => ({
    params: { file: `gallery-${photo.file}-${width}.avif` },
    props: { source: photo.file, width, quality: 56 },
  }))),
  ...[180, 300, 480].map(width => ({
    params: { file: `book-${width}.avif` },
    props: { source: 'book_cover.png', width, quality: 60 },
  })),
  ...mediaPhotos.map(({ file, width }) => ({
    params: { file: file + '.webp' },
    props: { source: file, width: Math.min(width, 620) },
  })),
  // hqdefault.jpg includes letterboxing. Encode only the area the cards show.
  ...[...featuredVideos, ...featuredShorts].map(({ id }) => ({
    params: { file: `youtube-${id}.avif` },
    props: {
      source: `youtube/${id}.jpg`,
      ...(featuredShorts.some(short => short.id === id) ? { width: 203, height: 360 } : { width: 480, height: 270 }),
      quality: 53,
    },
  })),
  ...Array.from(await articleImages()).flatMap(([path, { preview, width }]) => preview ? [{
    params: { file: preview },
    props: { source: path.slice('/static/images/'.length), width, quality: 85 },
  }] : []),
  { params: { file: 'avatar.webp' }, props: { source: 'about_image.png', width: 96, height: 96 } },
];

// Astro runs prerender routes on every request in development. Avoid making
// the image encoder compete with the page and its demos on each reload.
const previews = new Map<string, Uint8Array<ArrayBuffer>>();

export const GET: APIRoute = async ({ params, props }) => {
  const { source, width, height, quality } = props;
  const path = join(process.cwd(), 'public/static/images', source);
  const key = import.meta.env.DEV ? params.file + ':' + statSync(path).mtimeMs : '';
  const avif = params.file?.endsWith('.avif');
  let bytes = previews.get(key);
  if (!bytes) {
    const image = sharp(path).rotate().resize({ width, height });
    const preview = avif ? image.avif({ quality: quality ?? 52, effort: 4 }) : image.webp({ quality: quality ?? 78 });
    bytes = new Uint8Array(await preview.toBuffer());
    if (key) {
      if (previews.size >= 40) previews.delete(previews.keys().next().value!);
      previews.set(key, bytes);
    }
  }
  return new Response(bytes, { headers: { 'Content-Type': avif ? 'image/avif' : 'image/webp' } });
};
