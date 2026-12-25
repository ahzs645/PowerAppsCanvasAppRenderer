/**
 * Opens a packaged canvas app: a `.msapp` file, or a solution `.zip` that holds one.
 *
 * A `.msapp` is a zip of JSON files. Every property of every control is there as
 * a formula, so the package gives the same tree as the `.pa.yaml` source does,
 * and also what the source leaves out: pictures, sample tables, the canvas size,
 * and which tables and connectors the app was built on. The tables themselves
 * are not in the package, so they get a few made-up rows.
 */
import { loadAppFromFiles, mapType, type ComponentDefinition, type LoadedApp } from './parser';
import { repack, unpackedApps } from './unpacked';
import { PICTURE, sample } from './samples';
import { madeUpAnswers } from './answers';
import { hasOwnAnswer } from './connections';
import { isBehavior } from './behavior';
import { KNOWN_TYPES } from './drawn';
import { readCodeComponent, type CodeComponent } from './codeComponents';
import type { ConnectionsConfig, DataSourceConfig } from './connections';
import { readZip, ZipError, type Zip } from './zip';

export interface PackagedApp extends LoadedApp {
    title: string;
    size: { w: number; h: number } | null;
    connections: ConnectionsConfig;
    /** Tables that got made-up rows. */
    madeUp: string[];
    /** Connectors, flows and AI models whose answers are made up. */
    answered: string[];
}

interface Rule { Property: string; InvariantScript?: string; }
interface Control {
    Name: string; VariantName?: string; Rules?: Rule[]; Children?: Control[]; DynamicProperties?: { PropertyName?: string; Rule?: Rule }[];
    Template: { Name: string; Id?: string; DynamicControlDefinitionJson?: unknown; IsComponentDefinition?: boolean; CustomProperties?: { Name: string; Category?: number | string; PropertyScopeKey?: { PropertyScopeRulesKey?: { ScopeVariableInfo?: { ScopeVariableName?: string; ParameterIndex?: number } }[] } }[]; ComponentDefinitionInfo?: { Name?: string; AllowAccessToGlobals?: boolean; Rules?: Rule[]; Children?: Control[] } };
}

/** Classic template names that differ from the control's name in the source format. */
const TEMPLATES: Record<string, string> = { text: 'textinput', typeddatacard: 'typeddatacard', datacard: 'typeddatacard', htmlviewer: 'htmltext', rect: 'rectangle', fluidgrid: 'groupcontainer', header: 'header', attachments: 'attachments', addmedia: 'addmedia', powerappsonegrid: 'grid', chatbot: 'chatbot', objectdetector: 'objectdetector', viewin3d: 'model3d', viewinmr: 'modelmr', microsoftstreamplayback: 'video', inkcontrol: 'peninput', pdfviewer: 'pdfviewer', microphone: 'microphone', powerapps_corecontrols_infobuttoncanvas: 'infobutton', powerapps_corecontrols_toolbar: 'commandbar', powerapps_corecontrols_cardcanvas: 'card', export: 'button', import: 'button' };
/** The Creator Kit's controls and the player's drawing of each. */
const KIT: Record<string, string> = {
    autowidthlabel: 'autowidthlabel', elevation: 'elevation', icon: 'kiticon', pivot: 'pivot', nav: 'nav', commandbar: 'commandbar', contextmenu: 'contextmenu', subwaynav: 'subwaynav', breadcrumb: 'breadcrumb', taglist: 'taglist', peoplepicker: 'peoplepicker', picker: 'tagpicker',
    searchbox: 'searchbox', fluentdetailslist: 'detailslist', spinner: 'spinner', progressindicator: 'progress', persona: 'persona', facepile: 'facepile', donutchart: 'piechart', gaugechart: 'piechart', horizontalbarchart: 'barchart', stackedbarchart: 'barchart',
    shimmer: 'shimmer', card: 'card', resizabletextarea: 'textinput', calendar: 'datepicker', spinbutton: 'textinput', keyboardshortcuts: 'nothing', apicaller: 'nothing',
    fontloader: 'nothing', // fetches a font from the web, which the player does not do: the computer's own font takes its place
};
/** Properties that newer controls call by another name. */
const SAME: Record<string, Record<string, string>> = {
    button: { FillColor: 'Fill', TextColor: 'Color' }, textinput: { ColorText: 'Color', ColorBackground: 'Fill' }, progress: { PercentComplete: 'Value' }, label: { FontColor: 'Color' },
};
const typeOf = (id: string): string => {
    const template = id.replace(/\([\da-f-]{36}\)$/i, ''); // some tools add the version's id
    const lower = template.toLowerCase();
    if (TEMPLATES[lower]) return TEMPLATES[lower];
    if (/(datafield|_datafield)$/i.test(template)) return 'nothing'; // which columns a control reads
    const kit = /PowerCAT\.(\w+)$/i.exec(template);
    if (kit) return KIT[kit[1].toLowerCase()] ?? template.toLowerCase();
    // PowerApps_CoreControls_ButtonCanvas, Microsoft_CoreControls_Button, cat_PowerCAT.Icon
    const modern = /(?:^|_)(?:PowerApps|Microsoft)_CoreControls_(\w+)$/i.exec(template);
    return modern ? mapType(modern[1]) : mapType(template);
};
/** What a control does when the package does not say so. */
const UNSAID: Record<string, Record<string, string>> = {
    label: { Wrap: '=true', Align: '=Align.Left' },
    groupcontainer: { LayoutAlignItems: '=LayoutAlignItems.Start' },
};

