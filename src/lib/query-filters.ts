import { z } from 'zod/v4';

// Use the same date and pagination rules in MCP and the HTTP handlers.
const calendarDate = z.iso.date({ error: '请提供真实的 YYYY-MM-DD 日期。' })
  .refine((value) => value >= '1000-01-01' && value <= '9998-12-31', '年份须在 1000–9998 之间。');

export const dateRangeQuery = z.strictObject({
  start_date: calendarDate.optional().describe('北京时间起始日 YYYY-MM-DD，含当天。与 end_date 一起提供。'),
  end_date: calendarDate.optional().describe('北京时间截止日 YYYY-MM-DD，含当天。查单日时与 start_date 相同。'),
}).refine(({ start_date, end_date }) => (start_date === undefined) === (end_date === undefined),
  'start_date 和 end_date 须同时提供。')
  .refine(({ start_date, end_date }) => !start_date || !end_date || start_date <= end_date,
    'start_date 不能晚于 end_date。');

export const pageLimit = z.number().int().min(1).max(100).optional().describe('每页 1–100 条，默认 30。');

export const weightQuery = dateRangeQuery.safeExtend({
  limit: pageLimit,
  cursor: calendarDate.optional().describe('上一页的 nextCursor。更换日期范围时清空。'),
});
export type WeightQuery = z.infer<typeof weightQuery>;

export const vaccineQuery = dateRangeQuery.safeExtend({
  q: z.string().trim().min(1).max(120).optional().describe('疫苗名称、别名或计划 ID 的关键词。'),
  status: z.enum(['pending', 'completed']).optional().describe('pending 未登记，completed 已登记，省略则不限。'),
});

export const vaccineApiQuery = vaccineQuery.safeExtend({
  include_versions: z.enum(['true', 'false']).optional(),
});

export function inDateRange(date: string, { start_date, end_date }: z.infer<typeof dateRangeQuery>) {
  return (!start_date || date >= start_date) && (!end_date || date <= end_date);
}

export function parseHealthQuery<S extends z.ZodObject>(request: Request, schema: S) {
  const params = new URL(request.url).searchParams;
  const input: Record<string, unknown> = {};
  for (const key of Object.keys(schema.shape)) {
    const values = params.getAll(key);
    if (values.length > 1) return { error: `${key} 不可重复。` } as const;
    if (values.length) input[key] = key === 'limit' && /^\d+$/.test(values[0]) ? Number(values[0]) : values[0];
  }
  const result = schema.safeParse(input);
  if (!result.success) return { error: result.error.issues[0].message } as const;
  return { data: result.data } as const;
}
