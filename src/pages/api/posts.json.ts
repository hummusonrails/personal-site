import { getCollection } from 'astro:content';
import { canonicalFor, pageUrl, pathUrl } from '@/lib/site-url';

export const prerender = true;

export async function GET() {
  const posts = await getCollection('blog');

  const sorted = posts
    .filter((p) => !p.data.draft)
    .sort((a, b) => new Date(b.data.date).getTime() - new Date(a.data.date).getTime())
    .map((post) => ({
      title: post.data.title,
      slug: post.id,
      date: post.data.date.toISOString(),
      modified: post.data.lastmod?.toISOString(),
      url: pageUrl(`/blog/${post.id}`),
      canonical: canonicalFor(`/blog/${post.id}`, post.data.canonicalUrl),
      markdown: pathUrl(`/blog/${post.id}.md`),
    }));

  return new Response(JSON.stringify(sorted), {
    headers: {
      'Content-Type': 'application/json',
    },
  });
}
