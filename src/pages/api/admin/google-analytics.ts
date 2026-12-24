import { propertyTimeZone } from '../../../lib/google/analytics-data';
import { analyticsReport } from '../../../lib/google/analytics-report';
import { addDays, readRange, today } from '../../../lib/google/dates';
import { adminRoute, json } from '../../../lib/google/respond';

export const prerender = false;

export const GET = adminRoute(async ({ url }, site) => {
  const timeZone = await propertyTimeZone(site);
  const now = today(timeZone);
  const range = readRange(url.searchParams, addDays(now, -1), now);
  if (!range) return json(400, { error: 'Bad range' });
  return json(200, await analyticsReport(site, range, timeZone, url.searchParams));
});
