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

/** An app with a connector, a flow and an AI model, whose answers the package only describes, and controls that take something in. */
const wadl = (types, methods) => ({ WadlMetadata: { WadlXml: `<?xml version="1.0"?><application xmlns="http://wadl.dev.java.net/2009/02" xmlns:siena="http://schemas.microsoft.com/MicrosoftProjectSiena/WADL/2014/11"><grammars><siena:jsonTypes targetNamespace="service">${types}</siena:jsonTypes></grammars><resources base="https://x"><resource path="/">${methods}</resource></resources></application>` } });
const method = (id, type) => `<method siena:requiresAuthentication="false" name="GET" id="${id}"><request/>${type ? `<response><representation mediaType="application/json" element="service:${type}"/></response>` : ''}</method>`;
row = 0;
const asks = control('screen', 'Asks', {}, [
  label('lblFeed', `CountRows(News.List_Items("x")) & " " & First(News.List_Items("x")).title & " " & First(News.List_Items("x")).nested.count & " " & IsBlank(DateTimeValue(First(News.List_Items("x")).publishDate))`),
  label('lblFlow', `'My flow'.Run("a").answer`), label('lblModel', `'Sort text'.Predict({text: "a"}).label`), label('lblMe', 'Office365Users.MyProfile().DisplayName'),
  placed('timer', 'tmrLater', { Visible: 'false', AutoStart: 'varReady', Duration: 60, OnTimerEnd: 'Set(varLater, "later")' }),
  placed('groupContainer', 'conAway', { Visible: 'false' }, [control('timer', 'tmrInside', { Start: 'varReady', Duration: 60, OnTimerEnd: 'Set(varInside, "inside")' })]),
  placed('button', 'btnReady', { Text: '"Ready"', OnSelect: 'Set(varReady, true)' }), label('lblLater', 'varLater & " " & varInside'),
  placed('microphone', 'mic', { OnStop: 'Set(varSound, Left(mic.Audio, 10))' }), label('lblSound', 'varSound'),
  placed('pdfViewer', 'pdf', { Document: '"https://example.com/a.pdf"' }), placed('pdfViewer', 'pdfNone', { Document: '' }),
  placed('cat_PowerCAT.Picker', 'tags', { Items: 'colTags', TagsKey: '"Key"', TagsDisplayName: '"Shown"', Suggestions_Items: 'colAll', SuggestionsKey: '"Key"', SuggestionsDisplayName: '"Shown"', OnChange: 'If(Self.TagEvent = "Add", Collect(colTags, LookUp(colAll, Key = Self.TagKey))); If(Self.TagEvent = "Remove", RemoveIf(colTags, Key = Self.TagKey))' }),
  label('lblTags', 'Concat(colTags, Shown, "+")'),
  placed('cat_PowerCAT.PeoplePicker', 'who', { Suggestions_Items: 'colFound', SuggestionKey: '"Mail"', SuggestionName: '"DisplayName"', OnSearch: 'ClearCollect(colFound, Office365Users.SearchUser({searchTerm: Self.SearchText}))' }),
  label('lblWho', 'Concat(who.SelectedPeople, PersonaName, "+")'),
  placed('gallery', 'galChain', { Height: 60, TemplateSize: 56, Items: '[1,2,3,4,5,6]' }, [
    control('label', 'lblC', { X: 0, Y: 'lblB.Y + lblB.Height', Width: 90, Height: 10, Text: '"c"' }), control('label', 'lblB', { X: 0, Y: 'lblA.Y + lblA.Height', Width: 90, Height: 10, Text: '"b"' }), control('label', 'lblA', { X: 0, Y: 7, Width: 90, Height: 10, Text: '"a"' })]),
  placed('button', 'btnNothing', { Text: '"Nothing"', OnSelect: '// not yet' }),
]);
const asking = zip({
  'Properties.json': file({ Name: 'Asks', DocumentLayoutWidth: 1366, DocumentLayoutHeight: 768 }), 'Controls\\1.json': file({ TopParent: control('appinfo', 'App', { OnStart: 'ClearCollect(colAll, {Key: "r", Shown: "Red"}, {Key: "b", Shown: "Blue"}); ClearCollect(colTags, {Key: "g", Shown: "Green"})' }) }), 'Controls\\4.json': file({ TopParent: asks }),
  'References\\DataSources.json': file({ DataSources: [
    { Name: 'News', Type: 'ServiceInfo', ...wadl('<object name="List"><property name="title" type="string"/><property name="publishDate" type="string"/><property name="nested" typeRef="Nested"/></object><object name="Nested"><property name="count" type="integer"/></object><array name="ListAll" typeRef="List"/>', method('ListItems', 'ListAll')) },
    { Name: 'My flow', Type: 'ServiceInfo', ...wadl('<object name="Out"><property name="answer" type="string"/></object>', method('Run', 'Out')) },
    { Name: 'Sort text', Type: 'ServiceInfo', DataBoundServiceRawMetadata: { Output: { Attributes: { label: { Type: 'string' } } } } },
    { Name: 'Office365Users', Type: 'ServiceInfo', ...wadl('', '') }] }),
});

