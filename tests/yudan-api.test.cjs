const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const apiKey = 'offline-yudan-test-key';
const ownerId = '11111111-1111-1111-1111-111111111111';
const sessionOwnerId = '22222222-2222-2222-2222-222222222222';
const requestId = '33333333-3333-3333-3333-333333333333';
const version = '2026-08-15T00:00:00.000001Z';
const owner = { id: ownerId, email: 'William.chen@utah.edu', app_metadata: { provider: 'github' } };
const plan = (id, overrides = {}) => ({
  id, active: true, sort_order: 1, age_months: 0, age_label: '出生', vaccine: '测试疫苗', dose: '第1剂', funding: 'free',
  date_rule: null, date_offset_days: 0, region: '测试地区', schedule_version: 'fixture', prevents: '测试疾病',
  aliases: ['测试'], audience: null, schedule_note: null, source: 'fixture', ...overrides,
});
const vaccineRecord = (planId, overrides = {}) => ({
  id: `record-${planId}`, user_id: ownerId, plan_id: planId, administered_on: '2026-08-15', updated_at: version, ...overrides,
});

function fixture() {
  const calls = [];
  const state = {
    users: [owner], ownerError: null, tableError: null, rpcResult: null,
    sessions: new Map([
      ['owner-session', { ...owner, id: sessionOwnerId }],
      ['wrong-email', { ...owner, email: 'someone@example.test' }],
      ['wrong-provider', { ...owner, app_metadata: { provider: 'email' } }],
    ]),
    tables: {
      yudan_dashboards: [{ user_id: ownerId, birthday: '2026-01-01', updated_at: version }],
      yudan_vaccine_catalog: [plan('active-plan')],
      yudan_vaccine_records: [],
      yudan_weight_records: [],
    },
  };
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.columns = '*'; this.single = false; this.sort = null; this.bounds = null; }
    select(columns) { this.columns = columns; return this; }
    eq(key, value) { this.filters.push([key, value]); return this; }
    gte(key, value) { this.filters.push([key, value, 'gte']); return this; }
    lte(key, value) { this.filters.push([key, value, 'lte']); return this; }
    lt(key, value) { this.filters.push([key, value, 'lt']); return this; }
    order(key, { ascending = true } = {}) { this.sort = key; this.ascending = ascending; return this; }
    limit(count) { return this.range(0, count - 1); }
    range(from, to) { this.bounds = [from, to]; return this; }
    maybeSingle() { this.single = true; return this; }
    then(resolve, reject) {
      calls.push({ kind: 'query', table: this.table, filters: this.filters, columns: this.columns, bounds: this.bounds });
      if (state.tableError === this.table) return Promise.resolve({ data: null, error: new Error('Fixture query failure') }).then(resolve, reject);
      let rows = (state.tables[this.table] || []).filter((row) => this.filters.every(([key, value, op]) => {
        if (op === 'gte') return row[key] >= value;
        if (op === 'lte') return row[key] <= value;
        if (op === 'lt') return row[key] < value;
        return row[key] === value;
      }));
      if (this.sort) rows = [...rows].sort((a, b) => a[this.sort] < b[this.sort] ? -1 : a[this.sort] > b[this.sort] ? 1 : 0);
      if (this.sort && !this.ascending) rows.reverse();
      if (this.bounds) rows = rows.slice(this.bounds[0], this.bounds[1] + 1);
      const columns = this.columns.split(',').map((value) => value.trim());
      const values = rows.map((row) => this.columns === '*' ? { ...row } : Object.fromEntries(columns.map((key) => [key, row[key]])));
      return Promise.resolve({ data: this.single ? values[0] || null : values, error: null }).then(resolve, reject);
    }
  }
  const client = {
    auth: {
      admin: { async listUsers({ page, perPage }) {
        calls.push({ kind: 'owner', page });
        return { data: { users: state.users.slice((page - 1) * perPage, page * perPage) }, error: state.ownerError };
      } },
      async getUser(token) {
        calls.push({ kind: 'session', token });
        return { data: { user: state.sessions.get(token) || null }, error: null };
      },
    },
    from: (table) => new Query(table),
    async rpc(name, args) {
      calls.push({ kind: 'rpc', name, args });
      return state.rpcResult || {
        data: { created: true, conflict: false, record: args.p_kind === 'weight'
          ? { id: 'weight-fixture', measured_on: args.p_key, weight_kg: args.p_changes.weight_kg, updated_at: version }
          : { id: 'vaccine-fixture', plan_id: args.p_key, administered_on: args.p_changes.administered_on, updated_at: version } },
        error: null,
      };
    },
  };
  const modules = new Map();
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const module = { exports: {} };
    modules.set(filename, module);
    // Use the real auth and validation code, but no real credentials or Supabase client.
    const source = fs.readFileSync(filename, 'utf8').replaceAll('import.meta.env', '({})').replaceAll('process.env.API_KEY', JSON.stringify(apiKey));
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const dependency = (name) => {
      if (name.endsWith('/supabase')) return { getSupabaseAdminClient: () => client, getSupabaseClient: () => client };
      return name.startsWith('.') ? load(path.resolve(path.dirname(filename), `${name}.ts`)) : require(name);
    };
    new Function('require', 'exports', 'module', compiled)(dependency, module.exports, module);
    return module.exports;
  }
  const api = load(path.resolve(__dirname, '../src/lib/yudan-api.ts'));
  async function invoke(route, method = 'GET', body, token = apiKey) {
    const handlers = load(path.resolve(__dirname, `../src/pages/api/yudan/${route.split('?')[0]}.ts`));
    const request = new Request(`https://example.test/api/yudan/${route === 'index' ? '' : route}`, {
      method, headers: token ? { Authorization: `Bearer ${token}` } : {},
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
    });
    const response = await handlers[method]({ request });
    return { response, body: await response.json() };
  }
  async function mcp(name, args) {
    const { ALL } = load(path.resolve(__dirname, '../src/pages/api/mcp.ts'));
    const url = new URL('https://example.test/api/mcp');
    const request = new Request(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-11-25',
      },
      body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/call', params: { name, arguments: args } }),
    });
    const response = await ALL({ request, url });
    assert.equal(response.status, 200);
    const text = await response.text();
    const { result } = JSON.parse(text.startsWith('{') ? text : text.split('\n').find((line) => line.startsWith('data: ')).slice(6));
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    return result;
  }
  return { api, client, state, calls, invoke, mcp };
}