/** Which of a screen's own things are not drawn. */
const HIDDEN = new Set(['group', 'gallerytemplate']);

const rulesOf = (rules: Rule[] | undefined): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const rule of rules ?? []) if (rule.InvariantScript != null && rule.InvariantScript.trim() !== '') out[rule.Property] = '=' + rule.InvariantScript;
    return out;
};
const order = (node: Control): number => { const z = node.Rules?.find(r => r.Property === 'ZIndex')?.InvariantScript; const n = Number(z); return z != null && !Number.isNaN(n) ? n : 0; };

type Known = { components: Record<string, ComponentDefinition>; codes: Map<string, CodeComponent> };
function convert(node: Control, known: Known): any {
    const template = node.Template.Name;
    const component = known.components[template];
    let type = component ? 'canvascomponent' : typeOf(template);
    const code = component || KNOWN_TYPES.has(type) ? undefined : known.codes.get(template);
    if (code) type = 'codecomponent';
    const result: any = { ...UNSAID[type], ...rulesOf(node.DynamicProperties?.map(d => d.Rule).filter((r): r is Rule => Boolean(r))), ...rulesOf(node.Rules), ControlName: node.Name, As: type, _ControlType: component?.name ?? template, _Packaged: true };
    if (component) result._Component = component;
    if (code) result._Code = code;
    for (const [from, to] of Object.entries(SAME[type] ?? {})) if (result[from] !== undefined && result[to] === undefined) result[to] = result[from];
    if (/ButtonCanvas$/.test(template)) result.Appearance ??= '="Primary"';
    if (/^fluidGrid$/i.test(template)) result.LayoutOverflowY = '=LayoutOverflow.Scroll';
    if (type === 'groupcontainer' && /autolayout/i.test(node.VariantName ?? '')) result.Variant = 'AutoLayout';
    if (type === 'gallery') {
        if (/horizontal/i.test(node.VariantName ?? '') || /horizontal/i.test(result.Layout ?? '')) result.Variant = 'Horizontal';
        if (/variableTemplateHeight|flexible/i.test(node.VariantName ?? '')) result._Flexible = true;
        const inside = node.Children?.find(c => c.Template.Name === 'galleryTemplate');
        if (inside) {
            const { TemplateFill, OnSelect } = rulesOf(inside.Rules);
            if (TemplateFill) result._TemplateFill = TemplateFill;
            if (OnSelect && !result.OnSelect) result.OnSelect = OnSelect;
        }
    }
    const children = (node.Children ?? []).filter(c => !HIDDEN.has(c.Template.Name.toLowerCase()));
    if (children.length) result._Children = children.map((c, i) => ({ c, i })).sort((a, b) => order(a.c) - order(b.c) || a.i - b.i).map(({ c }) => convert(c, known));
    return result;
}

