import { readRange, today } from '../../../../lib/google/dates';
import { adminRoute, json } from '../../../../lib/google/respond';
import { SEARCH_TZ, coverage } from '../../../../lib/google/search-console';
import { readFilters, searchReport } from '../../../../lib/google/search-report';

export const prerender = false;

export const GET = adminRoute(async ({ url }, site) => {
  const filters = readFilters(site, url.searchParams);
  if (!filters) return json(400, { error: 'Bad filter' });
  const cover = await coverage(site);
  const range = readRange(url.searchParams, cover.end, today(SEARCH_TZ));
  if (!range) return json(400, { error: 'Bad range' });
  return json(200, await searchReport(site, range, filters, cover));
});
