#!/usr/bin/env node
/**
 * Opens examples/project-check in a browser as a person would, and checks the project panel: what it finds, what
 * follows from a button, running flows, changing columns, and the faults it has to notice.
 *
 *   npm run dev -- --port 5199 --strictPort --host 127.0.0.1
 *   npm run check:project [-- --url http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/]
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const flag = process.argv.indexOf('--url');
const base = flag > 0 ? process.argv[flag + 1] : 'http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/';
const sample = fileURLToPath(new URL('../examples/project-check', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'project-check-'));
const browser = await chromium.launch();
let failed = 0, passed = 0;

/** A copy of the sample, with some of its files changed. */
let copies = 0;
const copy = (changes = {}) => {
  const to = join(work, `copy${++copies}`);
  cpSync(sample, to, { recursive: true });
  for (const [file, change] of Object.entries(changes)) {
    const before = readFileSync(join(to, file), 'utf8'), after = change(before);
    if (before === after) throw new Error(`The change to ${file} changed nothing`);
    writeFileSync(join(to, file), after);
  }
  return to;
};

async function run(name, folder, body, link = null) {
  const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [], lines = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const c = n => page.locator(`[data-control-name="${n}"]`), panel = page.locator('.pj'), stage = page.locator('[data-app-stage]');
  const is = async (what, read, want) => {
    let got;
    for (let i = 0; i < 40; i++) { got = await read(); if (JSON.stringify(got) === JSON.stringify(want)) break; await page.waitForTimeout(50); }
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) passed++; else failed++;
    lines.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${ok ? '' : `\n       got      ${JSON.stringify(got)}\n       expected ${JSON.stringify(want)}`}`);
  };
  const text = n => async () => (await c(n).first().innerText()).trim();
  const press = (n, i = 0) => c(n).nth(i).locator('button').click();
  const tab = n => panel.getByRole('tab', { name: n }).click();
  const button = n => panel.getByRole('button', { name: n, exact: true }).first().click();
  const says = what => async () => (await panel.innerText()).replace(/\s+/g, ' ').includes(what);
  try {
    if (link) await page.goto(`${base}?app=${link}`);
    else { await page.goto(base); await page.setInputFiles('input[type=file]', folder); }
    await c('lblCount').waitFor();
    await page.getByRole('button', { name: 'Project', exact: true }).click();
    await body({ page, c, panel, stage, is, text, press, tab, button, says });
    await is('nothing went wrong in the browser', async () => errors, []);
  } catch (e) { failed++; lines.push(`FAIL ${name}: ${String(e).slice(0, 500)}`); }
  console.log(lines.join('\n'));
  await context.close();
}
/** What the Problems tab says does not fit. */
const wrongOf = panel => async () => (await panel.locator('h3.flag + ul > li').allInnerTexts()).map(t => t.replace(/ Look$/, '')).sort();

const jobs = [
  run('reading', copy(), async ({ panel, is, says, tab, button, c, page }) => {
    await is('it finds the lists and the flows', says('3 lists, 2 flows'), true);
    await is('a box for each list, and a line where two hold the same', async () => [await panel.locator('.map .node').count(), await panel.locator('.map line').count()], [3, 1]);
    await is('no list stands on another', () => panel.locator('.map .node rect').evaluateAll(all => { const b = all.map(r => r.getBoundingClientRect()); return b.some((x, i) => b.some((y, j) => i < j && x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom)); }), false);
    await panel.locator('.map .node').filter({ hasText: 'Requests' }).press('Enter');
    await is('a list shows how it is joined', says('RequestId is the same as Decisions.RequestId'), true);
    await is('and the rows the app has', () => panel.locator('table').nth(1).locator('tbody tr').count(), 3);
    await tab('Problems');
    await is('nothing is wrong with the sample', says('The app, the lists and the flows fit together'), true);
    await is('and no column is called unused by mistake', says('Used by nothing'), false);
    await tab('Flows');
    await is('what starts the flows', async () => [await says('Every hour')(), await says('When a row is created or changed in Requests')()], [true, true]);
    await tab('Connections');
    await panel.getByPlaceholder(/Find a button/).fill('btnApprove');
    await panel.locator('.pick').first().click();
    await is('Approve: what the button it presses saves', async () => [await says('also runs btnSave')(), await says('changes rows in Requests Status')(), await says('adds rows to Decisions Title, RequestId, Decision, DecidedBy')(), await says('adds rows to Messages Title, SendTo, Body, Status')()], [true, true, true, true]);
    await is('and the flow that picks it up sends an email', () => panel.locator('.chain > li').filter({ hasText: 'Messages' }).filter({ hasText: 'send-messages' }).filter({ hasText: 'Send an email' }).count(), 1);
    await is('and the one its row may start', says('starts the flow note-the-day (if its conditions hold)'), true);
    await button('Pick in the app');
    await c('lblSum').click();
    await is('a control picked in the app', async () => [await says('lblSum on RequestsScreen')(), await says('Requests Amount')()], [true, true]);
    await button('Show it in the app');
    await is('is marked there', () => page.getByRole('switch').isChecked(), true);
  }),

  run('a flow', copy(), async ({ panel, is, says, text, press, tab, button }) => {
    await press('btnPick', 0);
    await is('a request is picked', text('lblPicked'), 'A new chair, new, asked by kim@example.com');
    await press('btnApprove');
    await is('approving leaves a message waiting', text('lblWaiting'), '1 waiting, 0 sent');
    await tab('Data');
    await is('the panel has the app\'s rows at once', () => panel.locator('.map .node').filter({ hasText: 'Messages' }).locator('.count').textContent(), '1 row');
    await tab('Flows');
    await panel.getByRole('button', { name: /^send-messages/ }).click();
    await panel.getByLabel('Time it runs at').fill('2026-12-01T10:00');
    await button('Run this flow');
    await is('it ran, step by step', () => panel.locator('.steps .good').evaluateAll(all => all.map(e => e.textContent.trim())), ['ran', 'ran', 'ran', 'ran']);
    await is('the message it would send', async () => [await panel.locator('details summary b').first().innerText(), await says('To kim@example.com')(), await panel.frameLocator('iframe').locator('p').innerText()], ['A new chair was approved', true, 'Your request R-1 was approved.']);
    await is('the message is shown where nothing in it can run or load', () => panel.locator('iframe').evaluate(f => [f.getAttribute('sandbox'), /default-src 'none'/.test(f.srcdoc)]), ['', true]);
    await is('the row that changed', says('Status Pending became Sent'), true);
    await button('Start the app again on this data');
    await is('the app shows what the flow did', text('lblWaiting'), '0 waiting, 1 sent');
    await is('and still has what was approved', text('lblCount'), '1 new');
    await button('All flows');
    await panel.getByRole('button', { name: /^note-the-day/ }).click();
    await is('of the rows, the ones that would start it', () => panel.locator('optgroup').first().locator('option').allInnerTexts(), ['1: A new chair']);
    await button('Run this flow');
    await is('it finds the decision the app saved', says('DecidedOn empty became'), true);
    await panel.getByLabel('Row that starts it').selectOption('2');
    await button('Run this flow');
    await is('a row that does not fit starts nothing', says('The flow did not start: a condition of its trigger does not hold.'), true);
  }),

  run('a new column', copy(), async ({ page, panel, stage, is, says, tab, button }) => {
    const before = await stage.innerText();
    await panel.locator('.map .node').filter({ hasText: 'Decisions' }).click();
    await button('Add a column');
    const name = panel.getByLabel('Name', { exact: true });
    for (const [bad, why] of [['Decision', 'already has a column'], ['My column', 'letters, numbers and _ only'], ['Modified', 'every SharePoint list has already'], ['A'.repeat(33), 'at most 32']]) { await name.fill(bad); await is(`refuses the name ${bad.slice(0, 12)}`, says(why), true); }
    await name.fill('Reason');
    await panel.getByLabel('Type', { exact: true }).selectOption('Note');
    await panel.getByLabel('What it is for').fill('Why | how');
    await button('Add column');
    await is('it is in the list', () => panel.locator('table').first().getByRole('button', { name: 'Reason', exact: true }).count(), 1);
    await is('the app still runs', () => stage.innerText(), before);
    await tab(/Problems/);
    await is('nothing fits less than before', says('fit together'), true);
    await is('and it says that nothing uses it yet', says('Nothing uses Decisions.Reason.'), true);
    await tab(/Changes/);
    await is('the files that follow', () => panel.locator('details > summary > code').allInnerTexts(), ['connections.json', 'lists/Decisions.columns.json', 'lists/LISTS.md']);
    await is('the sample data comes from the definitions, which changed too', says('Its source is changed here as well'), true);
    const files = await unzip(page, panel);
    await is('the definition keeps its layout', async () => files['lists/Decisions.columns.json'], readFileSync(join(sample, 'lists/Decisions.columns.json'), 'utf8').replace('"notes": "" }\n  ]', '"notes": "" },\n    { "internalName": "Reason", "displayName": "Reason", "type": "Note", "required": false, "indexed": false, "powerFxType": "Text", "writtenBy": "app", "notes": "Why | how" }\n  ]'));
    const was = JSON.parse(readFileSync(join(sample, 'connections.json'), 'utf8'));
    was.dataSources.Decisions.schema.Reason = 'Text'; for (const r of was.dataSources.Decisions.rows) r.Reason = null;
    await is('the sample data is as a script would write it', async () => files['connections.json'], JSON.stringify(was, null, 1) + '\n');
    await is('the page about the lists has a line for it', async () => files['lists/LISTS.md'].includes('| DecidedBy | Single line of text |  |  | the app |  |\n| Reason | Multiple lines of text, plain text |  |  | the app | Why \\| how |\n\n## Messages'), true);
    await button('Undo the last change');
    await is('undone', says('Nothing is changed.'), true);
  }),

  run('another name', copy(), async ({ page, panel, stage, is, says, text, press, tab, button }) => {
    const before = await stage.innerText();
    const rename = async (list, from, to) => {
      await tab('Data');
      if (await panel.getByRole('button', { name: 'All lists' }).count()) await button('All lists');
      await panel.locator('.map .node').filter({ hasText: list }).click();
      await button(`Change ${from}`);
      await panel.getByLabel('Name', { exact: true }).fill(to);
      await button('Rename column');
    };
    await rename('Requests', 'Status', 'Stage');
    await rename('Requests', 'AskedBy', 'Requester');
    await rename('Messages', 'SendTo', 'Recipients');
    await rename('Decisions', 'RequestId', 'ForRequest');
    await is('the app shows the same', () => stage.innerText(), before);
    await tab(/Problems/);
    await is('everything still fits', says('fit together'), true);
    await press('btnPick', 0); await press('btnApprove');
    await is('and it works the same', async () => [await text('lblPicked')(), await text('lblWaiting')()], ['A new chair, approved, asked by kim@example.com', '1 waiting, 0 sent']);
    await tab('Flows');
    await panel.getByRole('button', { name: /^send-messages/ }).click();
    await button('Run this flow');
    await is('and so does the flow', says('To kim@example.com'), true);
    await tab(/Changes/);
    const files = await unzip(page, panel);
    await is('the old names are gone where they meant these columns', async () => ['Src/RequestsScreen.pa.yaml', 'flows/send-messages.json'].map(f => (files[f].match(/\b(AskedBy|SendTo)\b/g) ?? []).length), [0, 0]);
    await is('Status of Messages is another column and stays', async () => [/Status: "Pending"/.test(files['Src/RequestsScreen.pa.yaml']), /Status eq 'Pending' and Recipients ne ''/.test(files['flows/send-messages.json']), /"item\/Status": "Sent"/.test(files['flows/send-messages.json'])], [true, true, true]);
    await is('names given as text change as well', async () => files['Src/RequestsScreen.pa.yaml'].includes('Search(colRequests, "", "Title", "Requester"),') && files['Src/RequestsScreen.pa.yaml'].includes('"Stage", SortOrder.Descending, "RequestId"'), true);
    await is('a collection keeps its own names', async () => files['Src/App.pa.yaml'].includes('{RequestId: D.ForRequest, By: D.DecidedBy'), true);
    await is('the filter, the condition and the CSV', async () => [files['flows/note-the-day.json'].includes("ForRequest eq '@{triggerOutputs()?['body/RequestId']}'"), files['flows/note-the-day.json'].includes("['body/Stage'], 'approved'"), files['lists/Requests.csv'].split('\r\n')[0]], [true, true, 'Title,RequestId,Stage,Amount']);
    await is('nothing else in the file moved', async () => files['Src/RequestsScreen.pa.yaml'].split('\n').length, readFileSync(join(sample, 'Src/RequestsScreen.pa.yaml'), 'utf8').split('\n').length);
    await is('it says what SharePoint will not do', says('SharePoint never changes the internal name of a column.'), true);
  }),

  run('another kind', copy(), async ({ page, panel, is, says, tab, button }) => {
    await panel.locator('.map .node').filter({ hasText: 'Requests' }).click();
    await button('Change Amount');
    await panel.getByLabel('Type', { exact: true }).selectOption('Text');
    await panel.getByLabel('Indexed').check();
    await panel.getByLabel('Required').check();
    await button('Change column');
    await tab(/Changes/);
    await is('it says which rows, formulas and flows to look at', async () => [await says('3 sample rows of Requests hold a value of the old kind in Amount: connections.json.')(), await says('RequestsScreen/lblSum.Text uses Amount: check it for Text.')(), await says('The setup script does not make a column that exists required')()], [true, true, true]);
    const files = await unzip(page, panel);
    await is('definition, sample data and page agree', async () => [/"internalName": "Amount", "displayName": "Amount", "type": "Text", "required": true, "indexed": true, "powerFxType": "Text"/.test(files['lists/Requests.columns.json']), JSON.parse(files['connections.json']).dataSources.Requests.schema.Amount, files['lists/LISTS.md'].includes('| Amount | Single line of text | Yes | Yes | the app |')], [true, 'Text', true]);
    await tab(/Problems/);
    await is('nothing contradicts itself', wrongOf(panel), []);
  }),

  run('not saved', copy(), async ({ page, panel, c, is, button }) => {
    await panel.locator('.map .node').filter({ hasText: 'Decisions' }).click();
    await button('Add a column');
    await panel.getByLabel('Name', { exact: true }).fill('Reason');
    await button('Add column');
    const asked = [];
    page.on('dialog', d => { asked.push(d.type()); void d.dismiss(); });
    await page.getByRole('button', { name: 'Open app folder…' }).click();
    await is('opening another app asks first', async () => asked, ['confirm']);
    await is('and leaves everything as it was', async () => [await c('lblCount').count(), await page.getByRole('button', { name: 'Project (1 unsaved)' }).count()], [1, 1]);
  }),

  run('taking away', copy(), async ({ page, panel, is, says, tab, button }) => {
    await panel.locator('.map .node').filter({ hasText: 'Requests' }).click();
    await button('Remove RequestId');
    await button('Remove column');
    await is('the key of a list stays', says('RequestId is what tells the rows of Requests apart'), true);
    await button('Keep it');
    await button('Remove Status');
    await is('it says first where it is used', async () => [await says('which will stop working')(), await says('RequestsScreen/lblCount.Text')()], [true, true]);
    await button('Remove column');
    await tab(/Problems/);
    await is('and afterwards what broke', async () => (await wrongOf(panel)()).map(t => t.split(':')[0]), ['The app saves Status, but Requests has no such column', 'The flow note-the-day reads Status, which is not a column of Requests']);
    await tab(/Changes/);
    const files = await unzip(page, panel);
    await is('it left every file', async () => [files['lists/Requests.columns.json'].includes('Status'), files['lists/Requests.csv'], JSON.parse(files['connections.json']).dataSources.Requests.rows.some(r => 'Status' in r), files['lists/LISTS.md'].split('## Decisions')[0].includes('| Status')], [false, 'Title,RequestId,Amount\r\nA new chair,R-1,120\r\n"Two screens, large",R-2,640\r\n', false, false]);
  }),

  run('faults', copy({
    'Src/RequestsScreen.pa.yaml': t => t.replace('Sum(Requests, Amount)', 'Sum(Requests, Total)').replace('SendTo: varPicked.AskedBy,', 'Sendto: varPicked.AskedBy,').replace('Patch(Decisions, Defaults(Decisions), {', 'Patch(Decisionz, Defaults(Decisionz), {'),
    'flows/send-messages.json': t => t.replace('"item/SentAt"', '"item/SentOn"'),
    'flows/note-the-day.json': t => t.replace('"table": "Decisions"', '"table": "Verdicts"').replace("['body/DecidedOn']", "['body/DecidedAt']"),
    'connections.json': t => t.replace('"Amount": "Number"', '"Amount": "Text"').replace(' "Messages": {', ' "Mails": {'),
  }), async ({ panel, is, tab }) => {
    await tab(/Problems/);
    await is('every planted fault is found, and nothing else', wrongOf(panel), [
      'Requests.Amount is Number in the list and Text in the sample data.',
      'RequestsScreen/btnSave.OnSelect adds a row to Messages without SendTo, which is required. SharePoint refuses such a row.',
      'The app reads Total, but Requests has no such column: RequestsScreen/lblSum.Text.',
      'The app saves Sendto, but Messages has no such column: RequestsScreen/btnSave.OnSelect.',
      'The app saves to Decisionz, which is neither a list nor a collection of this project: RequestsScreen/btnSave.OnSelect.',
      'The flow note-the-day reads DecidedAt, which is not a column of Requests: step When a request changes.',
      'The flow note-the-day uses Verdicts, which is not one of the project\'s lists: step Get the decision.',
      'The flow send-messages writes SentOn, which is not a column of Messages: step Mark as sent.',
      'The sample data has a list Mails, which no file of the project defines.',
      'The sample data has no list Messages.',
    ]);
  }),

  run('a link', null, async ({ panel, is, says, page }) => {
    await is('a manifest that lists the project files opens the project', says('3 lists, 2 flows'), true);
    await panel.locator('.map .node').first().click();
    await is('and it can be changed there', () => panel.getByRole('button', { name: 'Add a column' }).count(), 1);
    await is('saving into a folder checks it first', () => page.evaluate(async src => {
      const { saveToFolder } = await import(src);
      const disk = { 'a.json': 'one', 'b.json': 'changed by someone' }, wrote = {};
      const folder = { name: 'project', getDirectoryHandle: async () => { throw new Error('none'); }, getFileHandle: async n => { if (!(n in disk)) throw new Error('none'); return { getFile: async () => new Blob([disk[n]]), createWritable: async () => ({ write: async t => { wrote[n] = t; }, close: async () => {} }) }; } };
      const said = [];
      const before = new Map([['a.json', 'one'], ['b.json', 'two'], ['x/c.json', 'three']]);
      for (const names of [['a.json', 'b.json'], ['a.json', 'x/c.json'], ['a.json']]) try { await saveToFolder(new Map(names.map(n => [n, 'new'])), before, folder); said.push(`saved ${Object.keys(wrote)}`); } catch (e) { said.push(`${e.message.split('. ')[0]}; wrote ${Object.keys(wrote).length}`); }
      return said;
    }, new URL('src/project/save.ts', base).href), ['b.json was changed outside the player since you opened the folder; wrote 0', 'project has no x/c.json; wrote 0', 'saved a.json']);
  }, 'examples/project-check/app.json'),
];

/** Downloads the changed files and reads the zip with the player's own reader. */
async function unzip(page, panel) {
  const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Download the changed files' }).click()]);
  const bytes = [...readFileSync(await download.path())];
  return page.evaluate(async ([src, data]) => {
    const { readZip } = await import(src);
    const zip = readZip(new Uint8Array(data).buffer);
    return Object.fromEntries(await Promise.all(zip.names.map(async n => [n, await zip.text(n)])));
  }, [new URL('src/utils/zip.ts', base).href, bytes]);
}
await Promise.all(jobs);
await browser.close();
rmSync(work, { recursive: true });
console.log(`\n${passed} of ${passed + failed} checks passed.`);
process.exit(failed ? 1 : 0);
