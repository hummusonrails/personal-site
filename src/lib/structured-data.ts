import { PROFILE, CURRENT_RECOGNITION } from '@/data/profile';
import PROJECTS from '@/data/projects.json';
import { SITE_METADATA } from '@/consts';
import { pageUrl, pathUrl, type pageMeta } from './site-url';

export interface ArticleMetadata {
  headline: string;
  published: Date;
  modified?: Date;
  authors: string[];
  tags: string[];
  markdown: string;
}

export interface PageMetadata {
  title: string;
  description?: string;
  canonicalUrl?: string;
  image?: string;
  noindex?: boolean;
  article?: ArticleMetadata;
  items?: { name: string; url: string }[];
}

const person = {
  '@type': 'Person',
  '@id': `${PROFILE.canonical}#ben`,
  name: PROFILE.name,
  alternateName: PROFILE.handle,
  url: PROFILE.site,
  email: `mailto:${PROFILE.email}`,
  image: pathUrl('/static/images/headshot_studio.jpeg'),
  jobTitle: PROFILE.roles[0].title,
  description: `${PROFILE.headline}.`,
  worksFor: PROFILE.roles.map(r => ({ '@type': 'Organization', name: r.org, url: r.url })),
  award: CURRENT_RECOGNITION,
  knowsAbout: PROFILE.knowsAbout,
  sameAs: [PROFILE.canonical, ...PROFILE.profiles.map(p => p.url).filter(u => u !== PROFILE.site)],
};

const author = { '@type': 'Person', '@id': person['@id'], name: person.name, url: person.url };
const book = {
  '@type': 'Book',
  '@id': pageUrl('/book') + '#book',
  name: PROFILE.book.title,
  isbn: PROFILE.book.isbn,
  url: PROFILE.book.url,
  image: pathUrl('/static/images/book_cover.png'),
  datePublished: PROFILE.book.datePublished,
  numberOfPages: PROFILE.book.pages,
  publisher: { '@type': 'Organization', name: PROFILE.book.publisher },
  author: { '@id': person['@id'] },
};
const website = {
  '@type': 'WebSite',
  '@id': pageUrl('/') + '#website',
  name: SITE_METADATA.headerTitle,
  url: pageUrl('/'),
  publisher: author,
  inLanguage: SITE_METADATA.locale,
};

const software = PROJECTS.map(p => ({
  '@type': 'SoftwareSourceCode',
  '@id': p.repo,
  name: p.title,
  description: p.description,
  author,
  url: p.live.url,
  codeRepository: p.repo,
  programmingLanguage: p.language,
  license: p.license ? `${p.repo}/blob/main/LICENSE` : undefined,
  datePublished: p.date,
}));

export function personJsonLd(lastUpdated: string = PROFILE.reviewed) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': PROFILE.canonical,
        url: PROFILE.canonical,
        name: PROFILE.name,
        dateModified: lastUpdated,
        mentions: software,
        mainEntity: { '@id': person['@id'] },
      },
      person,
      book,
    ],
  };
}

// Give each page its own identity. The profile, book and bylines all refer
// back to the same Person on greenberg.md.
export function pageJsonLd(
  { title, description, article, items }: PageMetadata,
  meta: ReturnType<typeof pageMeta>,
) {
  const path = new URL(meta.url).pathname;
  const page = {
    '@type': path === '/about' ? 'ProfilePage' : items ? 'CollectionPage' : 'WebPage',
    '@id': meta.url + '#webpage',
    url: meta.url,
    name: title,
    description,
    inLanguage: SITE_METADATA.locale,
    isPartOf: { '@id': website['@id'] },
    mentions: path === '/projects' ? software : undefined,
    mainEntity: undefined as object | undefined,
  };
  const graph: object[] = [website, page];
  if (article) {
    const id = meta.canonical + '#article';
    page.mainEntity = { '@id': id };
    graph.push({
      '@type': 'BlogPosting',
      '@id': id,
      url: meta.canonical,
      mainEntityOfPage: meta.canonical,
      headline: article.headline,
      description,
      inLanguage: SITE_METADATA.locale,
      image: meta.image,
      datePublished: article.published.toISOString(),
      dateModified: article.modified?.toISOString(),
      author: article.authors.map(name => name === PROFILE.name ? author : { '@type': 'Person', name }),
      keywords: article.tags,
    });
  } else if (items) {
    page.mainEntity = {
      '@type': 'ItemList',
      itemListElement: items.map(({ name, url }, i) => ({
        '@type': 'ListItem', position: i + 1, name, url: url.startsWith('/') ? pageUrl(url) : url,
      })),
    };
  } else if (['/', '/about', '/media', '/book'].includes(path)) {
    graph.push(person, book);
    page.mainEntity = { '@id': path === '/book' ? book['@id'] : person['@id'] };
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}