const queries = (f, table) => f.calls.filter((call) => call.kind === 'query' && (!table || call.table === table));
const rpcs = (f) => f.calls.filter((call) => call.kind === 'rpc');
const mutation = (extra = {}) => ({ request_id: requestId, kind: 'weight', key: '2026-08-15', action: 'save', changes: { weight_kg: 4.2 }, expected_updated_at: null, ...extra });

test('owner context shares in-flight discovery and does not read the dashboard', async () => {
  const f = fixture();
  const results = await Promise.all([f.api.getOwnerContext(), f.api.getOwnerContext(), f.api.getOwnerContext()]);
  assert.ok(results.every((context) => context.supabase === f.client && context.userId === ownerId && context.birthday === '2026-08-12'));
  assert.equal(f.calls.filter((call) => call.kind === 'owner').length, 1);
  assert.equal(queries(f).length, 0);
  await f.api.getOwnerContext();
  assert.equal(f.calls.length, 1);
});

test('owner lookup failures can retry and never accept a wrong email or non-GitHub identity', async () => {
  const f = fixture();
  f.state.ownerError = new Error('Fixture auth failure');
  await assert.rejects(f.api.getOwnerContext(), /Fixture auth failure/);
  f.state.ownerError = null;
  f.state.users = [f.state.sessions.get('wrong-email'), f.state.sessions.get('wrong-provider')];
  await assert.rejects(f.api.getOwnerContext(), /未找到已授权/);
  f.state.users = [owner];
  assert.equal((await f.api.getOwnerContext()).userId, ownerId);
  assert.equal(f.calls.filter((call) => call.kind === 'owner').length, 3);
  assert.equal(queries(f).length, 0);
});

