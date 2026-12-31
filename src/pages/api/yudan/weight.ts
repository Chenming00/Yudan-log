import type { APIRoute } from 'astro';
import { readExpectedVersion } from '../../../lib/health-records';
import { getErrorMessage, json, validateApiKey } from '../../../lib/http';
import { parseHealthQuery, weightQuery } from '../../../lib/query-filters';
import {
  HealthConflictError,
  getOwnerContext,
  getWeightPage,
  readDate,
  upsertWeightRecord,
} from '../../../lib/yudan-api';

export const GET: APIRoute = async ({ request }) => {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!validateApiKey(request)) return json({ error: 'API Key 无效或未提供' }, { status: 401, headers });
  const filters = parseHealthQuery(request, weightQuery);
  if ('error' in filters) return json({ error: filters.error }, { status: 400, headers });
  try {
    const { supabase, userId } = await getOwnerContext();
    return json({ success: true, ...await getWeightPage(supabase, userId, filters.data) }, { headers });
  } catch {
    return json({ error: '读取体重记录失败。' }, { status: 500, headers });
  }
};

export const POST: APIRoute = async ({ request }) => {
  if (!validateApiKey(request)) {
    return json({ error: 'API Key 无效或未提供' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const value = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    body = value as Record<string, unknown>;
  } catch {
    return json({ error: '请提供有效的 JSON 请求体' }, { status: 400 });
  }

  try {
    const date = readDate(body.date, 'date');
    const weight = Number(body.weight);
    if (!Number.isFinite(weight) || weight < 0.1 || weight > 200) {
      return json({ error: 'weight 必须是 0.1 到 200 之间的公斤数' }, { status: 400 });
    }

    const { supabase, userId } = await getOwnerContext();
    const saved = await upsertWeightRecord(supabase, userId, date, weight, readExpectedVersion(body));

    return json({ success: true, data: saved });
  } catch (error: unknown) {
    if (error instanceof HealthConflictError) return json({ error: error.message, current: error.current }, { status: 409 });
    const message = getErrorMessage(error, '记录体重失败');
    const status = /expected_updated_at|date|weight|日期/.test(message) ? 400 : 500;
    return json({ error: message }, { status });
  }
};
