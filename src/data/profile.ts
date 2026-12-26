// The facts about Ben that greenberg.md, llms.txt, the JSON-LD and the site's
// own pages all read. Change a fact here and every one of them changes with it.
// Bump `reviewed` whenever you check this file against reality: greenberg.md
// shows it to agents, and the weekly profile check fails once it is
// more than 90 days old.

export const PROFILE = {
  name: 'Ben Greenberg',
  handle: 'hummusonrails',
  reviewed: '2026-12-26',
  canonical: 'https://greenberg.md/',
  site: 'https://www.bengreenberg.dev',
  email: 'ben@yalladevrel.com',
  travel: 'can travel globally',
  headline: 'Developer Relations Lead at Arbitrum, author of Vector Search with JavaScript',
  roles: [
    {
      title: 'Developer Relations Lead',
      org: 'Arbitrum',
      url: 'https://arbitrum.io',
      note: 'Employer. Arbitrum programs, products and results belong to Arbitrum and its teams.',
    },
    {
      title: 'Principal Consultant and Founder',
      org: 'Yalla DevRel LLC',
      url: 'https://yalladevrel.com',
      page: '/devrel',
      note: 'Consultancy that scales developer relations programs. Taking work.',
    },
  ],
  recognition: [
    { name: 'OpenAI Codex Ambassador', program: 'OpenAI Codex', current: true },
    { name: 'Docker Captain', program: 'Docker Captain', current: true },
    {
      name: 'Agentic AI Foundation Ambassador',
      program: 'Agentic AI Foundation',
      current: true,
      url: 'https://www.credly.com/badges/90596ac1-e38b-47e2-8450-5c22135aaa43',
    },
    { name: 'Ruby Central board member', program: 'Ruby Central', current: false },
  ],
  background:
    'Ben began his software career as a full-stack developer at a publicly traded financial services company in New York. He moved into developer relations in 2018. His work in developer experience engineering includes Station, an open-source documentation platform he helped build at Vonage. His first career spanned a decade in adult education, community organizing and nonprofit management.',
  openTo: [
    { what: 'Speaking and keynotes', how: 'Send the event, date, city, audience and format with the invitation form, or by email.', link: 'https://www.bengreenberg.dev/invite' },
    { what: 'Hands-on workshops', how: 'Use the same form and pick Workshop as the format.', link: 'https://www.bengreenberg.dev/invite' },
    { what: 'Podcasts and press', how: 'Email; photos and bios are on the media kit.', link: 'https://www.bengreenberg.dev/media' },
    { what: 'Developer relations consulting', how: 'Through Yalla DevRel LLC; email to start.', link: 'https://yalladevrel.com' },
  ],
  book: {
    title: 'Vector Search with JavaScript',
    publisher: 'The Pragmatic Bookshelf',
    published: 'September 2025',
    datePublished: '2025-09',
    pages: 128,
    isbn: '9798888651735',
    url: 'https://pragprog.com/titles/bgvector/vector-search-with-javascript/',
    page: 'https://www.bengreenberg.dev/book',
  },
  profiles: [
    { name: 'Website', url: 'https://www.bengreenberg.dev' },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/in/hummusonrails/' },
    { name: 'GitHub', url: 'https://github.com/hummusonrails' },
    { name: 'X', url: 'https://x.com/hummusonrails' },
    { name: 'YouTube (Learn with Ben)', url: 'https://www.youtube.com/@HummusOnRails' },
    { name: 'Substack (Code and Conduct)', url: 'https://codeplusconduct.substack.com/' },
    { name: 'dev.to', url: 'https://dev.to/bengreenberg' },
  ],
  knowsAbout: [
    'Developer relations',
    'Developer experience',
    'Community building',
    'Vector search',
    'AI agents',
    'Payment rails',
    'Arbitrum',
    'Stylus',
    'WebAssembly',
    'JavaScript',
    'TypeScript',
    'Node.js',
    'Ruby',
    'Rust',
  ],
} as const;

export const CURRENT_RECOGNITION = PROFILE.recognition.filter((r) => r.current).map((r) => r.name);
export const FORMER_RECOGNITION = PROFILE.recognition.filter((r) => !r.current).map((r) => r.name);

export const PROFILE_HOSTS = new Set(['greenberg.md', 'www.greenberg.md']);
export const isProfileHost = (host: string) => PROFILE_HOSTS.has(host.toLowerCase().replace(/:\d+$/, ''));
/** the site's files those hosts serve beside the profile, its fonts and icon and the search console check, as alternatives of a path pattern after the first slash */
export const PROFILE_FILES = 'fonts/|favicon\\.svg$|google0e66e5e4c81e1c82\\.html$';
