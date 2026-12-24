#!/usr/bin/env node
/**
 * Builds a small packaged app (.msapp) in memory, opens it in the player and checks what it does.
 *
 *   npm run dev -- --port 5199 --strictPort --host 127.0.0.1
 *   npm run check:package [-- --url http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/]
 */
import { createRequire } from 'node:module';
import { crc32 } from 'node:zlib';
const { chromium } = createRequire(import.meta.url)('playwright');
const at = process.argv.indexOf('--url');
const base = at > 0 ? process.argv[at + 1] : 'http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/';

/** A zip whose files are stored as they are. */
function zip(files) {
  const parts = [], list = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const n = Buffer.from(name), data = Buffer.isBuffer(content) ? content : Buffer.from(content), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt32LE(crc32(data), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 6); entry.writeUInt32LE(crc32(data), 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(offset, 42);
    parts.push(head, n, data); list.push(entry, n); offset += 30 + n.length + data.length;
  }
  const end = Buffer.alloc(22), count = Object.keys(files).length, size = list.reduce((s, b) => s + b.length, 0);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...list, end]);
}

const rules = props => Object.entries(props).map(([Property, InvariantScript]) => ({ Property, InvariantScript: String(InvariantScript) }));
let row = 0;
/** A control at a place of its own, unless it says where. */
const control = (Template, Name, props = {}, Children = [], more = {}) => ({ Name, Template: { Name: Template }, Rules: rules(props), Children, ...more });
const placed = (template, name, props = {}, children, more) => { const y = 5 + 38 * (row % 19), x = 10 + 340 * Math.floor(row / 19); row++; return control(template, name, { X: x, Y: y, Width: 320, Height: 34, ...props }, children, more); };
const label = (name, Text) => placed('label', name, { Text });
const COMPONENT = 'aaaabbbbccccddddeeeeffff00001111';
const definition = {
  Name: 'Header', Rules: rules({ Title: '"none"', Double: 'n * 2', Shout: 'Upper(Header.Title)', Tall: 'lblTitle.Height + 1', OnGo: '', Width: 320, Height: 34 }),
  Template: { Name: COMPONENT, IsComponentDefinition: true, CustomProperties: [{ Name: 'Title', Category: 0 }, { Name: 'Shout', Category: 0 }, { Name: 'Tall', Category: 0 }, { Name: 'OnGo', Category: 2 },
    { Name: 'Double', Category: 0, PropertyScopeKey: { PropertyScopeRulesKey: [{ ScopeVariableInfo: { ScopeVariableName: 'n', ParameterIndex: 1 } }] } }] },
  Children: [control('label', 'lblTitle', { X: 0, Y: 0, Width: 200, Height: 34, Text: 'Header.Title & " " & Header.Double(21) & " " & varIn' }), control('button', 'btnGo', { X: 210, Y: 0, Width: 100, Height: 34, Text: '"Go"', OnSelect: 'Set(varIn, "in"); Header.OnGo()' })],
};
const card = (name, field, y) => control('typedDataCard', `${name}_card`, { X: 0, Y: y, Width: 320, Height: 60, DataField: `"${field}"`, DisplayName: `"${field}"`, Default: `ThisItem.${field}`, Update: `${name}.Text`, Required: 'true' }, [
  control('text', name, { X: 0, Y: 0, Width: 300, Height: 34, Default: 'Parent.Default', DisplayMode: 'Parent.DisplayMode' }), control('label', `${name}_error`, { X: 0, Y: 36, Width: 300, Height: 20, Text: 'Parent.Error' })]);