test('dashboard reads retain updated_at and the fixed birthday, including an absent profile', async () => {
  const f = fixture();
  let dashboard = await f.api.getOwnerDashboard();
  assert.deepEqual(dashboard.row, { user_id: ownerId, birthday: '2026-08-12', updated_at: version });
  f.state.tables.yudan_dashboards = [];
  dashboard = await f.api.getOwnerDashboard();
  assert.deepEqual(dashboard.row, { user_id: ownerId, birthday: '2026-08-12', updated_at: '' });
  assert.equal(queries(f, 'yudan_dashboards').length, 2);
});

test('warm weight and vaccine writes skip profile reads and preserve mutation versions and response shape', async () => {
  const f = fixture();
  f.state.tables.yudan_vaccine_catalog = [plan('retired-plan', { active: false })];
  await f.api.getOwnerContext();
  f.calls.length = 0;
  let result = await f.invoke('weight', 'POST', { date: '2026-08-15', weight: 4.2, expected_updated_at: version });
  assert.equal(result.response.status, 200);
  assert.equal(queries(f).length, 0);
  assert.equal(rpcs(f).length, 1);
  assert.equal(rpcs(f)[0].args.p_user_id, ownerId);
  assert.equal(rpcs(f)[0].args.p_check_version, true);
  assert.equal(rpcs(f)[0].args.p_expected_updated_at, version);
  assert.deepEqual(result.body.data.record, { id: 'weight-fixture', date: '2026-08-15', weight: 4.2, updated_at: version });
  f.calls.length = 0;
  result = await f.invoke('vaccine', 'POST', { plan_id: 'retired-plan', actual_date: '2026-08-15', expected_updated_at: null });
  assert.equal(result.response.status, 200);
  assert.equal(queries(f).length, 1);
  assert.equal(queries(f, 'yudan_vaccine_catalog').length, 1);
  assert.equal(rpcs(f).length, 1);
  assert.equal(rpcs(f)[0].args.p_check_version, true);
  assert.equal(rpcs(f)[0].args.p_expected_updated_at, null);
  assert.equal(result.body.data.plan.id, 'retired-plan');
  assert.equal(Object.hasOwn(result.body.data.plan, 'active'), false);
  assert.equal(result.body.data.record.planId, 'retired-plan');
});

test('API Key and GitHub record writes keep separate owner IDs, request IDs, and version/conflict handling', async () => {
  const f = fixture();
  await f.api.getOwnerContext();
  f.calls.length = 0;
  let result = await f.invoke('records', 'POST', mutation());
  assert.equal(result.response.status, 200);
  assert.equal(queries(f).length, 0);
  assert.deepEqual(rpcs(f)[0].args, {
    p_user_id: ownerId, p_kind: 'weight', p_key: '2026-08-15', p_action: 'save', p_changes: { weight_kg: 4.2 },
    p_check_version: true, p_expected_updated_at: null, p_request_id: requestId,
  });
  f.calls.length = 0;
  result = await f.invoke('records', 'POST', mutation({ expected_updated_at: version }), 'owner-session');
  assert.equal(result.response.status, 200);
  assert.equal(rpcs(f)[0].args.p_user_id, sessionOwnerId);
  assert.equal(rpcs(f)[0].args.p_request_id, requestId);
  assert.equal(rpcs(f)[0].args.p_expected_updated_at, version);
  assert.equal(queries(f).length, 0);
  assert.equal(f.calls.some((call) => call.kind === 'owner'), false);
  const withoutVersion = mutation();
  delete withoutVersion.expected_updated_at;
  result = await f.invoke('records', 'POST', withoutVersion, 'owner-session');
  assert.equal(result.response.status, 400);
  assert.equal(rpcs(f).length, 1);
  f.state.rpcResult = { data: { conflict: true, current: { weight_kg: 4.3, updated_at: version } }, error: null };
  result = await f.invoke('records', 'POST', mutation(), 'owner-session');
  assert.equal(result.response.status, 409);
  assert.deepEqual(result.body.current, { weight_kg: 4.3, updated_at: version });
});

