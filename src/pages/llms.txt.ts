import { TOPICS } from '@/data/speaking';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { PROFILE, CURRENT_RECOGNITION, FORMER_RECOGNITION, isProfileHost } from '@/data/profile';
import { buildProfile } from '@/lib/profile';
import { pageUrl, pathUrl } from '@/lib/site-url';
import WORKSHOPS from '@/data/workshops.json';
import PROJECTS from '@/data/projects.json';

export const prerender = false;

const headers = { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' };
const label = (text: string) => text.replace(/[[\]]/g, '\\$&').replace(/\s+/g, ' ').trim();

export const GET: APIRoute = async ({ url }) => {
  if (isProfileHost(url.host)) return new Response((await buildProfile()).markdown, { headers });

  const posts = (await getCollection('blog', p => !p.data.draft))
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
  const { name, travel, book, canonical, roles } = PROFILE;
  const body = [
    `# ${name}`,
    '',
    `> ${name} is ${roles[0].title} at ${roles[0].org} and the author of *${book.title}*. He runs [${roles[1].org}](${roles[1].url}) and ${travel} to speak and teach.`,
    '',
    '## Profile',
    '',
    `- [Verified profile](${canonical}index.md) covers roles, recognition, contact details and attribution. Facts reviewed ${PROFILE.reviewed}.`,
    `- [About Ben](${pageUrl('/about')}) lists his background and current roles.`,
    `- [Media kit](${pageUrl('/media')}) provides bios and photos for organizers and press.`,
    `- Current recognition includes ${CURRENT_RECOGNITION.join(', ')}. Former role: ${FORMER_RECOGNITION.join(', ')}.`,
    '',
    '## Work',
    '',
    `- [${book.title}](${pageUrl('/book')}) by ${name}, [${book.publisher}](${book.url}), ${book.published}. ISBN ${book.isbn}.`,
    `- [Conference talks and recordings](${pageUrl('/talks')}) and [talks in JSON](${pathUrl('/api/talks.json')})`,
    `- [Invite Ben to speak](${pageUrl('/invite')}) with the event, date, city, audience and format. Topics he speaks about: ${TOPICS.map((topic) => topic.title).join('; ')}`,
    `- [Yalla DevRel](${pageUrl('/devrel')}), his developer relations consultancy, with prices`,
    `- [Developer workshops](${pageUrl('/projects')}) and public repositories`,
    ...WORKSHOPS.map(w => `  - [${label(w.title)}](${w.link}): ${w.description}`),
    `- [Projects](${pageUrl('/projects')}#projects), recent apps and experiments`,
    ...PROJECTS.map(p => `  - [${label(p.title)}](${p.live.url}): ${p.description} [Source code](${p.repo})`),
    '',
    '## Writing',
    '',
    `- [All articles](${pageUrl('/blog')}) · [Topics](${pageUrl('/tags')}) · [RSS](${pathUrl('/rss.xml')})`,
    `- [Article index in JSON](${pathUrl('/api/posts.json')}) includes dates, canonical sources and Markdown links.`,
    '',
    '### Recent articles',
    '',
    ...posts.slice(0, 15).map(p =>
      `- ${p.data.date.toISOString().slice(0, 10)}: [${label(p.data.title)}](${pageUrl('/blog/' + p.id)}) ([Markdown](${pathUrl('/blog/' + p.id + '.md')}))`
    ),
    '',
    '## Optional',
    '',
    ...PROFILE.profiles.filter(p => p.url !== PROFILE.site).map(p => `- [${p.name}](${p.url})`),
    '',
  ].join('\n');

  return new Response(body, { headers: { ...headers, 'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400' } });
};
