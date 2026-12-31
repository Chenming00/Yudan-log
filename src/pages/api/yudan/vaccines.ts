import type { APIRoute } from 'astro';
import { getErrorMessage, json, validateApiKey } from '../../../lib/http';
import { inDateRange, parseHealthQuery, vaccineApiQuery } from '../../../lib/query-filters';
import {
  getOwnerContext,
  getVaccineScheduleData,
  suggestedDateForPlan,
} from '../../../lib/yudan-api';

export const GET: APIRoute = async ({ request }) => {
  if (!validateApiKey(request)) {
    return json({ error: 'API Key 无效或未提供' }, { status: 401 });
  }

  const filters = parseHealthQuery(request, vaccineApiQuery);
  if ('error' in filters) return json({ error: filters.error }, { status: 400 });
  const { q, status } = filters.data;
  const keyword = q?.toLowerCase();
  const includeVersions = filters.data.include_versions === 'true';
  try {
    const { supabase, userId, birthday } = await getOwnerContext();
    const { catalog, records } = await getVaccineScheduleData(supabase, userId);

    const plans = catalog.flatMap((plan) => {
      if (keyword && ![plan.vaccine, plan.id, ...plan.aliases].some((name) => name.toLowerCase().includes(keyword))) return [];
      const suggestedDate = suggestedDateForPlan(birthday, plan);
      if (!inDateRange(suggestedDate, filters.data)) return [];
      const record = records.find(
        (item) =>
          item.planId === plan.id ||
          item.id === plan.id ||
          (item.vaccine === plan.vaccine &&
            item.dose === plan.dose &&
            item.ageLabel === plan.age_label)
      );
      if ((status === 'pending' && record) || (status === 'completed' && !record)) return [];

      return [{
        plan_id: plan.id,
        vaccine: plan.vaccine,
        dose: plan.dose,
        age_label: plan.age_label,
        funding: plan.funding,
        prevents: plan.prevents,
        audience: plan.audience,
        region: plan.region,
        schedule_version: plan.schedule_version,
        schedule_note: plan.schedule_note,
        source: plan.source,
        suggested_date: suggestedDate,
        actual_date: record?.doneDate || null,
        // A retired plan may match by name and dose. Identify which key owns this version.
        ...(includeVersions ? { record_plan_id: record?.planId ?? null, updated_at: record?.updated_at ?? null } : {}),
      }];
    });

    return json(
      { success: true, data: plans },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    return json({ error: getErrorMessage(error, '读取疫苗目录失败') }, { status: 500 });
  }
};
