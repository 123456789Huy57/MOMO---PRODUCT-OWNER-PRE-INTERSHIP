import { expect, test, type Page } from '@playwright/test';

const SCREENS = ['/', '/calendar', '/explain', '/pay', '/quick-add', '/try', '/settings', '/setup', '/sunday', '/admin/funnel'];
async function as(page: Page, persona: string) { await page.context().addCookies([{ name: 'uid', value: persona, url: test.info().project.use.baseURL! }]); }
async function check(page: Page, where: string) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const found = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (n: Document, o: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
    const small = [...document.querySelectorAll('body *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    return { axe: r.violations.map((v) => `${v.id}: ${v.nodes[0].target.join(' ')}`), small, wide: document.documentElement.scrollWidth > window.innerWidth };
  });
  expect(found, where).toEqual({ axe: [], small: 0, wide: false });
}

for (const persona of ['trang', 'khoa']) {
  test(`no accessibility problem found by axe on any screen, ${persona}`, async ({ page }) => {
    await as(page, persona);
    const titles = new Set<string>();
    for (const s of SCREENS) { await page.goto(s); await check(page, `${persona} ${s}`); titles.add(await page.title()); }
    expect(titles.size).toBe(SCREENS.length);
  });
}

test('the card in its other states, the demo tools and a narrow screen', async ({ page }) => {
  await as(page, 'trang');
  const pay = (amount: number) => page.request.post('/api/payments', { data: { amount } });
  await pay(80_000); await page.goto('/'); await check(page, 'low');
  await pay(130_000); await page.reload(); await check(page, 'used up');
  await pay(2_000_000); await page.request.post('/api/demo/clock', { data: { action: 'next-day' } }); await page.reload(); await check(page, 'exhausted');
  await page.getByRole('button', { name: 'Mở công cụ demo' }).click(); await check(page, 'demo tools');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const s of ['/', '/calendar', '/quick-add', '/settings']) { await page.goto(s); await check(page, `320 px ${s}`); }
});

test('bills and the weekly estimate: a note that looks like a bill, a part payment, "Đã trả", a linked bill', async ({ page }) => {
  await as(page, 'trang');
  const post = (path: string, data: object) => page.request.post(path, { data });
  await page.goto('/quick-add');
  await page.getByRole('textbox').fill('tiền điện 400k, tiền mạng 100k');
  await page.getByRole('button', { name: 'Đọc giúp tôi' }).click();
  await page.getByRole('radio', { name: /Internet, đã giữ/ }).check();
  await expect(page.getByText('Internet đã trả đủ chưa?')).toBeVisible();
  await check(page, 'bill choice');
  await post('/api/transactions/quick-add', { items: [{ label: 'tiền điện', amount: 400_000 }, { label: 'mạng', amount: 200_000, billId: 'net' }] });
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Bỏ nối Internet' })).toBeVisible(); await check(page, 'linked bill');
  await page.goto('/quick-add?bill=power'); await expect(page.getByText('Bạn đã ghi khoản này rồi?')).toBeVisible(); await check(page, 'paid bill sheet');
  await post('/api/demo/clock', { action: 'sunday-evening' }); await post('/api/estimates', { range: '500to1000' }); await post('/api/demo/clock', { action: 'next-day' });
  await page.goto('/'); await expect(page.getByText('Phần còn lại chỉ đủ cho tiền mặt đã ước lượng')).toBeVisible(); await check(page, 'estimate takes the rest');
  await page.goto('/explain'); await check(page, 'explain with an estimate');
});

test('keyboard: Tab stays in a sheet, Escape closes it, the focus goes back', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/try');
  await expect(page.getByLabel('Khoản sắp mua khoảng bao nhiêu?')).toBeVisible();
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
  for (let i = 0; i < 12; i++) { await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab'); expect(await inside()).toBe(true); }
  await page.goto('/');
  const open = page.getByRole('button', { name: 'Mở công cụ demo' });
  await open.click();
  await expect(page.getByRole('dialog', { name: 'Công cụ demo' })).toBeVisible();
  expect(await inside()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.goto('/quick-add');
  await page.getByRole('tab', { name: 'Gõ nhanh' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Nhập số tiền' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Nhập số tiền' })).toHaveAttribute('aria-selected', 'true');
});

test('without a network: money buttons wait, what was typed stays, /try still answers', async ({ page, context }) => {
  await as(page, 'trang');
  await page.goto('/quick-add');
  await page.getByRole('textbox').fill('phở 50');
  await page.getByRole('button', { name: 'Đọc giúp tôi' }).click();
  await expect(page.getByRole('button', { name: /Thêm 1 khoản/ })).toBeEnabled();
  await context.setOffline(true);
  await expect(page.getByText('Mất mạng.')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Chờ có mạng' })).toBeDisabled();
  await expect(page.getByLabel('Tên khoản chi')).toHaveValue('phở');
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: /Thêm 1 khoản/ })).toBeEnabled();
  await page.goto('/try');
  await expect(page.getByLabel('Khoản sắp mua khoảng bao nhiêu?')).toBeVisible();
  await context.setOffline(true);
  await page.getByLabel('Khoản sắp mua khoảng bao nhiêu?').fill('50000');
  await expect(page.getByText('Vừa trong phần hôm nay')).toBeVisible();
});

test('errors are written for the user', async ({ page }) => {
  await as(page, 'trang');
  const technical = /fetch|JSON|Unexpected|undefined|Error/;
  await page.route('**/api/state', (r) => r.abort());
  await page.goto('/settings');
  await expect(page.locator('p[role=alert]')).toHaveText(/Máy chủ chưa trả lời/);
  await page.unroute('**/api/state');
  await page.goto('/setup');
  await page.route('**/api/setup', (r) => r.fulfill({ status: 500, body: '' }));
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.locator('p[role=alert]')).toHaveText(/Máy chủ đang gặp lỗi/);
  await page.goto('/pay');
  await page.route('**/api/payments', (r) => r.fulfill({ status: 502, body: '<html>Bad gateway</html>' }));
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  await expect(page.getByText('Chưa biết đã ghi hay chưa')).toBeVisible();
  expect(await page.locator('main').innerText()).not.toMatch(technical);
});

for (const [n, note] of [[2, 'phở 50, gửi xe 5k'], [2, 'tiền điện 400k, tiền mạng 200k'], [4, 'phở 50, gửi xe 5k, chợ 120k, cf 30k']] as const) {
  test(`small phone: every button in the quick-add sheet keeps its height, "${note}"`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await as(page, 'trang');
    await page.goto('/quick-add');
    await page.getByRole('textbox').fill(note);
    const read = page.getByRole('button', { name: 'Đọc giúp tôi' });
    expect((await read.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await read.click();
    const add = page.getByRole('button', { name: new RegExp(`Thêm ${n} khoản`) });
    await expect(add).toBeInViewport({ ratio: 1 }); // without scrolling
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await add.click();
    await page.waitForURL('/');
  });
}
