import { getCollection } from 'astro:content';

// Imported posts may still use slug-based references. Newer entries use id.
export function tagId(tag: string | { slug?: string; id?: string } | undefined) {
  return (typeof tag === 'string' ? tag : tag?.slug ?? tag?.id)?.toLowerCase();
}

export async function getTagCounts() {
  const counts: Record<string, number> = {};
  const posts = await getCollection('blog', p => !p.data.draft);
  for (const post of posts) {
    for (const tag of post.data.tags) {
      const id = tagId(tag);
      if (id) counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}
