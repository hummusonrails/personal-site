// the sites google reports on and where each one's settings live
import { SITE_METADATA } from '../../consts';
import { PROFILE, PROFILE_HOSTS } from '../../data/profile';

export interface GoogleSite {
  /** the name in the admin and the value of the site parameter */
  key: string;
  /** the address every page of the site starts with */
  origin: string;
  /** hosts whose addresses belong to the site */
  hosts: string[];
  /** environment variable with the search console property */
  searchEnv: string;
  /** environment variable with the google analytics property id */
  analyticsEnv: string;
  /** the sitemap sent to google or null for a site without one */
  sitemap: string | null;
  /** a path of the site to show as an example */
  sample: string;
}

export const MAIN_SITE: GoogleSite = {
  key: 'bengreenberg.dev',
  origin: SITE_METADATA.siteUrl,
  hosts: ['www.bengreenberg.dev', 'bengreenberg.dev'],
  searchEnv: 'GSC_SITE_URL',
  analyticsEnv: 'GA4_PROPERTY_ID',
  sitemap: `${SITE_METADATA.siteUrl}/sitemap-index.xml`,
  sample: '/about',
};

export const PROFILE_SITE: GoogleSite = {
  key: 'greenberg.md',
  origin: PROFILE.canonical.replace(/\/$/, ''),
  hosts: [...PROFILE_HOSTS],
  searchEnv: 'GSC_SITE_URL_GREENBERG_MD',
  analyticsEnv: 'GA4_PROPERTY_ID_GREENBERG_MD',
  sitemap: null,
  sample: '/index.md',
};

export const SITES = [MAIN_SITE, PROFILE_SITE];

/** the site named by the site parameter with the main site when there is none and null for an unknown name */
export function siteOf(p: URLSearchParams): GoogleSite | null {
  const key = p.get('site');
  return key ? SITES.find((s) => s.key === key) ?? null : MAIN_SITE;
}