/** An app with controls that have their own code, and Microsoft's own that have a service behind them. */
const property = (Name, Type, Usage, more = {}) => ({ Name, Type, Usage, DefaultValue: '', EnumValues: [], ...more });
const described = (name, IsVirtual, Properties, Events, sets = {}) => ({ DynamicControlDefinitionJson: JSON.stringify({ ControlNamespace: 'Own', ControlConstructor: name, Properties: JSON.stringify(Properties), Events: JSON.stringify(Events.map(Name => ({ Name }))), CommonEvents: '[{"Name":"OnChange"}]',
  Resources: JSON.stringify([{ Type: 3, Path: JSON.stringify({ Id: 'ManifestTemplate', Data: { IsVirtual, Properties: { DataSetDefinitions: sets } } }) }]) }) });
const coded = (template, name, props, about) => { const made = placed(template, name, props); Object.assign(made.Template, about); return made; };
const LIST = `var pcf_tools_1 = { List: function () {
  var told, picked = '', self = this;
  this.init = function (context, changed, state, box) {
    told = changed; self.box = box; box.innerHTML = '<p class="say"></p><button class="one">Pick</button><button class="two">Event</button><button class="three">Menu</button><button class="four">Leave</button>';
    box.querySelector('.one').onclick = function () { picked = 'second'; self.rows.setSelectedRecordIds([self.rows.sortedRecordIds[1]]); told(); };
    box.querySelector('.two').onclick = function () { picked = 'by event'; self.context.events.OnGo(); };
    box.querySelector('.three').onclick = function () { var m = document.createElement('div'); m.className = 'menu'; m.textContent = 'Menu item'; m.style.cssText = 'position:absolute;left:0;top:500px;width:200px;height:80px;background:#ffd'; m.onclick = function () { m.remove(); picked = 'from menu'; told(); }; document.body.appendChild(m); };
    box.querySelector('.four').onclick = function () { location.href = 'http://127.0.0.1:5199/secret?' + picked; };
    self.tried = [];
    var tried = function (what) { return function () { self.tried.push(what); self.updateView(self.context); }; };
    fetch('http://127.0.0.1:5199/').then(tried('fetched'), tried('no network'));
    try { window.parent.parent.document.title = 'taken'; self.tried.push('reached the page'); } catch (e) { self.tried.push('no page'); }
    localStorage.setItem('a', '1');
  };
  this.updateView = function (context) {
    self.context = context; self.rows = context.parameters.things; var p = context.parameters;
    self.box.querySelector('.say').textContent = [p.Title.raw, p.Many.raw + 1, p.Kind.raw, p.On.raw === true, self.rows.sortedRecordIds.map(function (id) { return self.rows.records[id].getValue('NameColumn'); }).join('+'), context.resources.getString('hello'), context.mode.allocatedWidth, getComputedStyle(self.box.querySelector('.say')).color, self.tried.slice().sort().join('+')].join('|');
  };
  this.getOutputs = function () { return { Picked: picked }; }; this.destroy = function () {};
} };
if (window.ComponentFramework && window.ComponentFramework.registerControl) { ComponentFramework.registerControl('Own.List', pcf_tools_1.List); }`;
const SHOWN = `var pcf_tools_2 = (function (React, Fluent) { return { Shown: function () {
  var told, n = 0; this.init = function (c, changed) { told = changed; };
  this.updateView = function (c) { return React.createElement(Fluent.PrimaryButton, { text: c.parameters.Title.raw + ' ' + React.version, onClick: function () { n++; told(); } }); };
  this.getOutputs = function () { return { Times: n }; }; this.destroy = function () {};
} }; })(Reactv16, FluentUIReactv8290);
ComponentFramework.registerControl('Own.Shown', pcf_tools_2.Shown);`;
row = 0;
const own = control('screen', 'Own', {}, [
  coded('own_Own.List', 'list', { Height: 90, Title: '"T" & varBig', Many: '4', Kind: "'Own.List.Kind'.Large", On: 'true', Items: 'People', NameColumn: '"Name"', OnGo: 'Set(varWent, "went " & list.Picked)', OnChange: 'Set(varChanged, list.Picked & " " & list.Selected.Team)' },
    described('List', false, [property('Title', 6, 0), property('Many', 16, 0), property('Kind', 1, 0, { EnumValues: [{ Name: 'Small', Value: '1' }, { Name: 'Large', Value: '2' }] }), property('On', 20, 0), property('Picked', 6, 1), property('Items', 26, 0), property('Selected', 5, 1, { PassThroughProperty: 'Items' }), property('NameColumn', 3, 2, { ParentDataSetName: 'Items' })], ['OnGo'], { things: { Primary: true } })),
  control('label', 'lblGap', { X: 900, Y: 700, Width: 10, Height: 10 }), control('label', 'lblGap2', { X: 920, Y: 700, Width: 10, Height: 10 })]);
