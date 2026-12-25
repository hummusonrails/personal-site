import rss from '@astrojs/rss';
import { SITE_METADATA } from '../consts';
import { fetchAndSortBlogPosts, excludeDrafts } from '../functions';
import { guidCustomData } from '../lib/rss-guid';

const { title, description } = SITE_METADATA;
export const prerender = true;

export async function GET(context) {
  const posts = await fetchAndSortBlogPosts();
  const filteredPosts = posts.filter(excludeDrafts);

  return rss({
    title,
    description,
    site: context.site,
    trailingSlash: false,
    items: filteredPosts.map(post => {
      return {
        title: post.title,
        categories: (post.tags ?? []).map(tag =>
          typeof tag === 'string' ? tag : tag?.slug ?? tag?.id
        ).filter(Boolean),
        pubDate: new Date(post.date),
        description: post.summary || undefined,
        link: `/blog/${post.id}`,
        // Readers know each post by this address, so it keeps its slash.
        customData: guidCustomData(`/blog/${post.id}/`),
      };
    }),
  });
}
