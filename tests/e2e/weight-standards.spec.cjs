const { test, expect } = require('@playwright/test');

for (const width of [360, 1440]) {
  for (const route of ['/', '/health']) {
    test(`weight reference curves switch without changing measurements on ${route} at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.clock.setFixedTime(new Date('2026-09-24T04:00:00Z'));
      const errors = [];
      const writes = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('http://127.0.0.1:54329/**', (request) => request.abort());
      await page.route('**/api/**', (request) => {
        if (request.request().method() !== 'GET') writes.push(request.request().url());
        return request.abort();
      });
      await page.goto(route);
      await expect(page.locator('astro-island[client="load"][ssr]')).toHaveCount(0);
      const heading = page.getByRole('heading', { name: route === '/' ? '一点一滴，长大的轨迹' : '体重成长曲线', exact: true });
      await heading.scrollIntoViewIfNeeded();
      const comparison = page.getByRole('region', { name: '体重标准对照', exact: true });
      await expect(comparison).toBeVisible();
      const svg = comparison.getByRole('group', { name: '体重趋势图，点按图表可查看最近数据点的日期和体重', exact: true });
      const both = comparison.getByRole('button', { name: '双标准', exact: true });
      const who = comparison.getByRole('button', { name: 'WHO', exact: true });
      const china = comparison.getByRole('button', { name: '中国 WS/T', exact: true });
      const measured = comparison.getByRole('button', { name: '仅实测', exact: true });
      const ranges = comparison.getByRole('group', { name: '选择时间范围', exact: true });
      const allDates = ranges.getByRole('button', { name: '全部', exact: true });
      const lastWeek = ranges.getByRole('button', { name: '近 7 天', exact: true });
      const lastMonth = ranges.getByRole('button', { name: '近 30 天', exact: true });
      const points = svg.getByRole('button', { name: /体重 .* 千克/ });
      await expect(points).toHaveCount(3);
      await expect(allDates).toHaveAttribute('aria-pressed', 'true');
      const positions = await points.evaluateAll((items) => items.map((item) => Number(item.getAttribute('cx'))));
      expect((positions[1] - positions[0]) / (positions[2] - positions[0])).toBeCloseTo(4 / 9, 5);
      await expect(both).toHaveAttribute('aria-pressed', 'true');
      await expect(svg.locator('[data-standard="WHO"][data-percentile="p50"]')).toHaveCount(1);
      await expect(svg.locator('[data-standard="CN"][data-percentile="p50"]')).toHaveCount(1);
      await comparison.screenshot({ path: testInfo.outputPath(`weight-both-${route === '/' ? 'home' : 'health'}-${width}.png`) });

      await who.click();
      await expect(who).toHaveAttribute('aria-pressed', 'true');
      await expect(both).toHaveAttribute('aria-pressed', 'false');
      for (const percentile of ['p3', 'p50', 'p97']) {
        await expect(svg.locator(`[data-standard="WHO"][data-percentile="${percentile}"]`)).toHaveCount(1);
      }
      await expect(svg.locator('[data-standard="CN"]')).toHaveCount(0);
      await comparison.screenshot({ path: testInfo.outputPath(`weight-who-${route === '/' ? 'home' : 'health'}-${width}.png`) });

      await china.click();
      await expect(china).toHaveAttribute('aria-pressed', 'true');
      for (const percentile of ['p3', 'p50', 'p97']) {
        await expect(svg.locator(`[data-standard="CN"][data-percentile="${percentile}"]`)).toHaveCount(1);
      }
      await expect(svg.locator('[data-standard="WHO"]')).toHaveCount(0);
      await measured.click();
      await expect(measured).toHaveAttribute('aria-pressed', 'true');
      await expect(svg.locator('[data-standard]')).toHaveCount(0);
      await expect(points).toHaveCount(3);
      await expect(points.last()).toHaveAttribute('aria-label', '2026-08-21，体重 3.56 千克');
      await points.last().press('Enter');
      await expect(comparison.getByRole('tooltip')).toContainText('实测 3.56 kg');

      await lastWeek.click();
      await expect(lastWeek).toHaveAttribute('aria-pressed', 'true');
      await expect(allDates).toHaveAttribute('aria-pressed', 'false');
      await expect(points).toHaveCount(2);
      await expect(points.first()).toHaveAttribute('aria-label', '2026-08-16，体重 3.32 千克');
      await expect(points.last()).toHaveAttribute('aria-label', '2026-08-21，体重 3.56 千克');
      await expect(comparison.getByRole('tooltip')).toHaveCount(0);
      await expect(measured).toHaveAttribute('aria-pressed', 'true');
      await expect(svg.locator('[data-standard]')).toHaveCount(0);
      await both.click();
      await expect(svg.locator('[data-standard="WHO"][data-percentile="p50"]')).toHaveCount(1);
      await expect(points).toHaveCount(2);
      await comparison.screenshot({ path: testInfo.outputPath(`weight-week-${route === '/' ? 'home' : 'health'}-${width}.png`) });
      await lastMonth.click();
      await expect(lastMonth).toHaveAttribute('aria-pressed', 'true');
      await expect(points).toHaveCount(3);
      await expect(both).toHaveAttribute('aria-pressed', 'true');
      await allDates.click();
      await expect(allDates).toHaveAttribute('aria-pressed', 'true');
      await expect(lastMonth).toHaveAttribute('aria-pressed', 'false');
      await expect(points).toHaveCount(3);
      expect(await svg.getAttribute('viewBox')).toBeTruthy();
      expect(await svg.innerHTML()).not.toMatch(/NaN|Infinity/);
      const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth }));
      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
      expect(writes).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

async function openWeightFixture(page, records) {
  await page.clock.setFixedTime(new Date('2026-09-24T04:00:00Z'));
  await page.addInitScript(() => {
    // This session is accepted only by the intercepted, local-only test service.
    localStorage.setItem('yudan-auth', JSON.stringify({
      access_token: 'local-weight-chart-test', refresh_token: 'local-weight-chart-test',
      token_type: 'bearer', expires_at: 1_900_000_000,
      user: {
        id: '00000000-0000-4000-8000-000000000001',
        email: 'William.chen@utah.edu',
        app_metadata: { provider: 'github', providers: ['github'] },
        user_metadata: {}, aud: 'authenticated', created_at: '2026-08-12T00:00:00Z',
      },
    }));
  });
  const writes = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('http://127.0.0.1:54329/**', (route) => {
    const request = route.request();
    if (request.method() !== 'GET') {
      writes.push(request.url());
      return route.abort();
    }
    const table = new URL(request.url()).pathname;
    if (table === '/rest/v1/yudan_weight_records') {
      return route.fulfill({ json: records.map(([date, weight], index) => ({
        id: `weight-range-${index}`, measured_on: date, weight_kg: weight,
        height_cm: null, head_circumference_cm: null, note: '', updated_at: '2026-09-24T00:00:00Z',
      })) });
    }
    if (table === '/rest/v1/yudan_vaccine_catalog' || table === '/rest/v1/yudan_vaccine_records') {
      return route.fulfill({ json: [] });
    }
    return route.abort();
  });
  await page.route('**/api/**', (route) => {
    if (route.request().method() !== 'GET') writes.push(route.request().url());
    return route.abort();
  });
  await page.goto('/health');
  await expect(page.locator('astro-island[client="load"][ssr]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '记录体重', exact: true })).toBeVisible();
  const comparison = page.getByRole('region', { name: '体重标准对照', exact: true });
  await expect(comparison).toBeVisible();
  const svg = comparison.getByRole('group', { name: '体重趋势图，点按图表可查看最近数据点的日期和体重', exact: true });
  const points = svg.getByRole('button', { name: /体重 .* 千克/ });
  await expect(points).toHaveCount(records.length);
  return { comparison, svg, points, writes, errors };
}

test('weight ranges include their first calendar day and exclude the preceding day', async ({ page }) => {
  const { comparison, svg, points, writes, errors } = await openWeightFixture(page, [
    ['2026-08-25', 3.8], ['2026-08-26', 3.9], ['2026-09-17', 4.6],
    ['2026-09-18', 4.7], ['2026-09-24', 4.9],
  ]);
  const reference = svg.locator('[data-standard="WHO"][data-percentile="p50"]');
  const fullReference = await reference.getAttribute('d');
  const ranges = comparison.getByRole('group', { name: '选择时间范围', exact: true });
  await ranges.getByRole('button', { name: '近 30 天', exact: true }).click();
  await expect(points).toHaveCount(4);
  await expect(points.first()).toHaveAttribute('aria-label', '2026-08-26，体重 3.9 千克');
  await expect(svg.getByText('08-26', { exact: true })).toBeVisible();
  await expect(svg.getByText('09-24', { exact: true })).toBeVisible();
  await expect(reference).not.toHaveAttribute('d', fullReference);

  await points.first().press('Enter');
  await expect(comparison.getByRole('tooltip')).toContainText('2026-08-26');
  await ranges.getByRole('button', { name: '近 7 天', exact: true }).press('Enter');
  await expect(points).toHaveCount(2);
  await expect(points.first()).toHaveAttribute('aria-label', '2026-09-18，体重 4.7 千克');
  await expect(points.last()).toHaveAttribute('aria-label', '2026-09-24，体重 4.9 千克');
  await expect(svg.getByText('09-18', { exact: true })).toBeVisible();
  await expect(comparison.getByRole('tooltip')).toHaveCount(0);
  await expect(comparison.getByRole('button', { name: '双标准', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await points.first().press('Enter');
  await expect(comparison.getByRole('tooltip')).toContainText('2026-09-18');
  await expect(comparison.getByRole('tooltip')).toContainText('实测 4.7 kg');

  await ranges.getByRole('button', { name: '全部', exact: true }).click();
  await expect(points).toHaveCount(5);
  await expect(points.first()).toHaveAttribute('aria-label', '2026-08-25，体重 3.8 千克');
  await expect(comparison.getByRole('tooltip')).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test('a sparse seven-day range keeps its only measurement usable', async ({ page }) => {
  const { comparison, svg, points, writes, errors } = await openWeightFixture(page, [
    ['2026-08-12', 3.4], ['2026-09-24', 4.9],
  ]);
  await comparison.getByRole('button', { name: '近 7 天', exact: true }).click();
  await expect(points).toHaveCount(1);
  await expect(svg.getByText('09-18', { exact: true })).toBeVisible();
  await expect(svg.getByText('09-24', { exact: true })).toBeVisible();
  expect(await svg.innerHTML()).not.toMatch(/NaN|Infinity/);
  await points.first().press('Enter');
  await expect(comparison.getByRole('tooltip')).toContainText('2026-09-24');
  await expect(comparison.getByRole('tooltip')).toContainText('实测 4.9 kg');
  await comparison.getByRole('button', { name: '全部', exact: true }).click();
  await expect(points).toHaveCount(2);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});
