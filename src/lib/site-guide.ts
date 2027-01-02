import { SITE_METADATA } from '@/consts';
import { PROFILE } from '@/data/profile';
import workshops from '@/data/workshops.json';
import projects from '@/data/projects.json';

export const suggestions = [
  'Give me a quick bio',
  'Show recent blog posts',
  'Show open source projects',
  'List the workshops',
  'Share recent talks',
  'How can I contact Ben?',
];

interface Item {
  label: string;
  url: string;
  description?: string;
}

interface Lists {
  posts: () => Promise<{ title: string; slug: string }[]>;
  talks: () => Promise<{
    presentation: string;
    conference: string;
    date: string | Date;
    link?: string;
    region: string;
  }[]>;
}

export interface Reply {
  text: string;
  items: Item[];
  suggestions: string[];
}

// The same curated answers serve shared ?prompt links and the client-side
// guide. Only the selected index is needed. Typed questions stay in the browser.
export async function guideReply(prompt: string, lists: Lists): Promise<Reply> {
  const q = prompt.toLowerCase();
  const reply = (text: string, items: Item[], next = suggestions) => ({ text, items, suggestions: next });
  const { book, roles, name } = PROFILE;
  if (/\b(consult\w*|yalla)\b/.test(q)) {
    return reply('Ben helps developer companies through his consultancy, Yalla DevRel.', [
      { label: 'What he does and what it costs', url: '/devrel' },
      { label: PROFILE.email, url: 'mailto:' + PROFILE.email },
    ], ['How can I contact Ben?', 'Posts on developer relations']);
  }

  if (/\b(contact|email|reach|connect|hire|book ben|invite)\b/.test(q)) {
    return reply('Use the form for talks, workshops and podcasts, and email for everything else.', [
      { label: 'Invite Ben to speak', url: '/invite' },
      { label: PROFILE.email, url: 'mailto:' + PROFILE.email },
      { label: 'LinkedIn', url: SITE_METADATA.linkedin },
      { label: 'GitHub', url: SITE_METADATA.github },
    ], ['Share recent talks', "Sponsor Ben's work"]);
  }

  const named = projects.filter(p => q.includes(p.title.toLowerCase()));
  const openSource = /\bopen[- ]source\b/.test(q);
  const blood = /\bblood\b/.test(q);
  const technology = q.match(/\b(discord|remotion|vitest|pytest)\b/)?.[0];
  const related = technology && !/\b(talks?|posts?|blog|articles?)\b/.test(q)
    ? projects.filter(p => p.description.toLowerCase().includes(technology)) : [];
  const matches = named.length ? named : related;
  if ((matches.length || openSource || blood || /\b(projects?|apps?)\b/.test(q)) && !/\bworkshops?\b/.test(q)) {
    if (matches.length === 1) {
      const [p] = matches;
      const links = [
        { label: p.live.label, url: p.live.url },
        { label: p.title + ' on GitHub', url: p.repo },
        { label: p.license + ' license', url: p.repo + '/blob/main/LICENSE' },
      ];
      const { duration, label, url } = p.preview;
      links.push({ label: label ?? `Watch the film (${duration})`, url });
      return reply(`${p.title}. ${p.description}`, links, ['Show recent projects', 'List the workshops']);
    }
    const candidates = matches.length ? matches : projects.filter(p => !blood || p.language === 'Blood');
    const selected = candidates.filter(p => !openSource || p.license === 'MIT');
    return reply(openSource ? 'Open source projects' : 'Recent projects Ben has built', selected.flatMap(p => [
      { label: p.title, url: p.live.url, description: p.description },
      { label: p.title + ' on GitHub', url: p.repo },
    ]), ['List the workshops', 'Show recent blog posts', 'How can I contact Ben?']);
  }

  if (/\bworkshops?\b/.test(q)) {
    const topic = /\b(rust|stylus)\b/.test(q) ? /rust|stylus/i
      : /\b(ai search|vector|semantic)\b/.test(q) ? /vector search/i : null;
    const results = workshops.filter(w => !topic || topic.test(w.title + ' ' + w.description));
    return reply('Hands-on workshops Ben teaches', results.map(w => ({
      label: w.title, url: w.link, description: w.description,
    })), ['Which workshop is best for AI search?', 'Show workshops on Rust', 'Show recent projects']);
  }

  if (/\b(talks?|speaking|speaker|conference)\b/.test(q)) {
    const talks = await lists.talks();
    const matches = talks.filter(t =>
      (!q.includes('europe') || t.region === 'EMEA') &&
      (!q.includes('vector') || /vector/i.test(t.presentation)) &&
      (!q.includes('rust') || /rust|stylus/i.test(t.presentation))
    );
    return reply(matches.length ? 'Recent talks and conference sessions' : 'Browse all talks and recordings.', [
      ...matches.slice(0, 6).map(t => ({
        label: t.presentation, url: t.link || '/talks',
        description: t.conference + ' · ' + new Date(t.date).getUTCFullYear(),
      })),
      { label: 'All talks', url: '/talks' },
      { label: 'Invite Ben to speak', url: '/invite' },
    ], ['Talks about vector search', 'Talks in Europe, the Middle East and Africa']);
  }

  if (/\b(blog|posts?|writing|articles?|read next|what should i read|recommend)\b/.test(q)) {
    const posts = await lists.posts();
    const topic = /\b(ai|agent)\b/.test(q) ? /\b(ai|agents?|llms?|mcp)\b/i
      : /\b(devrel|developer relations)\b/.test(q) ? /devrel|developer relations/i : null;
    const matches = posts.filter(p => !topic || topic.test(p.title));
    return reply(matches.length ? 'Recent articles' : 'Browse the writing archive.', [
      ...matches.slice(0, 6).map(p => ({ label: p.title, url: '/blog/' + p.slug })),
      { label: 'All articles', url: '/blog' },
    ], ['Posts about AI', 'Posts on developer relations']);
  }

  if (/\b(book|vector|pragmatic|table of contents|toc)\b/.test(q)) {
    return reply(book.title + ' teaches you to build AI-powered search systems with JavaScript.', [
      { label: 'Book overview and table of contents', url: '/book' },
      { label: 'Get the book from ' + book.publisher, url: book.url },
    ], ['List the workshops', 'Talks about vector search']);
  }

  if (/\b(about|bio|background|who are you|who is)\b/.test(q)) {
    return reply(`${name} is ${roles[0].title} at ${roles[0].org} and the author of ${book.title}.`, [
      { label: 'Read the full bio', url: '/about' },
      { label: 'Bios and photos for organizers', url: '/media' },
    ], ['Share recent talks', 'Show recent blog posts']);
  }

  if (/\b(sponsor|support)\b/.test(q)) {
    return reply("You can support Ben's work on GitHub.", [
      { label: 'Sponsor on GitHub', url: 'https://github.com/sponsors/' + PROFILE.handle },
    ], ['List the workshops', 'How can I contact Ben?']);
  }
  if (/\b(github|linkedin|twitter|youtube|substack|social)\b/.test(q)) {
    return reply("Ben’s public profiles", PROFILE.profiles.filter(p => p.url !== PROFILE.site)
      .map(p => ({ label: p.name, url: p.url })));
  }
  return reply('Ask about Ben’s writing, talks, workshops, projects, book or contact details.', []);
}
