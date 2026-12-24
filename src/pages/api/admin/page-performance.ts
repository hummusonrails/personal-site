import { pagesReport } from '../../../lib/google/pages-report';
import { pagePath } from '../../../lib/google/paths';
import { adminRoute, json } from '../../../lib/google/respond';

export const prerender = false;

const MAX_PATH = 1000;

export const GET = adminRoute(async ({ url }) => {
  const asked = url.searchParams.get('path')?.trim() || null;
  if (asked && asked.length > MAX_PATH) return json(400, { error: 'Bad path' });
  const path = asked && pagePath(asked).replace(/^(?!\/)/, '/');
  const report = await pagesReport(url.searchParams, path);
  return report ? json(200, report) : json(400, { error: 'Bad range' });
});
