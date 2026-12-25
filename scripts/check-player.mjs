#!/usr/bin/env node
/**
 * Runs examples/player-check in a browser and checks what the player does.
 *
 *   npm run dev -- --port 5199 --strictPort --host 127.0.0.1
 *   npm run check:player [-- --url http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/]
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const at = process.argv.indexOf('--url');
const base = at > 0 ? process.argv[at + 1] : 'http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/';
const browser = await chromium.launch();
let failed = 0, passed = 0;

async function run(name, query, body, first = query.includes('task=') ? 'lblTask' : 'lblWho') {
  const context = await browser.newContext({ viewport: { width: 1500, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  const errors = [], lines = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const c = n => page.locator(`[data-control-name="${n}"]`);
  const is = async (what, read, want) => {
    let got;
    for (let i = 0; i < 30; i++) { got = await read(); if (JSON.stringify(got) === JSON.stringify(want)) break; await page.waitForTimeout(50); }
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) passed++; else failed++;
    lines.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${ok ? '' : ` (got ${JSON.stringify(got)}, expected ${JSON.stringify(want)})`}`);
  };
  const text = n => async () => (await c(n).first().innerText()).trim();
  const press = n => c(n).first().locator('button').click();
  try {
    await page.goto(`${base}?app=examples/player-check/app.json${query}`);
    await c(first).waitFor();
    await body({ page, context, c, is, text, press });
    await is('nothing went wrong in the browser', async () => errors, []);
  } catch (e) { failed++; lines.push(`FAIL ${name}: ${String(e).slice(0, 400)}`); }
  console.log(lines.join('\n'));
  await context.close();
}

await Promise.all([
  run('inputs', '', async ({ page, c, is, text, press }) => {
    await is('the mock person runs the app', text('lblWho'), 'Mock User / mock@example.com');
    await is('a formula reads what another control starts with', text('lblTyped'), 'Typed: start');
    await is('a formula reads the place of a control, and one drawn after it', text('lblReads'), 'Next to 10, late');
    await c('txtName').locator('input').fill('abc');
    await is('a formula reads what is typed', text('lblTyped'), 'Typed: abc');
    await press('btnReset');
    await is('Reset puts the default back', async () => [await c('txtName').locator('input').inputValue(), await text('lblTyped')()], ['start', 'Typed: start']);
    await press('btnFocus');
    await is('SetFocus moves to the input', () => page.evaluate(() => document.activeElement?.closest('[data-control-name]')?.getAttribute('data-control-name')), 'txtName');
    await is('a multi-line input is one', () => c('txtNote').locator('textarea').count(), 1);
    await is('a drop down starts with its default', text('lblSize'), 'Size: Medium');
    await c('ddSize').locator('[role=combobox]').click();
    await is('a drop down offers its Items', () => page.locator('[role=option]').allInnerTexts(), ['Small', 'Medium', 'Large']);
    await page.locator('[role=option]').nth(2).click();
    await is('a drop down gives what is chosen', text('lblSize'), 'Size: Large');
    await c('cmbTask').locator('[role=combobox]').click();
    for (const i of [0, 1]) await page.locator('[role=option], [role=menuitemcheckbox]').nth(i).click();
    await page.keyboard.press('Escape');
    await is('a combo box gives all that is chosen', text('lblPicked'), 'Picked 2');
    await c('dtDue').locator('input').fill('2026-03-04');
    await is('a date picker gives the day chosen', text('lblDue'), 'Due 2026-03-04');
    await c('tglDone').locator('div').last().click();
    await is('a toggle gives its value', text('lblDone'), 'Done');
    await is('IfError and IsError see errors, and blank is not one', text('lblErrors'), '-1 -2 blank stays blank 12 is a number');
  }),
  run('gallery and formulas', '', async ({ page, c, is, text, press }) => {
    await is('a gallery starts with its first row selected', text('lblSelected'), 'Selected First');
    await c('lblRow').nth(1).click();
    await is('a control without a formula selects the row and runs the gallery\'s', async () => [await text('lblSelected')(), await text('lblLog')()], ['Selected Second', 'Log: gallery Second']);
    await c('lblOpen').nth(0).click();
    await is('a control with a formula runs its own, with the row selected first', text('lblLog'), 'Log: open First');
    await c('lblOpen').nth(1).focus();
    await page.keyboard.press('Enter');
    await is('a label with a formula can be pressed with the keyboard', text('lblLog'), 'Log: open Second');
    await press('btnQueue');
    await is('Select runs the other formula after the current one', text('lblLog'), 'Log: acb');
    await press('btnOff').catch(() => {});
    await is('a disabled button does nothing', text('lblLog'), 'Log: acb');
    await press('btnTiny');
    await is('a narrow button can be pressed, whole', async () => [await text('lblLog')(), Math.round((await c('btnTiny').locator('button').boundingBox()).width)], ['Log: tiny', 30]);
  }),
  run('around the app', '', async ({ page, context, c, is, text, press }) => {
    await is('a variable no formula has set yet is blank', text('lblUnset'), 'Unset: blank');
    await is('OnVisible runs once when the app opens', text('lblVisits'), 'Visits 1, left 0');
    await press('btnGo'); await c('lblTask').waitFor(); await press('btnBack'); await c('lblWho').waitFor();
    await is('Back returns, and OnHidden and OnVisible have run', text('lblVisits'), 'Visits 2, left 1');
    await press('btnNotify');
    await is('Notify shows a banner', async () => [await page.locator('[data-notification]').getAttribute('data-notification'), await page.locator('[data-notification] span').innerText()], ['Success', 'Saved it']);
    await context.route('https://example.com/**', route => route.fulfill({ body: 'ok' }));
    const [popup] = await Promise.all([context.waitForEvent('page'), press('btnLaunch')]);
    await is('Launch opens the address with its parameters', async () => popup.url(), 'https://example.com/page?id=7');
    await press('btnBad');
    await is('Launch opens web addresses only', () => page.locator('[data-notification=Error] span').innerText(), 'Launch() was given "javascript:alert(1)", which is not a web address.');
    await page.bringToFront();
    await press('btnCopy');
    await is('Copy fills the clipboard', () => page.evaluate(() => navigator.clipboard.readText()), 'on the clipboard');
    await press('btnUnknown');
    await page.getByText('1 problem', { exact: true }).click();
    await is('a function the player lacks is listed', () => page.locator('[aria-label=Problems] li').allInnerTexts(), ['AISummarize() is not implemented. It gives blank.']);
  }),
  run('saves', '&user=Ada Lovelace <ada@example.com>', async ({ page, c, is, text, press }) => {
    await is('the link says who runs the app', text('lblWho'), 'Ada Lovelace / ada@example.com');
    await press('btnSave');
    await is('a save changes the list, and a copy taken before keeps what it had', async () => [await text('lblLog')(), await text('lblFirst')(), await text('lblCopy')()], ['Log: saved', 'List: Changed', 'Copy: First']);
    await press('btnAdd');
    await is('a row is added', async () => [await text('lblLog')(), await text('lblLast')()], ['Log: rows 3', 'Last: New by Ada Lovelace']);
    await page.getByText('Run as Ada Lovelace').click();
    await page.locator('[aria-label="Run settings"] input').first().fill('Alan Turing <alan@example.com>');
    await page.locator('[aria-label="Run settings"] label', { hasText: 'Tasks' }).locator('input').check();
    await page.getByText('Run again, keep the data').click();
    await is('another person goes on with the same data', async () => [await text('lblWho')(), await text('lblLast')()], ['Alan Turing / alan@example.com', 'Last: New by Ada Lovelace']);
    await page.locator('[aria-label="Run settings"] [aria-label=Close]').click();
    await press('btnSave');
    await is('IfError sees a refused save, and no banner is shown', async () => [await text('lblLog')(), await page.locator('[data-notification]').count()], ['Log: refused: EditPermission', 0]);
    await press('btnSaveBare');
    await is('an unchecked refused save shows a banner, and the formula goes on', async () => [await text('lblLog')(), await page.locator('[data-notification=Error] span').innerText()], ['Log: went on', 'Tasks refused to update a row.']);
    await page.getByText('Run as Alan Turing').click();
    await page.getByText('Run on fresh data').click();
    await is('fresh data starts over', async () => [await text('lblFirst')(), await text('lblLast')()], ['List: First', 'Last: Second']);
  }),
  run('link', '&task=2&text=points', async ({ c, is, text }) => {
    await is('a parameter in the link picks the start screen and the row', text('lblTask'), 'Task Second');
    await is('text=points draws text a third larger', () => c('lblTask').locator('span').evaluate(el => getComputedStyle(el).fontSize), '18.6667px');
    const look = n => () => c(n).locator('button').evaluate(el => { const s = getComputedStyle(el); return [s.backgroundColor, s.paddingLeft, el.tabIndex < 0 || el.disabled]; });
    await is('a button in view mode keeps its colours and its padding, and cannot be reached', look('btnView'), ['rgb(1, 2, 3)', '40px', true]);
    await is('a disabled button has its own colours', look('btnOff'), ['rgb(9, 9, 9)', '40px', true]);
  }),
  run('window', '&screen=SizeScreen&size=window&embed=1', async ({ page, c, is, text }) => {
    const at = n => async () => { const b = await c(n).first().boundingBox(); return [Math.round(b.x), Math.round(b.width)]; };
    await is('the canvas is as large as the window', text('lblSizeNow'), '1500 in 1500, extra large');
    await is('a control placed by a hidden one', at('lblSizeNow'), [30, 1360]);
    await page.setViewportSize({ width: 850, height: 600 });
    await is('it follows the window', text('lblSizeNow'), '850 in 850, medium');
    await is('and so do the controls', at('lblSizeNow'), [10, 710]);
    await is('and the rows of a gallery', at('lblSizeRow'), [760, 50]);
    await page.setViewportSize({ width: 500, height: 600 });
    await is('a screen keeps its smallest width', text('lblSizeNow'), '500 in 700, medium');
    await is('and scrolls in a narrower window', () => page.locator('[data-app-stage]').evaluate(el => [el.scrollWidth, el.clientWidth]), [700, 500]);
  }, 'lblSizeNow'),
]);
await browser.close();
console.log(`\n${passed} of ${passed + failed} checks passed.`);
process.exit(failed ? 1 : 0);