const home = control('screen', 'Home', {}, [
  placed(COMPONENT, 'Top', { Title: '"Hello"', Double: 'n * 2', Shout: 'Upper(Header.Title)', Tall: 'lblTitle.Height + 1', OnGo: 'Set(varOut, "went")' }),
  label('lblTop', 'Top.Shout & " " & Top.Tall & " " & varOut & "|" & varIn'),
  label('lblOld', 'First(colOld).Value.Name'),
  label('lblFormula', 'Greeting & " " & Twice(4)'),
  placed('timer', 'tmr', { Visible: 'false', AutoStart: 'true', Duration: 60, OnTimerEnd: 'Set(varTimer, "rang")' }),
  label('lblTimer', 'varTimer'),
  placed('groupContainer', 'conHidden', { Visible: 'false' }, [control('button', 'btnHidden', { OnSelect: 'Set(varHidden, "selected")' }), control('text', 'txtHidden', { Default: '"kept"' })]),
  placed('button', 'btnAsk', { Text: '"Ask"', OnSelect: 'Select(btnHidden)' }),
  label('lblHidden', 'varHidden & " " & txtHidden.Text & " " & lblAway.Text'),
  placed('htmlViewer', 'html', { HtmlText: '"<b>bold</b><img src=x onerror=""window.hurt=1""><script>window.hurt=1</script>"' }),
  placed('checkbox', 'chk', { Text: '"Tick"' }), placed('slider', 'sld', { Default: 30, Max: 100 }), placed('rating', 'rat', { Default: 2 }), placed('radio', 'rad', { Items: '["One","Two"]', Default: '"One"' }),
  label('lblInputs', 'chk.Value & " " & sld.Value & " " & rat.Value & " " & rad.Selected.Value'),
  placed('cat_PowerCAT.Pivot', 'pivot', { Items: 'Table({ItemKey:"a",ItemDisplayName:"First"},{ItemKey:"b",ItemDisplayName:"Second"})', OnSelect: 'Set(varTab, Self.Selected.ItemKey)' }),
  label('lblTab', 'pivot.Selected.ItemKey & varTab'),
  placed('cat_PowerCAT.SearchBox', 'search', {}), label('lblSearch', 'search.SearchText'),
  placed('groupContainer', 'conLayout', { LayoutDirection: 'LayoutDirection.Horizontal', LayoutMode: 'LayoutMode.Auto', LayoutAlignItems: 'LayoutAlignItems.Stretch' }, [
    control('label', 'lblFixed', { Width: 80, Height: 20, Text: '"80"' }, [], { DynamicProperties: [{ PropertyName: 'FillPortions', Rule: rules({ FillPortions: 0 })[0] }, { PropertyName: 'AlignInContainer', Rule: rules({ AlignInContainer: 'AlignInContainer.SetByContainer' })[0] }] }),
    control('label', 'lblFills', { Width: 10, Height: 20, Text: 'Self.Width' }, [], { DynamicProperties: [{ PropertyName: 'FillPortions', Rule: rules({ FillPortions: 1 })[0] }, { PropertyName: 'AlignInContainer', Rule: rules({ AlignInContainer: 'AlignInContainer.SetByContainer' })[0] }] })], { VariantName: 'horizontalAutoLayoutContainer' }),
  placed('gallery', 'gal', { Height: 110, TemplateSize: 36, Items: 'People', OnSelect: 'Set(varRow, ThisItem.Name)' }, [
    control('text', 'txtRow', { X: 0, Y: 0, Width: 100, Height: 30, Default: 'ThisItem.Name' }), control('label', 'lblRow', { X: 110, Y: 0, Width: 100, Height: 30, Text: 'txtRow.Text & If(ThisItem.IsSelected, "*")', OnSelect: 'Select(Parent)' })]),
]);
row = 26;
home.Children.push(
  label('lblAll', 'Concat(gal.AllItems, txtRow.Text, "+") & " " & varRow'),
  placed('form', 'frm', { DataSource: 'People', Item: 'First(People)', DefaultMode: 'FormMode.Edit', Height: 130, OnSuccess: 'Set(varSaved, "saved " & Self.LastSubmit.Name)', OnFailure: 'Set(varSaved, "refused")' }, [card('inName', 'Name', 0), card('inTeam', 'Team', 60)]));
