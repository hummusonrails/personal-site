import { getCollection } from 'astro:content';

// RSS needs the same slugs, dates and authors as the published HTML. Avoid
// importing a second copy of every Markdown component into the feed build.
export const fetchAndSortBlogPosts = async () => (await getCollection('blog'))
  .sort((a, b) => b.data.date.getTime() - a.data.date.getTime())
  .map(({ id, data }) => ({ id, ...data }));

export const excludeDrafts = (post: { draft?: boolean }) => !post.draft;