row = 3;
own.Children.push(
  label('lblOwn', 'varChanged & "|" & varWent'), placed('button', 'btnBig', { Text: '"Bigger"', OnSelect: 'Set(varBig, "itle")' }),
  coded('own_Own.Shown', 'shown', { Title: '"Press"' }, described('Shown', true, [property('Title', 6, 0), property('Times', 16, 1)], [])), label('lblShown', 'shown.Times & ""'),
  placed('PowerAppsOneGrid', 'grid', { Items: 'People', Height: 190 }, [control('PowerAppsOneGridTemplate_dataField', 'gA', { FieldName: '"Name"', HeaderText: '"Who"', Order: 1 }), control('PowerAppsOneGridTemplate_dataField', 'gB', { FieldName: '"Team"', Order: 2 })]));
row = 13;
own.Children.push(label('lblGrid', 'grid.Selected.Name'), placed('ViewInMR', 'mr', { Text: '"Look"', Source: '""', OnChange: 'Set(varPhotos, CountRows(mr.Photos) & Left(First(mr.Photos).ImageURI, 10))' }), label('lblPhotos', 'varPhotos'),
  label('lblUse', 'Blog.GetPost(Max(1, 2)).title & "|" & Blog.GetPost(1).words'));
row = 19;
own.Children.push(placed('Chatbot', 'chat', { Height: 300, HeaderLabel: '"Ask me"' }), control('ObjectDetector', 'eye', { X: 700, Y: 10, Width: 400, Height: 300, OnChange: 'Set(varSeen, Concat(eye.Results, TagName, "+") & CountRows(eye.GroupedResults))' }), control('label', 'lblSeen', { X: 700, Y: 320, Width: 300, Height: 30, Text: 'varSeen' }));
const owning = zip({
  'Properties.json': file({ Name: 'Own code', DocumentLayoutWidth: 1366, DocumentLayoutHeight: 768 }), 'Controls\\4.json': file({ TopParent: own }),
  'Resources\\Controls\\Own.List.bundle.js': LIST, 'Resources\\Controls\\css\\Own.List.list.css': '.say{color:rgb(1,2,3);margin:0;font-size:9px}', 'Resources\\Controls\\strings\\Own.List.words.1033.json': '{"hello":"Hallo"}', 'Resources\\Controls\\Own.Shown.bundle.js': SHOWN,
  'References\\DataSources.json': file({ DataSources: [{ Name: 'People', Type: 'StaticDataSourceInfo', Data: JSON.stringify([{ Name: 'Cy', Team: 'B' }, { Name: 'Ann', Team: 'A' }, { Name: 'Ben', Team: 'A' }]) }] }),
});

