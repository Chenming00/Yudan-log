const { test, expect } = require('@playwright/test');

const fixedNow = new Date('2026-09-24T04:00:00Z');
const birthStoryTitle = '鱼蛋出生记｜从破水到平安出院';
const routes = [
  { path: '/', title: '你好呀，鱼蛋', section: '/', guestHealth: true },
  { path: '/health', title: '鱼蛋的保健档案', section: '/health', guestHealth: true },
  { path: '/ledger', title: '鱼蛋小账本', section: '/ledger' },
  { path: '/blog', title: '成长日志', section: '/blog' },
  { path: '/blog/yudan-birth-story', title: birthStoryTitle, section: '/blog' },
  { path: '/mcp', title: 'MCP 接入指南', section: null },
  { path: '/about', title: '关于鱼蛋看板', section: '/about' },
];

async function installGuestFixtures(page) {
  const writes = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(fixedNow);
  // browser-setup.cjs supplies local-only Supabase credentials. Keep every data
  // request inside this test as well, so a UI smoke test cannot write records.
  await page.route('http://127.0.0.1:54329/**', (route) => route.abort());
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET') {
      writes.push(`${request.method()} ${url.pathname}`);
      return route.fulfill({ status: 405, json: { success: false, error: 'Read-only UI fixture' } });
    }
    if (url.pathname === '/api/monthly') {
      return route.fulfill({ json: { success: true, data: {
        year: 2026, month: 9, totalExpense: 0, allTimeExpense: 0,
        prevMonthExpense: 0, transactionCount: 0, dailyExpenses: [],
        calendarData: {}, categoryBreakdown: [], lastTransaction: null,
      } } });
    }
    if (url.pathname === '/api/list') {
      return route.fulfill({ json: { success: true, data: [], hasMore: false, nextCursor: null } });
    }
    return route.fulfill({ status: 503, json: { available: false, error: 'UI fixture: service unavailable' } });
  });
  return { writes, errors };
}

async function waitForInteractivePage(page) {
  // Eager islands must hydrate before an input or tab is exercised. Visible-only
  // article helpers are intentionally allowed to hydrate when scrolled into view.
  await expect(page.locator('astro-island[client="load"][ssr]')).toHaveCount(0);
}

async function expectNoHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport);
}

async function expectActiveNavigation(page, width, href) {
  const navigation = page.getByRole('navigation', { name: width < 1024 ? '底部导航' : '主导航', exact: true });
  await expect(navigation).toBeVisible();
  const links = navigation.getByRole('link');
  await expect(links).toHaveText(width < 1024 ? ['今天', '保健', '账本', '日志'] : ['今天', '保健', '账本', '日志', '关于']);
  if (width < 1024 && href === '/about') {
    await expect(navigation.locator('a[aria-current="page"]')).toHaveCount(0);
    await expect(page.getByRole('banner').getByRole('link', { name: '关于', exact: true })).toHaveAttribute('aria-current', 'page');
    return;
  }
  const active = navigation.locator('a[aria-current="page"]');
  await expect(active).toHaveCount(href ? 1 : 0);
  if (href) await expect(active).toHaveAttribute('href', href);
}

