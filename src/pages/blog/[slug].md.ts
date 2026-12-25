import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { getAuthor } from '@/lib/local-data';
import { canonicalFor, pageUrl, siteName } from '@/lib/site-url';

// Serve the published article body without private frontmatter or site chrome.
// Keep the HTML (or the syndication original) as the indexable source.
export const prerender = false;
export const GET: APIRoute = async ({ params }) => {
  const entry = params.slug && await getEntry('blog', params.slug);
  if (!entry || entry.data.draft) return new Response('Article not found', { status: 404 });

  const { title, authors, date, lastmod, canonicalUrl, alsoOn } = entry.data;
  const byline = await Promise.all(authors.map(ref => getAuthor(typeof ref === 'string' ? ref : ref.id)));
  const path = `/blog/${entry.id}`;
  const canonical = canonicalFor(path, canonicalUrl);
  const markdown = [
    `# ${title}`,
    '',
    `By ${byline.map(author => author?.name).filter(Boolean).join(', ')} · ${date.toISOString().slice(0, 10)}`,
    ...(lastmod ? [`Updated ${lastmod.toISOString().slice(0, 10)}`] : []),
    '',
    `[Read on the web](${pageUrl(path)})` + (canonicalUrl ? ` · [Original publication](${canonical})` : '')
      + (alsoOn ? ` · [Also on ${siteName(alsoOn)}](${alsoOn})` : ''),
    '',
    entry.body?.trim(),
    '',
  ].join('\n');

  return new Response(markdown, { headers: {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400',
    'X-Robots-Tag': 'noindex',
    Link: `<${canonical}>; rel="canonical"`,
  } });
};
