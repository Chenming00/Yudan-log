import type { APIRoute } from 'astro';
import { json, validateApiKey } from '../../../lib/http';
import { dateRangeQuery, inDateRange, parseHealthQuery } from '../../../lib/query-filters';
import { YUDAN_BIRTHDAY, ZHENGZHENG_CARE_MILESTONES } from '../../../lib/yudan-profile';

export const GET: APIRoute = async ({ request }) => {
  if (!validateApiKey(request)) {
    return json({ error: 'API Key 无效或未提供' }, { status: 401 });
  }

  const filters = parseHealthQuery(request, dateRangeQuery);
  if ('error' in filters) return json({ error: filters.error }, { status: 400 });
  return json(
    {
      success: true,
      data: {
        provider: '卓正儿童保健',
        birthday: YUDAN_BIRTHDAY,
        milestones: ZHENGZHENG_CARE_MILESTONES.filter((item) => inDateRange(item.date, filters.data)),
      },
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
};