for (const width of [360, 1440]) {
  test(`site pages preserve guest state, active navigation and responsive width at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const observed = await installGuestFixtures(page);

    for (const entry of routes) {
      await test.step(entry.path, async () => {
        await page.goto(entry.path);
        await expect(page.getByRole('heading', { level: 1, name: entry.title, exact: true })).toBeVisible();
        await waitForInteractivePage(page);
        await expectActiveNavigation(page, width, entry.section);
        if (entry.guestHealth) {
          if (width < 640) {
            await expect(page.getByText('示例数据，真实记录未公开', { exact: true })).toBeVisible();
          } else {
            await expect(page.getByText('示例预览', { exact: true })).toBeVisible();
            await expect(page.getByText('当前体重和接种内容为示例，鱼蛋的云端记录没有公开', { exact: true }).last()).toBeVisible();
          }
          await expect(page.getByRole('button', { name: 'GitHub 登录', exact: true })).toBeVisible();
          await expect(page.getByRole('button', { name: '记录体重', exact: true })).toHaveCount(0);
          await expect(page.getByRole('button', { name: '删除体重记录', exact: true })).toHaveCount(0);
        }
        if (entry.path === '/') {
          await expect(page.getByText('我们已经相伴 43 天啦')).toBeVisible();
          await expect(page.getByRole('img', { name: '鱼蛋和咪咪坐在纸船上晒太阳' })).toBeVisible();
          await expect(page.getByRole('link', { name: '爸爸写给你的信' })).toHaveAttribute('href', '/about#letter');
          const journal = page.getByRole('region', { name: '成长日志' });
          await expect(journal.getByRole('link', { name: /鱼蛋出生记/ })).toHaveAttribute('href', '/blog/yudan-birth-story');
          await expect(journal.getByRole('link', { name: /雅典娜/ })).toHaveAttribute('href', '/blog/00-prologue-a-sister-named-athena');
          const chart = page.getByRole('group', { name: '体重趋势图，点按图表可查看最近数据点的日期和体重', exact: true });
          const openChart = page.getByRole('button', { name: '成长曲线', exact: true });
          await expect(chart).toHaveCount(0);
          await openChart.click();
          await expect(chart).toBeVisible();
          const dialog = page.getByRole('dialog', { name: '体重成长曲线' });
          await expect(dialog.getByRole('link', { name: '查看完整档案' })).toHaveAttribute('href', '/health?tab=weight');
          expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          await page.keyboard.press('Escape');
          await expect(chart).toHaveCount(0);
          await expect(openChart).toBeFocused();
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: testInfo.outputPath(`dashboard-${width}.png`), fullPage: true });
        }
        if (entry.path === '/blog') {
          await page.screenshot({ path: testInfo.outputPath(`journal-${width}.png`), fullPage: true });
        }
        if (entry.path === '/ledger') {
          await expect(page.getByRole('region', { name: '月度支出', exact: true })).toBeVisible();
        }
        await expectNoHorizontalOverflow(page);
      });
    }
    expect(observed.writes).toEqual([]);
    expect(observed.errors).toEqual([]);
  });

  test(`health categories remain usable and read-only for a guest at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const observed = await installGuestFixtures(page);
    await page.goto('/health');
    await waitForInteractivePage(page);
    const categories = page.getByRole('navigation', { name: '保健档案分类', exact: true });
    const weight = categories.getByRole('button', { name: '体重', exact: true });
    const vaccines = categories.getByRole('button', { name: '疫苗', exact: true });
    const care = categories.getByRole('button', { name: '卓正儿保', exact: true });
    await expect(weight).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: '测量记录', exact: true })).toBeVisible();

    await vaccines.click();
    await expect(vaccines).toHaveAttribute('aria-pressed', 'true');
    await expect(weight).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('heading', { name: '接种计划', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '测量记录', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '登记', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '自费', exact: true }).click();
    await expect(page.getByRole('button', { name: '自费', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expectNoHorizontalOverflow(page);

    await care.click();
    await expect(care).toHaveAttribute('aria-pressed', 'true');
    await expect(vaccines).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('heading', { name: '卓正儿童保健时间', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await weight.click();
    await expect(weight).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: '体重成长曲线', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '登录后记录', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(observed.writes).toEqual([]);
    expect(observed.errors).toEqual([]);
  });

  test(`journal search, tag filtering and article contents navigation work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const observed = await installGuestFixtures(page);
    await page.goto('/blog');
    await waitForInteractivePage(page);
    if (width < 640) await page.getByRole('button', { name: '打开搜索' }).click();
    const search = page.getByRole('searchbox', { name: '搜索文章', exact: true });
    await search.fill('鱼蛋出生记');
    await expect(page.getByRole('link', { name: new RegExp(birthStoryTitle) })).toBeVisible();
    await expect(page.getByRole('heading', { name: '账单 skill', exact: true })).toHaveCount(0);
    await search.fill('无匹配内容的测试关键词');
    await expect(page.getByText('没有找到匹配的文章', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '清除筛选', exact: true }).click();
    await expect(search).toHaveValue('');
    await expect(page.getByRole('heading', { name: birthStoryTitle, exact: true })).toBeVisible();
    const categories = page.getByRole('navigation', { name: '日志分类', exact: true });
    const stories = categories.getByRole('button', { name: '成长故事', exact: true });
    const tech = categories.getByRole('button', { name: '技术笔记', exact: true });
    const all = categories.getByRole('button', { name: '全部', exact: true });
    await expect(stories).toHaveAttribute('aria-pressed', 'true');
    await tech.click();
    await expect(tech).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: '账单 skill', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: birthStoryTitle, exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '出生日记', exact: true })).toHaveCount(0);
    await search.fill('鱼蛋出生记');
    await expect(page.getByText('没有找到匹配的文章', { exact: true })).toBeVisible();
    await all.click();
    await expect(search).toHaveValue('鱼蛋出生记');
    await expect(page.getByRole('heading', { name: birthStoryTitle, exact: true })).toBeVisible();
    await page.getByRole('button', { name: '清除搜索', exact: true }).click();
    await expect(page.getByRole('heading', { name: '账单 skill', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: birthStoryTitle, exact: true })).toBeVisible();
    await stories.click();
    const birthTag = page.getByRole('button', { name: '出生日记', exact: true });
    await birthTag.click();
    await expect(birthTag).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: '账单 skill', exact: true })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await tech.click();
    await expect(page.getByRole('button', { name: '全部标签', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: '账单 skill', exact: true })).toBeVisible();
    await stories.click();
    await expect(page.getByRole('button', { name: '全部标签', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('link', { name: new RegExp(birthStoryTitle) }).click();
    await expect(page.getByRole('heading', { level: 1, name: birthStoryTitle, exact: true })).toBeVisible();
    await waitForInteractivePage(page);
    await expectActiveNavigation(page, width, '/blog');
    const contents = page.getByRole('button', { name: '文章目录', exact: true });
    await expect(contents).toBeVisible();
    const initiallyExpanded = await contents.getAttribute('aria-expanded') === 'true';
    await contents.click();
    await expect(contents).toHaveAttribute('aria-expanded', String(!initiallyExpanded));
    if (initiallyExpanded) await contents.click();
    await expect(contents).toHaveAttribute('aria-expanded', 'true');
    const sectionName = '8月12日9点16分，我们见面了';
    const sectionLink = page.getByRole('link', { name: sectionName, exact: true });
    const fragment = await sectionLink.getAttribute('href');
    await sectionLink.click();
    await expect.poll(() => page.evaluate(() => decodeURIComponent(window.location.hash))).toBe(fragment);
    await expect(page.getByRole('heading', { name: sectionName, exact: true })).toBeInViewport();
    await expectNoHorizontalOverflow(page);
    expect(observed.writes).toEqual([]);
    expect(observed.errors).toEqual([]);
  });
}

test('the illustrated journal follows Shanghai birthdays and opens Mimi’s chapter', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const observed = await installGuestFixtures(page);
  await page.goto('/');
  await waitForInteractivePage(page);
  const cover = page.locator('.cover-art');
  await expect.poll(() => cover.evaluate(img => img.currentSrc)).toMatch(/pond-mobile\.webp$/);
  for (const [day, image, caption] of [
    ['2027-02-11', 'crawl', '鱼蛋和咪咪一起追蝴蝶'],
    ['2027-08-11', 'steps', '咪咪陪鱼蛋学走路'],
    ['2029-08-11', 'school', '咪咪和小鸟陪着背上书包的鱼蛋'],
  ]) {
    // Sixteen hundred UTC is midnight of the following day in Shanghai.
    await page.clock.setFixedTime(new Date(day + 'T16:00:00Z'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(cover).toHaveAttribute('alt', caption);
    await expect(cover).toHaveAttribute('src', '/yudan-' + image + '.webp');
    await cover.evaluate(img => img.decode());
    const art = await cover.boundingBox();
    const letter = await page.getByRole('link', { name: '爸爸写给你的信' }).boundingBox();
    expect(art.y).toBeGreaterThan(letter.y + letter.height);
    await expectNoHorizontalOverflow(page);
  }
  await page.getByRole('link', { name: '爸爸写给你的信' }).click();
  await expect(page.locator('#letter')).toBeInViewport();
  await page.goto('/');
  await waitForInteractivePage(page);
  await expect(cover).toHaveAttribute('src', '/yudan-school.webp');
  await page.getByRole('link', { name: /奶牛猫雅典娜/ }).click();
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('《奶牛猫雅典娜》序章：你有一只叫雅典娜的姐姐');
  await expect(page.getByRole('img', { name: /咪咪趴在两本书上/ })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(observed.writes).toEqual([]);
  expect(observed.errors).toEqual([]);
});

for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
  test(`mobile dashboard shows weight and next action above the dock at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    const observed = await installGuestFixtures(page);
    await page.goto('/');
    await waitForInteractivePage(page);

    const priorities = page.getByRole('region', { name: '今日重点', exact: true });
    await expect(priorities.getByRole('link', { name: /最新体重/ })).toContainText('3.56');
    await expect(priorities.getByRole('heading', { name: /乙肝疫苗/ })).toBeVisible();
    const priorityBounds = await priorities.boundingBox();
    const dockBounds = await page.getByRole('navigation', { name: '底部导航', exact: true }).boundingBox();
    expect(priorityBounds.y).toBeGreaterThanOrEqual(0);
    expect(priorityBounds.y + priorityBounds.height).toBeLessThanOrEqual(dockBounds.y);
    await expect(page.getByText('示例数据，真实记录未公开', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'GitHub 登录', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`mobile-home-${viewport.width}.png`) });

    const care = priorities.getByRole('link', { name: /儿保/ });
    await expect(care).toBeVisible();
    await expect(care).toHaveAttribute('href', '/health?tab=care');
    await priorities.locator('summary').filter({ hasText: '查看全部近期事项' }).click();
    await expect(priorities.getByRole('link', { name: '查看儿保时间表' })).toHaveAttribute('href', '/health?tab=care');
    await page.locator('summary').filter({ hasText: '示例数据，真实记录未公开' }).click();
    await expect(page.getByText(/使用已授权的 GitHub 账号登录后/)).toBeVisible();
    await expect(page.getByRole('button', { name: '记录体重', exact: true })).toHaveCount(0);
    expect(observed.writes).toEqual([]);
    expect(observed.errors).toEqual([]);
  });
}