/** The code components that the app uses, by the name of their template. */
function readCodes(tops: Control[], zip: Zip): Map<string, CodeComponent> {
    const out = new Map<string, CodeComponent>(), seen = new Set<string>();
    const look = (node: Control) => {
        const { Name, DynamicControlDefinitionJson: about } = node.Template;
        if (about && !seen.has(Name)) { seen.add(Name); const code = readCodeComponent(about, zip); if (code) out.set(Name, code); }
        node.Children?.forEach(look);
    };
    tops.forEach(look);
    return out;
}

/** Component definitions by the id their template has. A definition's own children may be components too. */
function readComponents(definitions: Control[], codes: Known['codes']): Record<string, ComponentDefinition> {
    const out: Record<string, ComponentDefinition> = {};
    for (const d of definitions) {
        const own = d.Template.CustomProperties ?? [];
        out[d.Template.Name] = {
            name: d.Name, defaults: rulesOf(d.Rules), children: [],
            behaviors: own.filter(p => Number(p.Category) === 2 || isBehavior(p.Name)).map(p => p.Name),
            custom: own.map(p => p.Name),
            outputs: own.filter(p => Number(p.Category) === 1).map(p => p.Name),
            params: Object.fromEntries(own.map(p => [p.Name, (p.PropertyScopeKey?.PropertyScopeRulesKey ?? []).map(r => r.ScopeVariableInfo).filter(v => v?.ScopeVariableName).sort((a, b) => (a!.ParameterIndex ?? 0) - (b!.ParameterIndex ?? 0)).map(v => v!.ScopeVariableName!)] as const).filter(([, names]) => names.length)),
            globals: Boolean(d.Template.ComponentDefinitionInfo?.AllowAccessToGlobals),
        };
    }
    for (const d of definitions) out[d.Template.Name].children = (d.Children ?? []).filter(c => !HIDDEN.has(c.Template.Name.toLowerCase())).sort((a, b) => order(a) - order(b)).map(c => convert(c, { components: out, codes }));
    return out;
}

const namesIn = (node: Control): string[] => [node.Name, ...(node.Children ?? []).flatMap(namesIn)];
const parse = <T,>(text: string | null, otherwise: T): T => { try { return text ? JSON.parse(text) as T : otherwise; } catch { return otherwise; } };
const MAX_MADE_UP = 60;
/** The table's columns with their descriptions, from whichever place this kind of source keeps them. */
function columnsOf(source: any, mentioned: (name: string) => boolean): Record<string, any> {
    for (const text of Object.values<any>(source.DataEntityMetadataJson ?? {})) {
        const found = parse<any>(typeof text === 'string' ? text : null, null)?.schema?.items?.properties;
        if (found) return found;
    }
    const names: Record<string, string> = source.ConnectedDataSourceInfoNameMapping ?? source.NativeCDSDataSourceInfoNameMapping ?? {};
    const guess = (logical: string) => (/(date|createdon|modifiedon)/i.test(logical) ? { type: 'string', format: 'date-time' } : { type: 'string' });
    // Some tables have over a thousand columns: those the app uses go first. Older apps call a column by its inner name.
    const all = Object.entries(names), used = all.length > MAX_MADE_UP ? all.filter(([logical, shown]) => mentioned(logical) || mentioned(shown)) : [];
    const inner = used.filter(([logical]) => mentioned(logical)).map(([logical]) => [logical, guess(logical)] as const);
    return Object.fromEntries([...inner, ...[...new Map([...used, ...all])].map(([logical, shown]) => [shown, guess(logical)] as const)].slice(0, Math.max(MAX_MADE_UP, used.length + inner.length)));
}