/** The same kind of app, unpacked for source control in the older format. */
const unpacked = {
  'CanvasManifest.json': JSON.stringify({ Properties: { Name: 'Unpacked', DocumentLayoutWidth: 1366, DocumentLayoutHeight: 768, DocumentLayoutOrientation: 'landscape' }, ScreenOrder: ['Second/One', 'Main'] }),
  'ControlTemplates.json': JSON.stringify({ label: { Name: 'label', Id: 'http://microsoft.com/appmagic/label' } }),
  'pkgs/label_1.xml': '<widget name="label" xmlns:appMagic="x"><properties><property name="Wrap" datatype="Boolean" defaultValue="true"/></properties><appMagic:includeProperties><appMagic:includeProperty name="Width" defaultValue="150" webDefaultValue="260"/><appMagic:includeProperty name="Height" defaultValue="40"/></appMagic:includeProperties></widget>',
  'Src/Themes.json': JSON.stringify({ CurrentTheme: 't', CustomThemes: [{ name: 't', palette: [{ name: 'Big', value: '30' }], styles: [{ name: 'bigStyle', propertyValuesMap: [{ property: 'Size', value: '%Palette.Big%' }] }] }] }),
  'Src/EditorState/Main.editorstate.json': JSON.stringify({ ControlStates: { lblUsual: { StyleName: 'bigStyle' } } }),
  'Src/App.fx.yaml': 'App As appinfo:\n    OnStart: |\n        =// a comment: with a colon\n        Set(varOne, "one: # two")\n',
  'Src/Main.fx.yaml': 'Main As screen:\n    Fill: =Color.White\n\n    lblUsual As label:\n        Text: =varOne & " " & Self.Width & " " & Self.Size\n\n    Box_1 As Box:\n        Word: ="there"\n        Y: =60\n        Width: =300\n        Height: =40\n\n    "\'Odd: name\' As icon.Add":\n        X: =5\n        Y: =120\n        Width: =30\n        Height: =30\n',
  'Src/Second%2fOne.fx.yaml': '"\'Second/One\' As screen":\n\n    lblSecond As label:\n        Text: ="second"\n',
  'Src/Components/Box.fx.yaml': 'Box As CanvasComponent:\n    Height: =40\n    Width: =300\n    Word: ="none"\n\n    lblBox As label:\n        Text: ="hello " & Box.Word\n',
  'Src/Components/Box.json': JSON.stringify({ ComponentManifest: { Name: 'Box' }, CustomProperties: [{ Name: 'Word', Category: 0 }] }),
};