row = 31;
home.Children.push(
  placed('button', 'btnNew', { Text: '"New"', OnSelect: 'NewForm(frm)' }), placed('button', 'btnSubmit', { Text: '"Submit"', OnSelect: 'SubmitForm(frm)' }),
  label('lblForm', 'varSaved & " " & frm.Unsaved & " " & CountRows(People)'),
  label('lblGroups', 'Concat(GroupBy(People, Team, Rows), Team & CountRows(Rows), ",")'),
  placed('inkControl', 'pen', { Color: 'RGBA(0,0,0,1)', Size: 3, Height: 70 }), placed('button', 'btnClear', { Text: '"Clear"', OnSelect: 'Reset(pen)' }), label('lblPen', 'If(IsBlank(pen.Image), "nothing drawn", Left(pen.Image, 14))'),
  placed('button', 'btnAway', { Text: '"Away"', OnSelect: 'Navigate(Away, ScreenTransition.None, {ctx: 5})' }));
const away = control('screen', 'Away', {}, [control('label', 'lblAway', { X: 10, Y: 10, Width: 300, Height: 30, Text: '"away" & ctx' })]);
const app = control('appinfo', 'App', { OnStart: 'Set(varIn, "app"); ClearCollect(colOld, [{Name: "wrapped"}])', Formulas: 'Greeting = "Hi"; Twice(x: Number): Number = x * 2;' });
const file = value => '\ufeff' + JSON.stringify(value);
const packed = zip({
  'Header.json': file({ DocVersion: '1' }), 'Properties.json': file({ Name: 'Package check', DocumentLayoutWidth: 1366, DocumentLayoutHeight: 768 }),
  'Controls\\1.json': file({ TopParent: app }), 'Controls\\4.json': file({ TopParent: home }), 'Controls\\9.json': file({ TopParent: away }), 'Components\\2.json': file({ TopParent: definition }),
  'References\\DataSources.json': file({ DataSources: [{ Name: 'People', Type: 'StaticDataSourceInfo', Data: JSON.stringify([{ Name: 'Ann', Team: 'A' }, { Name: 'Ben', Team: 'A' }, { Name: 'Cy', Team: 'B' }]) }] }),
});