function readSources(sources: any[], mentioned: (name: string) => boolean): { connections: ConnectionsConfig; madeUp: string[] } {
    const dataSources: Record<string, DataSourceConfig> = {};
    const madeUp: string[] = [];
    for (const source of sources) {
        const name: string = source.Name;
        if (!name) continue;
        if (source.Type === 'StaticDataSourceInfo') {
            const rows = parse<any[]>(typeof source.Data === 'string' ? source.Data : null, []);
            if (Array.isArray(rows)) dataSources[name] = { rows: rows.map(row => (row && typeof row === 'object' ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('/ctrllib/') ? PICTURE : v])) : { Value: row })) };
        } else if (source.Type === 'ConnectedDataSourceInfo' || source.Type === 'NativeCDSDataSourceInfo') {
            const columns = Object.entries(columnsOf(source, mentioned));
            const shown = source.ConnectedDataSourceInfoNameMapping ?? {};
            const key = columns.find(([c]) => c === 'ID')?.[0] ?? columns.find(([, spec]) => spec?.['x-ms-keyType'] === 'primary')?.[0] ?? 'ID';
            const rows: Record<string, any>[] = [0, 1, 2, 3, 4].map(i => ({ ...Object.fromEntries(columns.filter(([c]) => !c.startsWith('{')).slice(0, source.Type === 'NativeCDSDataSourceInfo' ? undefined : MAX_MADE_UP).map(([c, spec]) => [shown[c] ?? c, sample(shown[c] ?? c, spec, i)])), [key]: i + 1 }));
            // The person who runs the app is in the table of people, as they would be.
            if (/^(systemuser|aaduser)s?$|^users$/i.test(String(source.LogicalName ?? name)) && rows[0]) for (const c of Object.keys(rows[0])) {
                const set = /mail|principal|user ?name|domainname/i.test(c) ? 'mock@example.com' : /first|given/i.test(c) ? 'Mock' : /last|surname/i.test(c) ? 'User' : /^(full|display) ?name$/i.test(c) ? 'Mock User' : null;
                if (set && typeof rows[0][c] === 'string') rows[0][c] = set;
            }
            dataSources[name] = { connector: String(source.ApiId ?? '').split('/').pop() || 'dataverse', primaryKey: key, rows };
            madeUp.push(name);
        }
    }
    return { connections: { dataSources }, madeUp };
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', bmp: 'image/bmp', webp: 'image/webp', ico: 'image/x-icon', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', pdf: 'application/pdf' };

async function readMedia(zip: Zip): Promise<Record<string, string>> {
    const media: Record<string, string> = { SampleImage: PICTURE };
    const list = parse<{ Resources?: any[] }>(await zip.text('References/Resources.json'), {}).Resources ?? [];
    await Promise.all(list.filter(r => r?.Name).map(async r => {
        const path = String(r.Path ?? '').replace(/\\/g, '/');
        if (r.ResourceKind === 'Uri' && /^https?:/i.test(path)) { media[r.Name] = path; return; }
        const type = MIME[path.split('.').pop()!.toLowerCase()];
        const bytes = type ? await zip.bytes(path) : null;
        if (bytes) media[r.Name] = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    }));
    return media;
}

/** The `.msapp` files in a solution package, or the package itself when it is one. Also apps that were unpacked for source control. */
async function findApps(source: ArrayBuffer | Zip, name: string, depth = 0): Promise<{ name: string; zip: Zip }[]> {
    const zip = source instanceof ArrayBuffer ? readZip(source) : source;
    if (zip.names.some(n => /^Controls\/.+\.json$/i.test(n)) || zip.names.includes('Header.json')) return [{ name, zip }];
    if (depth > 2) return [];
    const inside = zip.names.filter(n => /\.(msapp|zip)$/i.test(n)).slice(0, 60);
    const folder = (dir: string) => dir.replace(/\/$/, '').split('/').pop() || name;
    const loose = inside.some(n => /\.msapp$/i.test(n)) ? [] : await Promise.all(unpackedApps(zip.names).slice(0, 60).map(async dir => ({ name: folder(dir), zip: await repack(zip, dir) })));
    const found = await Promise.all(inside.map(async n => { const b = await zip.bytes(n); try { return b ? await findApps(b.buffer as ArrayBuffer, n.split('/').pop()!, depth + 1) : []; } catch { return []; } }));
    return [...found.flat(), ...loose];
}

/** The names of the apps in a package. */
export const appsInPackage = async (buffer: ArrayBuffer | Zip, name: string): Promise<string[]> => (await findApps(buffer, name)).map(a => a.name);