test('unauthorized requests perform no owner discovery, record reads, or writes, even with a warm owner cache', async () => {
  const f = fixture();
  await f.api.getOwnerContext();
  f.calls.length = 0;
  for (const route of ['index', 'vaccines', 'care', 'weight']) {
    assert.equal((await f.invoke(route, 'GET', undefined, '')).response.status, 401);
  }
  for (const route of ['weight', 'vaccine']) {
    assert.equal((await f.invoke(route, 'POST', {}, 'wrong')).response.status, 401);
  }
  for (const token of ['', 'wrong-email', 'wrong-provider']) {
    assert.equal((await f.invoke('records', 'POST', mutation(), token)).response.status, 401);
  }
  assert.equal(queries(f).length, 0);
  assert.equal(rpcs(f).length, 0);
  assert.equal(f.calls.some((call) => call.kind === 'owner'), false);
});

test('weight lookup reads only the requested page for the owner, with exact timestamps for updates', async () => {
  const f = fixture();
  const row = (day, user_id = ownerId) => ({
    id: `row-${day}`, user_id, measured_on: `2026-08-${day}`, weight_kg: '3.080', updated_at: version,
    note: 'private', height_cm: 55,
  });
  f.state.tables.yudan_weight_records = [row(12), row(13), row(14, sessionOwnerId), row(15), row(16), row(17)];
  const path = 'weight?start_date=2026-08-13&end_date=2026-08-16&limit=2';
  let result = await f.invoke(path);
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(result.body, {
    success: true, data: [
      { id: 'row-16', date: '2026-08-16', weight: 3.08, updated_at: version },
      { id: 'row-15', date: '2026-08-15', weight: 3.08, updated_at: version },
    ], hasMore: true, nextCursor: '2026-08-15',
  });
  assert.equal(queries(f).length, 1);
  assert.equal(queries(f)[0].table, 'yudan_weight_records');
  assert.deepEqual(queries(f)[0].bounds, [0, 2]);
  assert.equal(queries(f)[0].columns, 'id, measured_on, weight_kg, updated_at');
  result = await f.invoke(path + '&cursor=' + result.body.nextCursor);
  assert.deepEqual(result.body.data.map((item) => item.date), ['2026-08-13']);
  assert.equal(result.body.hasMore, false);
  assert.equal(result.body.nextCursor, null);
  result = await f.invoke('weight?limit=1');
  assert.deepEqual(result.body.data.map((item) => item.date), ['2026-08-17']);
  result = await f.invoke('weight?start_date=2026-08-14&end_date=2026-08-14');
  assert.deepEqual(result.body, { success: true, data: [], hasMore: false, nextCursor: null });
  f.state.tableError = 'yudan_weight_records';
  result = await f.invoke('weight');
  assert.equal(result.response.status, 500);
  assert.doesNotMatch(result.body.error, /Fixture/);
});

test('invalid schedule and weight filters fail before owner discovery or database reads', async () => {
  const f = fixture();
  for (const route of [
    'weight?limit=0', 'weight?limit=101', 'weight?limit=1.5', 'weight?limit=1e2',
    'weight?limit=1&limit=2', 'weight?cursor=2026-04-31', 'weight?end_date=2026-08-12',
    'vaccines?status=unknown', 'vaccines?q=%20', 'vaccines?start_date=2026-08-31&end_date=2026-08-01',
    'vaccines?include_versions=true&include_versions=false',
    'care?start_date=2026-01-01', 'care?start_date=2026-02-29&end_date=2026-03-01',
  ]) assert.equal((await f.invoke(route)).response.status, 400, route);
  assert.deepEqual(f.calls, []);
});

