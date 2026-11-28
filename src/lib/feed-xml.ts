/**
 * Minimal structural reading of RSS and Atom feed bodies.
 *
 * CDATA sections and comments can hold tag-shaped text (an essay quoting
 * `<item>`), so every tag search runs on a masked copy where those sections
 * are blanked to spaces of the same length. Match offsets in the masked copy
 * index the original body, so field values are sliced from the original text
 * with their CDATA intact. An unterminated CDATA section or comment is masked
 * to the end of the body, which hides any closing root tag after it.
 */

export interface FeedXml {
  raw: string;
  masked: string;
}

const OPAQUE = /<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<!--[\s\S]*?(?:-->|$)/g;

export function feedXml(raw: string): FeedXml {
  return { raw, masked: raw.replace(OPAQUE, (m) => ' '.repeat(m.length)) };
}

/** Whether the markup outside CDATA and comments matches `pattern`. */
export function hasStructure(xml: FeedXml, pattern: RegExp): boolean {
  return pattern.test(xml.masked);
}

/** Number of `<tag` openers in markup outside CDATA and comments. */
export function countOpeners(xml: FeedXml, tag: string): number {
  return (xml.masked.match(new RegExp(`<${tag}\\b`, 'g')) ?? []).length;
}

/** The contents of every complete `<tag …>…</tag>` element, in order. */
export function elements(xml: FeedXml, tag: string): FeedXml[] {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'dg');
  return [...xml.masked.matchAll(re)].map((m) => {
    const [start, end] = m.indices![1];
    return { raw: xml.raw.slice(start, end), masked: xml.masked.slice(start, end) };
  });
}

/** The original text of capture group 1 (or the whole match) of `pattern`. */
export function find(xml: FeedXml, pattern: RegExp): string | undefined {
  const m = new RegExp(pattern.source, pattern.flags.includes('d') ? pattern.flags : `${pattern.flags}d`).exec(xml.masked);
  const span = m?.indices?.[m.length > 1 ? 1 : 0];
  return span && xml.raw.slice(span[0], span[1]);
}