/** Opens the app in a package. With several, `which` says which one: its place in the list. */
export async function openPackage(buffer: ArrayBuffer | Zip, name: string, which = 0): Promise<PackagedApp & { others: string[] }> {
    const apps = await findApps(buffer, name);
    if (!apps.length) throw new ZipError('There is no canvas app (.msapp) in this package.');
    const { zip, name: file } = apps[Math.min(which, apps.length - 1)];
    const tops = async (folder: RegExp) => (await Promise.all(zip.names.filter(n => folder.test(n)).map(async n => parse<{ TopParent?: Control }>(await zip.text(n), {}).TopParent))).filter((c): c is Control => Boolean(c?.Template));

    const definitions = await tops(/^Components\/[^/]+\.json$/i), controls = await tops(/^Controls\/[^/]+\.json$/i);
    const codes = readCodes([...definitions, ...controls], zip), components = readComponents(definitions, codes);
    const app = rulesOf(controls.find(c => c.Template.Name === 'appinfo')?.Rules);
    const editor = parse<{ ScreensOrder?: string[] }>(await zip.text('Src/_EditorState.pa.yaml'), {}); // YAML in newer packages: then the order below is used
    const properties = parse<any>(await zip.text('Properties.json'), {});
    const place = (n: string) => { const i = (editor.ScreensOrder ?? []).indexOf(n); return i < 0 ? 1e6 : i; };
    const drawn = controls.filter(c => c.Template.Name === 'screen').sort((a, b) => place(a.Name) - place(b.Name) || Number((a as any).Index ?? 0) - Number((b as any).Index ?? 0));
    // Newer tools also write packages that hold the source only.
    const written = drawn.length || Object.keys(components).length ? [] : await Promise.all(zip.names.filter(n => /^Src\/.*\.pa\.ya?ml$/i.test(n) && !/\/_/.test(n)).map(async name => ({ name, text: (await zip.text(name)) ?? '' })));
    const fromSource = written.length ? loadAppFromFiles(written) : null;
    if (!drawn.length && !fromSource?.names.length) {
        if (!controls.length && !Object.keys(components).length) throw new ZipError(`${file} holds no screens. It may be packed by a version of Power Apps this player does not know.`);
        // A component library: each component gets a screen of its own.
        for (const [id, c] of Object.entries(components)) drawn.push({ Name: c.name, Rules: [], Template: { Name: 'screen' }, Children: [{ Name: `${c.name}_1`, Rules: [], Template: { Name: id } }] });
    }
    const screens = Object.fromEntries(drawn.map(s => [s.Name, convert(s, { components, codes })]));
    const names = Object.keys(screens);
    const start = app.StartScreen?.replace(/^=/, '').trim().replace(/^'(.*)'$/, '$1');
    const sources = (parse<{ DataSources?: any[] }>(await zip.text('References/DataSources.json'), {}).DataSources ?? []);
    const formulas = (await Promise.all(zip.names.filter(n => /^(Controls|Components)\/[^/]+\.json$|^Src\/.*\.pa\.yaml$/i.test(n)).map(n => zip.text(n)))).join('\n');
    const words = new Set(formulas.match(/[\p{L}_][\p{L}\p{N}_]*/gu)), mentioned = (n: string) => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n) ? words.has(n) : formulas.includes(`'${n}'`));
    const { connections, madeUp } = readSources(sources, mentioned);
    const answers = madeUpAnswers(sources, formulas, hasOwnAnswer, new Set([...controls, ...definitions].flatMap(namesIn)));
    if (Object.keys(answers).length) connections.connectorResponses = answers;
    const w = Number(properties.DocumentLayoutWidth), h = Number(properties.DocumentLayoutHeight);
    const media = await readMedia(zip);
    const shared = { title: String(properties.Name || file).replace(/\.msapp$/i, '').replace(/\+/g, ' '), size: w > 0 && h > 0 ? { w, h } : null, connections, madeUp, answered: Object.keys(answers), others: apps.map(a => a.name) };
    if (fromSource?.names.length) return { ...fromSource, ...shared, media };
    return {
        ...shared,
        screens, names, onStart: app.OnStart ?? null, formulas: app.Formulas ?? null, media,
        startScreen: start && names.includes(start) ? start : names[0], startFormula: start && !names.includes(start) ? start : null,
        fileCount: controls.length, wrapRecords: properties.AppPreviewFlagsMap?.tabledoesntwraprecords !== true,
    };
}
