import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const prerender = true;

export const GET: APIRoute = async () => {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const articles = posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
    .map(({ id, data }) => ({
      id,
      title: data.title,
      terms: [data.title, data.summary, ...data.tags.map(tag => tag.id)].join(' '),
    }));
  return Response.json(articles);
};