test('MCP carries a single health row version from lookup to save and redacts unrelated columns', async () => {
  const f = fixture();
  const row = { id: 'weight-row', measured_on: '2026-08-13', weight_kg: 3.08, updated_at: version };
  const stored = { ...row, note: 'private', user_id: ownerId, height_cm: 53 };
  f.state.tables.yudan_weight_records = [stored];
  const lookup = await f.mcp('list_weight_records', { start_date: row.measured_on, end_date: row.measured_on });
  const first = lookup.structuredContent.data[0];
  const input = { request_id: crypto.randomUUID(), date: first.date, weight: 3.3, expected_updated_at: first.updated_at };
  f.state.rpcResult = { data: { created: false, record: { ...stored, weight_kg: 3.3 } }, error: null };
  const saved = await f.mcp('save_weight', input);
  assert.deepEqual(saved.structuredContent.data.record, { ...row, weight_kg: 3.3 });
  assert.equal(saved.structuredContent.request_id, input.request_id);
  assert.equal(rpcs(f)[0].args.p_expected_updated_at, version);
  assert.equal(rpcs(f)[0].args.p_check_version, true);
  assert.deepEqual(queries(f).map((query) => query.table), ['yudan_weight_records']);
  f.state.rpcResult = { data: { conflict: true, current: stored }, error: null };
  const conflict = await f.mcp('save_weight', { ...input, request_id: crypto.randomUUID() });
  assert.equal(conflict.isError, true);
  assert.equal(conflict.structuredContent.status, 409);
  assert.deepEqual(conflict.structuredContent.current, row);
  assert.ok(!JSON.stringify([saved, conflict]).includes(ownerId));
});

test('MCP distinguishes rejected vaccination writes from unconfirmed failures', async () => {
  const f = fixture();
  f.state.tables.yudan_vaccine_records = [vaccineRecord('active-plan')];
  const lookup = await f.mcp('get_vaccine_schedule', { q: '测试', status: 'completed' });
  const plan = lookup.structuredContent.data[0];
  assert.equal(plan.updated_at, version);
  assert.equal(plan.record_plan_id, 'active-plan');
  const input = { request_id: crypto.randomUUID(), plan_id: plan.plan_id, actual_date: '2026-08-18', expected_updated_at: plan.updated_at };
  for (const [error, status, code] of [
    [{ code: '22023', message: 'Mutation ID reused' }, 409, 'IDEMPOTENCY_CONFLICT'],
    [{ code: '23503', message: 'private yudan_vaccine_records_plan_id_fkey' }, 404, 'VACCINE_PLAN_NOT_FOUND'],
    [{ code: '23503', message: 'private unrelated constraint' }, 500, undefined],
    [{ code: '22023', message: 'private other failure' }, 500, undefined],
  ]) {
    f.state.rpcResult = { data: null, error };
    const result = await f.mcp('save_vaccination', input);
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.status, status);
    assert.equal(result.structuredContent.code, code);
    assert.equal(result.structuredContent.request_id, input.request_id);
    assert.doesNotMatch(JSON.stringify(result), /private|Mutation ID reused/);
    if (status !== 500) assert.doesNotMatch(result.structuredContent.error, /未确认/);
  }
  assert.equal(rpcs(f).length, 4);
  assert.equal(queries(f).length, 2);
});

test('vaccine filters compose aliases, source record status and suggested dates without extra reads', async () => {
  const f = fixture();
  f.state.tables.yudan_vaccine_catalog = [
    plan('first', { aliases: ['ExampleVax'] }),
    plan('second', { sort_order: 2, dose: '第2剂', aliases: ['ExampleVax'], age_months: 1 }),
    plan('other', { sort_order: 3, vaccine: '另一种', age_months: 1 }),
  ];
  f.state.tables.yudan_vaccine_records = [vaccineRecord('first')];
  const result = await f.invoke('vaccines?include_versions=true&q=examplevax&status=pending&start_date=2026-09-12&end_date=2026-09-12');
  assert.deepEqual(result.body.data.map((item) => item.plan_id), ['second']);
  assert.equal(result.body.data[0].updated_at, null);
  assert.equal(result.body.data[0].record_plan_id, null);
  assert.equal(queries(f).length, 2);
  const done = await f.invoke('vaccines?include_versions=true&status=completed&start_date=2026-08-12&end_date=2026-08-12');
  assert.equal(done.body.data.length, 1);
  assert.equal(done.body.data[0].actual_date, '2026-08-15');
  assert.equal(done.body.data[0].record_plan_id, 'first');
  assert.equal(done.body.data[0].updated_at, version);
  assert.deepEqual((await f.invoke('vaccines?q=other')).body.data.map((item) => item.plan_id), ['other']);
  assert.deepEqual((await f.invoke('vaccines?q=nonexistent')).body.data, []);
});