const browser = await chromium.launch();
let failed = 0, passed = 0;
async function run(name, buffer, body, fileName = 'check.msapp') {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const errors = [], lines = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404|Content Security Policy|Permissions policy/.test(m.text())) errors.push(m.text().slice(0, 300)); });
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
  run('asking', asking, async ({ page, c, is, text, press }) => {
    await is('a connector answers in the shape the package describes', text('lblFeed'), '3 title 1 1 false');
    await is('so do a flow and an AI model', async () => [await text('lblFlow')(), await text('lblModel')()], ['answer 1', 'label 1']);
    await is('a connector the player knows keeps its own answer', text('lblMe'), 'Mock User');
    await is('and the note says that they are made up', () => page.getByRole('note').getByText('3 connectors, flows or AI models would answer').count(), 1);
    await is('a row draws a chain of controls that stand below one another', () => c('lblC').evaluateAll(all => all.map(e => e.offsetTop)), [27, 27, 27, 27, 27, 27]);
    await press('btnReady');
    await is('a timer starts when AutoStart turns true, and one in a hidden container runs', text('lblLater'), 'later inside');
    await press('mic'); await press('mic');
    await is('a microphone gives a sound', text('lblSound'), 'data:audio');
    await is('a PDF viewer shows its file, or says there is none', async () => [await c('pdf').locator('embed').count(), await text('pdfNone')()], [1, 'No PDF to show']);
    await c('tags').locator('input').fill('blu'); await page.getByRole('option', { name: 'Blue' }).click();
    await is('a tag picker says what was added', text('lblTags'), 'Green+Blue');
    await page.getByLabel('Remove Green').click();
    await is('and what was removed', text('lblTags'), 'Blue');
    await c('who').locator('input').fill('gra'); await page.getByRole('option', { name: /Grace/ }).click();
    await is('a people picker searches and keeps who is chosen', text('lblWho'), 'Grace Hopper');
    await press('btnNothing');
    await is('a formula of comments only does nothing', async () => { const b = page.getByRole('button', { name: /^\d+ problems?$/ }); if (await b.count()) { await b.click(); return page.locator('[aria-label=Problems] li').allInnerTexts(); } return []; }, []);
  }),
  run('own code', owning, async ({ page, c, is, text, press }) => {
    const inside = n => c(n).frameLocator('iframe').frameLocator('iframe');
    const went = []; page.on('request', r => { if (/secret/.test(r.url())) went.push(r.url()); });
    await is('a code component runs, gets its values and can reach neither the network nor the page', () => inside('list').locator('.say').innerText(), 'T|5|2|true|Cy+Ann+Ben|Hallo|320|rgb(1, 2, 3)|no network+no page');
    await press('btnBig');
    await is('it is told when a value changes', () => inside('list').locator('.say').innerText().then(t => t.split('|')[0]), 'Title');
    await inside('list').locator('.one').click();
    await is('what it holds and the row it chose can be read', text('lblOwn'), 'second A|');
    await inside('list').locator('.two').click();
    await is('its own events run their formula', async () => (await text('lblOwn')()).split('|')[1], 'went by event');
    await inside('list').locator('.three').click();
    await is('a menu that opens outside its box can be pressed', async () => { await inside('list').locator('.menu').click({ timeout: 1500 }).catch(() => {}); return (await text('lblOwn')()).split('|')[0]; }, 'from menu A');
    await press('btnBig');
    await inside('shown').getByRole('button').click();
    await is('one made with React and Fluent UI gets the versions it expects', async () => [await inside('shown').getByRole('button').innerText(), await text('lblShown')()], ['Press 16.14.0', '1']);
    await is('a grid has the columns the app chose', () => c('grid').locator('th').allInnerTexts(), ['Who', 'Team']);
    await c('grid').getByRole('button', { name: 'Who' }).click();
    await is('it sorts when a title is pressed', () => c('grid').locator('tbody td:first-child').allInnerTexts(), ['Ann', 'Ben', 'Cy']);
    await c('grid').locator('tbody tr').nth(1).click();
    await is('and gives the row that is chosen', text('lblGrid'), 'Ben');
    await is('a connector that was left out of the package answers with what the app reads', text('lblUse'), 'title 1|words 1');
    await c('chat').getByLabel('Message').fill('Hello?'); await c('chat').getByRole('button', { name: 'Send' }).click();
    await is('a chatbot shows what was typed, and says that no bot is there', () => c('chat').getByText('(no bot, no answer)').count(), 1);
    await c('eye').locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
    await c('eye').getByLabel('What the model would find').fill('Cat, Dog, Cat'); await c('eye').getByRole('button', { name: 'Find' }).click();
    await is('an object detector finds what the tester says', text('lblSeen'), 'Cat+Dog+Cat2');
    await press('mr'); await page.getByRole('button', { name: /^Take picture/ }).click(); await page.waitForTimeout(400); await page.getByRole('button', { name: /^Take picture/ }).click(); await page.getByRole('button', { name: 'Done' }).click();
    await is('a model can be looked at and photographed', async () => /^[12]data:image$/.test(await text('lblPhotos')()), true);
    await is('there is nothing the player lacks', () => page.getByRole('button', { name: /^\d+ problems?$/ }).innerText(), '0 problems');
    await inside('list').locator('.four').click(); await page.waitForTimeout(500);
    await is('a component cannot take data out by going to another address', async () => went, []);
  }),
  run('unpacked', zip(Object.fromEntries(Object.entries(unpacked).map(([n, v]) => [`repo/MyApp_src/${n}`, v]))), async ({ page, is, text, c }) => {
    await is('the order of the screens is the app\'s', () => page.locator('header select option').allInnerTexts().then(t => t.slice(0, 2)), ['Second/One', 'Main']);
    await page.locator('header select').first().selectOption('Main');
    await is('what the source leaves out comes from the template and the theme', text('lblUsual'), 'one: # two 260 30');
    await is('components are read', text('lblBox'), 'hello there');
    await is('and names with a colon', () => c('Odd: name').count(), 1);
  }, 'unpacked.zip'),
]);
await browser.close();
console.log(`\n${passed} of ${passed + failed} checks passed.`);
process.exit(failed ? 1 : 0);
