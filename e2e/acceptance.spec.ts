import { expect, test, type Page } from '@playwright/test';

// Each test opens a new browser, so it starts from the first state: demo date 11/11/2026 08:00, personas Trang, Khoa, Hạnh.
async function as(page: Page, persona: 'trang' | 'khoa' | 'hanh') {
  await page.context().addCookies([{ name: 'uid', value: persona, url: test.info().project.use.baseURL! }]);
}
const money = (n: number) => n.toLocaleString('vi-VN') + 'đ';
async function state(page: Page) { return (await page.request.get('/api/state')).json(); }

test('US01 suggested budget, editable', async ({ page }) => {
  await as(page, 'khoa');
  await page.goto('/setup');
  const budget = page.locator('#budget');
  await expect(budget).toHaveValue(money(3_100_000));
  await expect(page.getByText('Gợi ý từ mức chi giữa của 3 tháng gần nhất')).toBeVisible();
  await budget.fill('3500000');
  await expect(budget).toHaveValue(money(3_500_000));
});

test('US02 savings goal lowers the preview; above 50% refused', async ({ page }) => {
  await as(page, 'khoa');
  await page.goto('/setup');
  const preview = page.getByRole('region', { name: 'Xem trước' });
  await page.getByRole('button', { name: 'Không', exact: true }).click();
  const before = await preview.innerText();
  await page.getByRole('button', { name: money(500_000) }).click();
  await expect(preview).not.toHaveText(before);
  await page.getByRole('button', { name: 'Khác' }).click(); // starts at a valid 10% of the budget
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeEnabled();
  await page.getByLabel('Số tiền khác').fill('2000000'); // more than half of 3,100,000
  await expect(page.getByRole('button', { name: 'Bắt đầu' })).toBeDisabled();
});

test('US03 bills listed; unticking one raises the preview', async ({ page }) => {
  await as(page, 'khoa');
  await page.goto('/setup');
  await expect(page.getByText('Cước điện thoại')).toBeVisible();
  await expect(page.getByText('Ngày 15')).toBeVisible();
  const preview = page.getByRole('region', { name: 'Xem trước' });
  const read = async () => Number((await preview.innerText()).replace(/\D/g, ''));
  const a = await read();
  await page.getByRole('checkbox').first().uncheck();
  await expect.poll(read).toBeGreaterThan(a);
});

test('US04 card shows today within 1 second after set-up', async ({ page }) => {
  await as(page, 'khoa');
  await page.goto('/setup');
  await page.getByRole('button', { name: money(500_000) }).click();
  await page.getByRole('button', { name: 'Bắt đầu' }).click();
  await page.waitForURL('/');
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByText('Hôm nay bạn còn tiêu được')).toBeVisible();
  const ms = Date.now() - t0;
  test.info().annotations.push({ type: 'card_ms', description: String(ms) });
  expect(ms).toBeLessThan(1000);
});