const browser = await chromium.launch();
let failed = 0, passed = 0;
async function run(name, buffer, body, fileName = 'check.msapp') {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const errors = [], lines = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const c = n => page.locator(`[data-control-name="${n}"]`);
  const is = async (what, read, want) => {
    let got;
    for (let i = 0; i < 40; i++) { got = await read(); if (JSON.stringify(got) === JSON.stringify(want)) break; await page.waitForTimeout(50); }
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) passed++; else failed++;
    lines.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${ok ? '' : ` (got ${JSON.stringify(got)}, expected ${JSON.stringify(want)})`}`);
  };
  const text = n => async () => (await c(n).first().innerText()).trim();
  const press = n => c(n).first().locator('button').first().click();
  try {
    await page.goto(base);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Open package…').click()]);
    await chooser.setFiles({ name: fileName, mimeType: 'application/octet-stream', buffer });
    await body({ page, c, is, text, press });
    await is('nothing went wrong in the browser', async () => errors, []);
  } catch (e) { failed++; lines.push(`FAIL ${name}: ${String(e).slice(0, 400)}`); }
  console.log(lines.join('\n'));
  await page.close();
}

await Promise.all([
  run('reading', packed, async ({ page, is, text, press, c }) => {
    await is('a component has its own properties, functions and variables', text('lblTitle'), 'Hello 42');
    await is('the screen reads what the component works out', text('lblTop'), 'HELLO 35 |app');
    await press('btnGo');
    await is('a component runs what its place on the screen says, and keeps its variables apart', async () => [await text('lblTop')(), await text('lblTitle')()], ['HELLO 35 went|app', 'Hello 42 in']);
    await is('older apps wrap records in [ ] in a Value column', text('lblOld'), 'wrapped');
    await is('App.Formulas gives names and functions', text('lblFormula'), 'Hi 8');
    await is('a hidden timer runs', text('lblTimer'), 'rang');
    await press('btnAsk');
    await is('a control that is not drawn can be selected and read', text('lblHidden'), 'selected kept away');
    await is('HTML text is drawn without its scripts', async () => [await c('html').locator('b').innerText(), await page.evaluate(() => window.hurt ?? null)], ['bold', null]);
    await is('auto layout gives a control the room that is left, and it can read that', async () => [(await c('lblFixed').boundingBox()).width, await text('lblFills')()], [80, '240']);
    await is('GroupBy makes tables in rows', text('lblGroups'), 'A2,B1');
    await is('there is nothing the player lacks', () => page.getByRole('button', { name: /^\d+ problems?$/ }).innerText(), '0 problems');
    await press('btnAway');
    await is('Navigate passes a context', text('lblAway'), 'away5');
  }),
  run('typing', packed, async ({ page, is, text, press, c }) => {
    await is('inputs start with their defaults', text('lblInputs'), 'false 30 2 One');
    await c('chk').locator('input').check(); await c('rat').getByRole('radio').nth(3).click(); await c('rad').getByRole('radio').nth(1).check(); await c('sld').locator('input').fill('70');
    await is('formulas read what is chosen', text('lblInputs'), 'true 70 4 Two');
    await is('tabs start with the first', text('lblTab'), 'a');
    await c('pivot').getByRole('button', { name: 'Second' }).click();
    await is('Self.Selected is the tab that was pressed', text('lblTab'), 'bb');
    await c('search').locator('input').fill('abc');
    await is('a search box gives its text', text('lblSearch'), 'abc');
    await c('txtRow').nth(1).locator('input').fill('Bea');
    await is('each gallery row has its own inputs', async () => [await c('lblRow').allInnerTexts(), await text('lblAll')()], [['Ann*', 'Bea', 'Cy'], 'Ann+Bea+Cy']);
    await c('lblRow').nth(1).locator('div').first().click();
    await is('Select(Parent) picks the row', async () => [await c('lblRow').allInnerTexts(), await text('lblAll')()], [['Ann', 'Bea*', 'Cy'], 'Ann+Bea+Cy Ben']);
    const pad = await c('pen').locator('canvas').boundingBox();
    await page.mouse.move(pad.x + 10, pad.y + 10); await page.mouse.down(); await page.mouse.move(pad.x + 90, pad.y + 30, { steps: 4 }); await page.mouse.up();
    await is('a pen input gives a picture of what is drawn', text('lblPen'), 'data:image/png');
    await press('btnClear');
    await is('and Reset empties it', text('lblPen'), 'nothing drawn');
    await is('a form shows its item', () => c('inName').locator('input').inputValue(), 'Ann');
    await c('inName').locator('input').fill('Anna'); await press('btnSubmit');
    await is('SubmitForm saves it', text('lblForm'), 'saved Anna false 3');
    await press('btnNew');
    await is('NewForm empties the form', () => c('inName').locator('input').inputValue(), '');
    await c('inName').locator('input').fill('Di'); await press('btnSubmit');
    await is('a required field that is empty is refused', async () => /^refused .* 3$/.test(await text('lblForm')()) && (await text('inTeam_error')()) !== '', true);
    await c('inTeam').locator('input').fill('B'); await press('btnSubmit');
    await is('and with it a row is added', text('lblForm'), 'saved Di false 4');
  }),
  run('solution', zip({ 'solution.xml': '<x/>', 'CanvasApps/one.msapp': packed, 'CanvasApps/two.msapp': packed }), async ({ page, is, text }) => {
    await is('a solution with two apps lets you choose', () => page.getByLabel('App in this package').locator('option').count(), 2);
    await page.getByLabel('App in this package').selectOption('1');
    await is('the other one opens', text('lblFormula'), 'Hi 8');
  }, 'solution.zip'),
  run('not an app', Buffer.from('this is no package at all'), async ({ page, is }) => {
    await is('another file is refused with a reason', () => page.getByText(/^Could not open bad\.msapp: ./).count().then(n => n > 0), true);
  }, 'bad.msapp'),
]);
await browser.close();
console.log(`\n${passed} of ${passed + failed} checks passed.`);
process.exit(failed ? 1 : 0);