test('vaccine schedule uses two reads and preserves active ordering and legacy retired-record matching order', async () => {
  const f = fixture();
  f.state.tables.yudan_vaccine_catalog = [
    plan('b-active', { sort_order: 3, vaccine: '另一个疫苗' }),
    plan('z-active', { sort_order: 2 }),
    plan('a-retired', { active: false, sort_order: 1 }),
    plan('unused-retired', { active: false, sort_order: 0 }),
  ];
  f.state.tables.yudan_vaccine_records = [
    vaccineRecord('z-active', { administered_on: '2026-08-21' }),
    vaccineRecord('a-retired', { administered_on: '2026-08-20' }),
    vaccineRecord('b-active', { user_id: sessionOwnerId, administered_on: '2026-08-22' }),
  ];
  await f.api.getOwnerContext();
  f.calls.length = 0;
  const result = await f.invoke('vaccines');
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get('cache-control'), 'no-store');
  assert.equal(queries(f).length, 2);
  assert.equal(queries(f, 'yudan_vaccine_catalog').length, 1);
  assert.equal(queries(f, 'yudan_vaccine_records').length, 1);
  assert.deepEqual(queries(f, 'yudan_vaccine_records')[0].filters, [['user_id', ownerId]]);
  assert.deepEqual(result.body.data.map((item) => item.plan_id), ['z-active', 'b-active']);
  // Preserve the old first matching record rule: the retired alias sorts before the exact plan record.
  assert.equal(result.body.data[0].actual_date, '2026-08-20');
  assert.equal(result.body.data[1].actual_date, null);
  assert.deepEqual(Object.keys(result.body.data[0]).sort(), [
    'plan_id', 'vaccine', 'dose', 'age_label', 'funding', 'prevents', 'audience', 'region', 'schedule_version',
    'schedule_note', 'source', 'suggested_date', 'actual_date',
  ].sort());
  const versioned = await f.invoke('vaccines?include_versions=true&q=z-active');
  assert.equal(versioned.body.data[0].record_plan_id, 'a-retired');
  assert.equal(versioned.body.data[0].updated_at, version);
});

test('full dashboard still maps retired and unknown plans without exposing internal catalog flags', async () => {
  const f = fixture();
  f.state.tables.yudan_vaccine_catalog = [plan('retired', { active: false })];
  f.state.tables.yudan_vaccine_records = [vaccineRecord('retired'), vaccineRecord('unknown')];
  const result = await f.invoke('index');
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.updated_at, version);
  assert.equal(result.body.data.birthday, '2026-08-12');
  assert.deepEqual(result.body.data.vaccine_records.map((item) => [item.planId, item.vaccine, item.dose, item.ageLabel]), [
    ['retired', '测试疫苗', '第1剂', '出生'], ['unknown', 'unknown', '', ''],
  ]);
  assert.equal(queries(f, 'yudan_dashboards').length, 1);
  assert.equal(queries(f, 'yudan_vaccine_catalog').length, 1);
  const active = await f.api.getVaccineCatalog(f.client);
  assert.deepEqual(active, []);
  const all = await f.api.getVaccineCatalog(f.client, true);
  assert.equal(all[0].id, 'retired');
  assert.equal(Object.hasOwn(all[0], 'active'), false);
});

test('shared schedule catalog is queried once across all pages and fresh on the next request', async () => {
  const f = fixture();
  f.state.tables.yudan_vaccine_records = Array.from({ length: 501 }, (_, index) => vaccineRecord(`plan-${String(index).padStart(4, '0')}`));
  let result = await f.api.getVaccineScheduleData(f.client, ownerId);
  assert.equal(result.records.length, 501);
  assert.deepEqual(queries(f, 'yudan_vaccine_records').map((call) => call.bounds), [[0, 499], [500, 999]]);
  assert.equal(queries(f, 'yudan_vaccine_catalog').length, 1);
  f.state.tables.yudan_vaccine_catalog[0].active = false;
  result = await f.api.getVaccineScheduleData(f.client, ownerId);
  assert.deepEqual(result.catalog, []);
  assert.equal(queries(f, 'yudan_vaccine_catalog').length, 2);
});