test('US05 success screen shows remaining; hidden when the engine is late', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/pay');
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  const line = page.getByRole('region', { name: 'Tiền tiêu hôm nay' });
  await expect(line).toContainText(money(45_000));
  await page.goto('/pay');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  await expect(page.getByRole('img', { name: 'Thành công' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tiền tiêu hôm nay' })).toHaveCount(0);
});

test('US06 never a negative number: used-up state and tomorrow estimate', async ({ page }) => {
  await as(page, 'trang');
  await page.request.post('/api/payments', { data: { merchant: 'Siêu thị mini', amount: 130_000, type: 'wallet' } });
  await page.goto('/');
  await expect(page.getByText('Bạn đã dùng hết phần hôm nay')).toBeVisible();
  await expect(page.getByText(`Ngày mai còn khoảng ${money(87_000)}`)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('-40.000');
});

test('US07 explanation lists every term of the formula', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/explain');
  for (const t of ['Ngân sách tháng 11', 'Để dành trước', 'Đã chi đến hết hôm qua', 'Hóa đơn sắp tới', 'Số ngày còn lại', 'Dự phòng chi ngoài MoMo'])
    await expect(page.getByText(t, { exact: true })).toBeVisible();
  await expect(page.getByText(money(90_000)).first()).toBeVisible();
});

test('US08 quick add lowers today at once', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/quick-add');
  await page.getByRole('tab', { name: 'Nhập số tiền' }).click();
  await page.getByRole('button', { name: money(30_000) }).click();
  await page.getByRole('button', { name: 'Thêm khoản tiêu' }).click();
  await page.waitForURL('/');
  expect((await state(page)).card.remaining).toBe(60_000);
});

test('US09 Sunday sheet with four ranges sets E for the next 7 days', async ({ page }) => {
  await as(page, 'trang');
  await page.request.post('/api/demo/clock', { data: { action: 'sunday-evening' } });
  await page.goto('/sunday');
  await expect(page.getByRole('radio')).toHaveCount(4);
  await page.getByRole('radio', { name: /200\.000đ đến 500\.000đ/ }).click();
  await page.getByRole('button', { name: 'Lưu' }).click();
  await page.waitForURL('/');
  await page.request.post('/api/demo/clock', { data: { action: 'next-day' } });
  expect((await state(page)).card.E).toBe(50_000);
});

test('US10 actions are logged as events', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/');
  await page.waitForTimeout(1500); // card_viewed fires after 1 second on screen
  await page.goto('/explain');
  await expect(page.getByText('Số ngày còn lại', { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await page.goto('/pay');
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  await expect(page.getByRole('region', { name: 'Tiền tiêu hôm nay' })).toBeVisible();
  await page.waitForTimeout(500);
  const f = await (await page.request.get('/api/admin/funnel')).json();
  const rows: { name: string; events: number }[] = Array.isArray(f) ? f : f.rows ?? f.events;
  const n = (name: string) => rows.find((r) => r.name === name)?.events ?? 0;
  expect(n('allowance_card_viewed')).toBeGreaterThan(0);
  expect(n('allowance_explain_opened')).toBeGreaterThan(0);
  expect(n('allowance_success_line_viewed')).toBeGreaterThan(0);
});

test('AI quick add: sentence is proposed, edited and saved only after confirming', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/quick-add');
  await page.getByRole('textbox').fill('phở 50, gửi xe 5k');
  await page.getByRole('button', { name: 'Đọc giúp tôi' }).click();
  await expect(page.getByLabel('Số tiền')).toHaveCount(2);
  expect((await state(page)).card.remaining).toBe(90_000); // nothing saved yet
  await page.getByLabel('Số tiền').first().fill('45000');
  await page.getByRole('button', { name: /Thêm 2 khoản/ }).click();
  await page.waitForURL('/');
  expect((await state(page)).card.remaining).toBe(40_000);
});

test('BR10 raising the budget changes today only; past days on the Calendar stay the same', async ({ page }) => {
  await as(page, 'trang');
  const days = async () => (await (await page.request.get('/api/allowance/month')).json()).days.map((d: { allowance: number }) => d.allowance);
  const before = await days();
  await page.goto('/settings');
  await page.getByLabel('Ngân sách tháng', { exact: true }).fill('10000000');
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await page.waitForURL('/');
  const after = await days();
  expect(after.slice(0, -1)).toEqual(before.slice(0, -1));
  expect(after.at(-1)).toBe(190_000);
});

test('Settings remember a notification that was turned off', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/settings');
  await page.getByRole('switch', { name: /Tin tốt buổi sáng/ }).uncheck();
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await page.waitForURL('/');
  await page.goto('/settings');
  await expect(page.getByRole('switch', { name: /Tin tốt buổi sáng/ })).not.toBeChecked();
  await expect(page.getByRole('switch', { name: /Ước lượng Chủ nhật/ })).toBeChecked();
});

test('Try a purchase: shows today and the days after, saves nothing', async ({ page }) => {
  await as(page, 'trang');
  await page.request.patch('/api/plan', { data: { goodnewsOptOut: false } }); // a visitor with stored data can list their own events
  await page.goto('/');
  await page.getByRole('link', { name: /Thử trước một khoản/ }).click();
  const result = page.getByRole('region', { name: 'Kết quả thử' });
  await expect(result).toContainText('Nhập số tiền');
  const input = page.getByLabel('Khoản sắp mua khoảng bao nhiêu?');
  await input.fill('50000');
  await expect(result).toContainText('Vừa trong phần hôm nay');
  await expect(result).toContainText(money(40_000));
  await input.fill('130000');
  await expect(result).toContainText(`Quá phần hôm nay ${money(40_000)}`);
  await expect(result).toContainText(money(87_000)); // the same tomorrow as US06 after really paying
  await input.fill('2000000');
  await expect(result).toContainText(`Quá phần còn lại của tháng ${money(200_000)}`);
  await input.press('Backspace'); // the cursor is after "đ"
  await expect(input).toHaveValue(money(200_000));
  await page.waitForTimeout(1400); // the event is sent once the amount stops changing
  await page.getByRole('button', { name: 'Xong' }).click();
  await page.waitForURL('/');
  const s = await state(page);
  expect(s.card.remaining).toBe(90_000);
  const f = await (await page.request.get('/api/admin/funnel')).json();
  const e = f.recent.find((x: { name: string }) => x.name === 'allowance_tried');
  expect(JSON.stringify(e.props)).not.toContain('000'); // the amount is not logged
});

test('Try a purchase before set-up points to set-up', async ({ page }) => {
  await as(page, 'khoa');
  await page.goto('/try');
  await expect(page.getByRole('link', { name: 'Bắt đầu thiết lập' })).toBeVisible();
});

/** The server gets the request but its answer is lost on the way back. */
async function loseFirstAnswer(page: Page, path: string) {
  let n = 0;
  await page.route(`**${path}`, async (r) => { if (++n === 1) { await r.fetch(); await r.abort(); } else await r.continue(); });
}

test('A lost answer: the amount is locked, checking again saves nothing twice, also after a reload', async ({ page }) => {
  await as(page, 'trang');
  await loseFirstAnswer(page, '/api/payments');
  await page.goto('/pay');
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  await expect(page.getByText('Chưa biết đã ghi hay chưa')).toBeVisible();
  await expect(page.getByRole('button', { name: '9', exact: true })).toHaveCount(0); // no keypad: the amount cannot change
  await page.reload();
  await expect(page.getByText('Chưa biết đã ghi hay chưa')).toBeVisible();
  await page.getByRole('button', { name: 'Kiểm tra lại' }).click();
  await expect(page.getByText('Thanh toán thành công')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tiền tiêu hôm nay' })).toContainText(money(45_000));
  expect((await state(page)).card.remaining).toBe(45_000);
});

test('Quick add can be undone from the message and from the list', async ({ page }) => {
  await as(page, 'trang');
  const add = async () => {
    await page.goto('/quick-add');
    await page.getByRole('textbox').fill('phở 50, gửi xe 5k');
    await page.getByRole('button', { name: 'Đọc giúp tôi' }).click();
    await page.getByRole('button', { name: /Thêm 2 khoản/ }).click();
    await page.waitForURL('/');
    await expect(page.getByText(`Đã thêm 2 khoản, ${money(55_000)}`)).toBeVisible();
  };
  await add();
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect(page.getByText('Đã hoàn tác 2 khoản')).toBeVisible();
  expect((await state(page)).card.remaining).toBe(90_000);
  await add();
  await page.getByRole('button', { name: 'Hoàn tác gửi xe (tiền mặt)' }).click();
  await expect(page.getByText('Đã hoàn tác', { exact: true })).toBeVisible();
  expect((await state(page)).card.remaining).toBe(40_000);
});

test('Two visitors do not see each other; starting over gives the first state again', async ({ browser }) => {
  const open = async () => { const c = await browser.newContext({ baseURL: test.info().project.use.baseURL }); return c.newPage(); };
  const a = await open(), b = await open();
  await as(a, 'trang'); await as(b, 'trang');
  await a.goto('/pay');
  await a.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  await expect(a.getByText('Thanh toán thành công')).toBeVisible();
  await b.goto('/');
  await expect(b.getByText(money(90_000)).first()).toBeVisible();
  await a.goto('/');
  await expect(a.getByText(money(45_000)).first()).toBeVisible();
  await a.getByRole('button', { name: 'Mở công cụ demo' }).click();
  await a.getByRole('button', { name: 'Đặt lại dữ liệu của tôi' }).click();
  await expect(a.getByText(money(90_000)).first()).toBeVisible();
});

test('A new month: last month’s amounts are used again with one press', async ({ page }) => {
  await as(page, 'trang');
  await page.request.post('/api/demo/clock', { data: { action: 'next-month' } });
  await page.goto('/');
  await expect(page.getByText('Dùng lại mức của tháng 11?')).toBeVisible();
  await page.getByRole('button', { name: 'Dùng lại', exact: true }).click();
  await expect(page.getByText('Hôm nay bạn còn tiêu được')).toBeVisible();
  await expect(page.getByText(money(109_000)).first()).toBeVisible();
});

test('The amount is in the first HTML, before any script runs', async ({ browser }) => {
  const c = await browser.newContext({ baseURL: test.info().project.use.baseURL, javaScriptEnabled: false });
  const page = await c.newPage();
  await page.goto('/');
  await expect(page.getByText(money(90_000)).first()).toBeVisible();
});

test('The Back button after a payment shows the new amount', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/');
  await page.getByRole('button', { name: 'Mở công cụ demo' }).click();
  await page.getByRole('link', { name: 'Thanh toán thử' }).click();
  await page.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
  await expect(page.getByText('Thanh toán thành công')).toBeVisible();
  await page.goBack();
  await expect(page.getByText(`Đã tiêu ${money(45_000)} trên ${money(90_000)} của hôm nay`)).toBeVisible();
  await page.goForward(); await page.goBack();
  await expect(page.getByText(`Đã tiêu ${money(45_000)} trên ${money(90_000)} của hôm nay`)).toBeVisible();
});

test('Offline, a link keeps the person on the screen they are on', async ({ page, context }) => {
  await as(page, 'trang');
  await page.goto('/calendar');
  await expect(page.getByText('Tháng 11, 2026')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('link', { name: 'Tổng quan' }).click();
  await expect(page.getByText('Mất mạng.')).toBeVisible();
  await expect(page.getByText('Tháng 11, 2026')).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link', { name: 'Tổng quan' }).click();
  await expect(page.getByText('Hôm nay bạn còn tiêu được')).toBeVisible();
});

/** Trang on 5 December with last month's budget. */
async function fifthOfDecember(page: Page) {
  await as(page, 'trang');
  const go = (action: string) => page.request.post('/api/demo/clock', { data: { action } });
  await go('next-month');
  await page.request.post('/api/setup', { data: { from: 'previous', consent: true } });
  for (let i = 0; i < 4; i++) await go('next-day');
  return () => go('next-day');
}

test('A bill typed as a note is ticked in advance; the rent is not deducted twice', async ({ page }) => {
  const nextDay = await fifthOfDecember(page);
  await page.goto('/quick-add');
  await page.getByRole('textbox').fill('tiền nhà 3tr ck');
  await page.getByRole('button', { name: 'Đọc giúp tôi' }).click();
  await expect(page.getByRole('radio', { name: /Tiền nhà, đã giữ/ })).toBeChecked();
  await expect(page.getByText('Tiền này đã giữ sẵn nên số hôm nay không đổi.')).toBeVisible();
  await page.getByRole('button', { name: /Thêm 1 khoản/ }).click();
  await page.waitForURL('/');
  expect((await state(page)).card.remaining).toBe(125_000);
  await nextDay();
  await page.goto('/');
  await expect(page.getByText(money(130_000)).first()).toBeVisible();
});

test('"Đã trả" with the keyboard: links the row saved before, and the link can be taken off', async ({ page }) => {
  const nextDay = await fifthOfDecember(page);
  await page.request.post('/api/transactions/quick-add', { data: { amount: 3_000_000, method: 'bank' } });
  await nextDay();
  await page.goto('/');
  await expect(page.getByText(money(15_000)).first()).toBeVisible(); // deducted twice, as before the change
  const paid = page.getByRole('link', { name: 'Đã trả Tiền nhà' });
  await paid.focus(); await page.keyboard.press('Enter');
  const use = page.getByRole('button', { name: /Dùng khoản/ });
  await expect(use).toBeVisible();
  await use.focus(); await page.keyboard.press('Enter');
  await page.waitForURL('/');
  await expect(page.getByText(money(130_000)).first()).toBeVisible();
  await page.getByRole('button', { name: 'Bỏ nối Tiền nhà' }).click();
  await expect(page.getByText(money(15_000)).first()).toBeVisible();
});

test('"Đã trả" with another amount, and a part payment that is not finished', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/');
  await page.getByRole('link', { name: 'Đã trả Điện' }).click();
  const amount = page.getByRole('textbox', { name: 'Số tiền' });
  await expect(amount).toHaveValue(money(400_000));
  await amount.fill('200000');
  await expect(page.getByRole('button', { name: 'Thêm khoản tiêu' })).toBeDisabled(); // paid in full or not?
  await page.getByRole('radio', { name: 'Còn trả tiếp' }).check();
  await expect(page.getByText(`Điện vẫn được giữ đủ ${money(400_000)}`)).toBeVisible();
  await amount.fill('437000');
  await expect(page.getByText(`${money(37_000)} chia đều cho các ngày còn lại từ ngày mai`)).toBeVisible();
  await page.getByRole('button', { name: `Ghi đã trả ${money(437_000)}` }).click();
  await page.waitForURL('/');
  const s = await state(page);
  expect(s.card.remaining).toBe(90_000);
  expect(s.upcoming.map((b: { billId: string }) => b.billId)).toEqual(['net']);
});

test('Sunday: the sheet tells tomorrow’s amount before saving', async ({ page }) => {
  await as(page, 'trang');
  await page.request.post('/api/demo/clock', { data: { action: 'sunday-evening' } });
  await page.goto('/sunday');
  await page.getByRole('radio', { name: /200\.000đ đến 500\.000đ/ }).click();
  await expect(page.getByRole('region', { name: 'Từ ngày mai' })).toContainText(`${money(46_000)} mỗi ngày`);
  await page.getByRole('button', { name: 'Lưu' }).click();
  await page.waitForURL('/');
  await page.request.post('/api/demo/clock', { data: { action: 'next-day' } });
  await page.goto('/');
  await expect(page.getByText(money(46_000)).first()).toBeVisible();
});

test('Quick add says where the sentence goes', async ({ page }) => {
  await as(page, 'trang');
  await page.goto('/quick-add');
  await expect(page.getByText('đọc theo từ khóa ngay trong ứng dụng, không gửi cho bên khác')).toBeVisible(); // this build has no Gemini key
  await page.route('**/api/state', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, json: { ...(await a.json()), ai: true } }); });
  await page.reload();
  await expect(page.getByText('được gửi tới Google (Gemini)')).toBeVisible();
  await page.unroute('**/api/state'); await page.route('**/api/state', (r) => r.abort()); // unknown: say the careful thing
  await page.reload();
  await expect(page.getByText('được gửi tới Google (Gemini)')).toBeVisible();
});

test('A used-up budget still lets the user write down spending', async ({ page }) => {
  await as(page, 'trang');
  await page.request.post('/api/payments', { data: { amount: 2_000_000 } });
  await page.request.post('/api/demo/clock', { data: { action: 'next-day' } });
  await page.goto('/');
  await expect(page.getByText('Ngân sách tháng này đã dùng hết')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tiêu ngoài MoMo' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vì sao là con số này?' })).toBeVisible();
});
