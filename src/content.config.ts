import {defineCollection, reference, z} from 'astro:content';
import {glob} from 'astro/loaders';
import { cityNames } from './data/stops';

const authors = defineCollection({
    loader: glob({pattern: '**/*.md', base: './src/content/authors'}),
    schema: z.object({
        name: z.string(),
        avatar: z.string().optional(),
        occupation: z.string().optional(),
        company: z.string().optional(),
        email: z.string().email(),
        twitter: z.string().url().optional(),
        linkedin: z.string().url().optional(),
        github: z.string().url().optional(),
        layout: z.string().url().optional(),
    }),
});

const blog = defineCollection({
    loader: glob({pattern: '**/*.md', base: './src/content/blog'}),
    schema: z.object({
        title: z.string(),
        date: z.coerce.date(),
        tags: z.array(reference('tags')).default([{ collection: 'tags', id: 'posts' }]),
        lastmod: z.coerce.date().optional(),
        draft: z.boolean().default(false),
        summary: z.string().optional(),
        images: z.string().optional(),
        authors: z.array(reference('authors')).default([{ collection: 'authors', id: 'default' }]),
        // TODO: Add support for tags-and-list layout
        layout: z.enum(['list', 'tags-and-list']).default('list'),
        bibliography: z.string().optional(),
        // The original's address, only for a post that belongs to another publication.
        canonicalUrl: z.string().optional(),
        // Where a copy of this post was also published. This site stays the original.
        alsoOn: z.string().url().optional(),
        // Add related posts
        related: z.array(reference('blog')).default([]),
    }),
});

const tags = defineCollection({
    loader: glob({pattern: '**/*.md', base: './src/content/tags'}),
    schema: z.object({
        name: z.string(),
        description: z.string().optional(),
        // TODO: Add support for images and layout
        // image: z.string().optional(),
        // layout: z.string().optional(),
    }),
});

const talks = defineCollection({
  loader: glob({pattern: '**/*.md', base: './src/content/talks'}),
  schema: z.object({
    presentation: z.string(),
    conference: z.string(),
    // The globe needs coordinates for every named city. Leave online events unlocated.
    city: z.enum(cityNames).optional(),
    region: z.string(),
    date: z.coerce.date(),
    link: z.string().url(),
    image: z.string().optional(),
  }),
});

export const collections = {blog, authors, tags, talks};
