import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

/** Posts whose old address has neither their slug nor their date. */
const RENAMED: Record<string, string> = { 'stylus-24kb-limit': 'the-24kb-limit-for-smart-contracts-is-gone' };

/**
 * Sends a post's old address to where the post lives now. Links in these forms
 * are still on other sites and in search results:
 *
 *   /posts/2021-05-04-old-slug/
 *   /blog/2021-05-04-old-slug
 *   /blog/2019/05/04/old-slug.html
 *   /blog/blog_old-slug_1715000000000
 *   /blog/blog_1715000000000
 *
 * The slug finds the post when it kept its name. Otherwise the date does: every
 * post has its own. An address that matches nothing goes to the archive.
 */
export const oldPost: APIRoute = async ({ url, redirect }) => {
  const path = decodeURIComponent(url.pathname).replace(/^\/(?:blog|posts)\//, '').replace(/\/+$/, '');
  const stamp = path.match(/^blog_(?:.*_)?(\d{13})$/)?.[1];
  const date = stamp ? new Date(Number(stamp)).toISOString().slice(0, 10)
    : path.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/)?.slice(1).join('-');
  const slug = path
    .replace(/^blog_/, '')
    .replace(/^\d{4}[-/]\d{2}[-/]\d{2}[-/]?/, '')
    .replace(/(?:_?\d{13}|\.html)$/, '');

  const posts = await getCollection('blog', (post) => !post.data.draft);
  const match = posts.find((post) => post.id === (RENAMED[slug] ?? slug))
    ?? posts.find((post) => post.data.date.toISOString().slice(0, 10) === date);

  return redirect(match ? `/blog/${match.id}` : '/blog', 301);
};
