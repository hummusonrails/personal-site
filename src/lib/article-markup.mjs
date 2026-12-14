import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import sharp from 'sharp';
import remoteImages from '../data/article-images.json' with { type: 'json' };

// The first two numbers are the original dimensions. Any remaining widths
// are smaller WebP responses checked against the original DEV upload.
function remoteSize(src) {
  const dimensions = remoteImages[src];
  if (!Array.isArray(dimensions)) return;
  const [width, height, ...widths] = dimensions;
  const srcset = widths.map(w => {
    const h = Math.round(height * w / width);
    return `https://media2.dev.to/dynamic/image/width=${w},height=${h},fit=cover,gravity=auto,format=webp/${encodeURIComponent(src)} ${w}w`;
  }).join(', ');
  return { width, height, srcset };
}

// The original files remain available to Markdown and existing external links.
// Read dimensions locally, without making builds depend on image hosts.
export async function articleImages() {
  const dir = 'public/static/images/posts/';
  const images = new Map();
  for (const file of await readdir(dir, { recursive: true })) {
    if (!/\.(png|jpe?g|webp)$/i.test(file)) continue;
    const { width, height } = await sharp(dir + file).metadata();
    const preview = (await stat(dir + file)).size > 256 * 1024
      ? 'post-' + file.replaceAll('/', '-') + '.webp' : undefined;
    images.set('/static/images/posts/' + file, { width, height, preview });
  }
  return images;
}

export const articleMarkup = {
  name: 'article-markup',
  hooks: {
    async 'astro:config:setup'({ config }) {
      const images = await articleImages();
      const options = config.markdown.processor.options;
      // Astro caches rendered Markdown by file and serialized configuration.
      // The visitor's code and the dimensions in its closure are invisible to
      // that cache, so track them explicitly for incremental builds.
      options.articleMarkupDigest = createHash('sha256')
        .update(await readFile('src/lib/article-markup.mjs'))
        .update(JSON.stringify(remoteImages))
        .update(JSON.stringify([...images]))
        .digest('hex');
      options.hastPlugins.push(() => {
        // The layout already supplies h1. Imported posts start at different
        // levels. Preserve their nesting and leave heading IDs unchanged.
        const levels = [];
        return {
          name: 'article-markup',
          element: {
            filter: ['img', 'iframe', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
            visit(node, ctx) {
              if (node.tagName.startsWith('h')) {
                const level = Number(node.tagName[1]);
                while (levels.at(-1) >= level) levels.pop();
                levels.push(level);
                const tag = 'h' + Math.min(6, levels.length + 1);
                if (node.tagName !== tag) ctx.setField(node, 'tagName', tag);
                return;
              }
              const props = node.properties;
              const parent = ctx.parent(node);
              const cover = node.tagName === 'img' && parent.tagName === 'p' &&
                ctx.indexOf(node) === 0 && ctx.indexOf(parent) === 0;
              if (!props.loading) ctx.setProperty(node, 'loading', cover ? 'eager' : 'lazy');
              if (node.tagName !== 'img') return;
              if (!props.decoding) ctx.setProperty(node, 'decoding', 'async');
              const size = images.get(props.src) ?? remoteSize(props.src);
              if (!props.srcSet && (size?.preview || size?.srcset)) {
                ctx.setProperty(node, 'srcSet', size.srcset || '/previews/' + size.preview);
                if (size.srcset) ctx.setProperty(node, 'sizes', '(min-width: 980px) 896px, 92vw');
                ctx.setProperty(node, 'onError', "this.onerror=null;this.removeAttribute('srcset')");
              }
              if (size && !props.width && !props.height) {
                ctx.setProperty(node, 'width', size.width);
                ctx.setProperty(node, 'height', size.height);
              }
            },
          },
        };
      });
    },
  },
};
