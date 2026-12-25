import { getCollection, type CollectionEntry } from 'astro:content';
import { tagId } from './tag-utils';

type Post = CollectionEntry<'blog'>;

const words = (text = '') => text.toLowerCase().match(/[a-z][a-z\d]{2,}/g) ?? [];

/** What a post says without its code, addresses and markup. */
const prose = (body = '') => body.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/[^\s)]+/g, ' ').replace(/<[^>]+>/g, ' ');

/** How often each word appears in a post. A word in the title or summary counts for more than one in the body. */
function count(post: Post) {
  const counts = new Map<string, number>();
  const add = (list: string[], weight: number) => list.forEach((word) => counts.set(word, (counts.get(word) ?? 0) + weight));
  add(words(post.data.title), 8);
  add(words(post.data.summary), 3);
  add(words(prose(post.body)), 1);
  return counts;
}

async function build() {
  const posts = await getCollection('blog', (post) => !post.data.draft);
  const counts = posts.map(count);
  const inPosts = new Map<string, number>();
  for (const post of counts) for (const word of post.keys()) inPosts.set(word, (inPosts.get(word) ?? 0) + 1);

  // Words that few posts use say the most about what a post is on.
  const vectors = counts.map((post) => {
    const vector = new Map([...post].map(([word, n]) => [word, (1 + Math.log(n)) * Math.log(posts.length / inPosts.get(word)!)]));
    const length = Math.hypot(...vector.values()) || 1;
    return new Map([...vector].map(([word, n]) => [word, n / length]));
  });
  return new Map(posts.map((post, i) => [post.id, { post, vector: vectors[i] }]));
}

let index: ReturnType<typeof build> | undefined;

/** Posts to read after this one: the ones its `related` field names, then the ones closest to it in wording. */
export async function relatedPosts(id: string, limit = 2): Promise<Post[]> {
  const all = await (index ??= build());
  const own = all.get(id);
  if (!own) return [];
  const picked = own.post.data.related.map((ref) => all.get(ref.id)?.post).filter((post): post is Post => !!post);
  const closest = [...all.values()]
    .filter(({ post }) => post.id !== id && !picked.includes(post))
    .map(({ post, vector }) => ({ post, score: [...own.vector].reduce((sum, [word, n]) => sum + n * (vector.get(word) ?? 0), 0) }))
    .sort((a, b) => b.score - a.score)
    .map(({ post }) => post);
  return [...picked, ...closest].slice(0, limit);
}

/** Which of Ben's other work fits a post: his consultancy, his book or neither. */
export function topicOf({ data }: Post): 'devrel' | 'book' | undefined {
  const text = [data.title, data.summary, ...data.tags.map(tagId)].join(' ');
  if (/\b(devrel|developer (relations|experience|advoca\w+|communit\w+)|first[ -]run)\b/i.test(text)) return 'devrel';
  if (/\b(vectors?|embeddings?|semantic|rag|ai|agents?|agentic|llms?|mcp|claude|codex|gpt)\b/i.test(text)) return 'book';
}
