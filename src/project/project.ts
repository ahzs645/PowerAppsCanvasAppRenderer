/**
 * An app with what belongs to it: the lists it keeps its data in and the flows that work on them, as one project.
 *
 * What a file is, is read from what it holds and not from its name or place:
 *   a list      JSON with list.title and columns, one file for each list
 *   a flow      JSON with triggers and actions, on its own, from a solution, or as the flow editor extension keeps it
 *   sample rows connections.json, the player's own fake data
 *   a project   JSON with "format": "canvas-project-v1": which files a script writes (docs/project-view.md)
 */
import type { ConnectionsConfig } from '../utils/connections';
import type { LoadedApp } from '../utils/parser';
import { readApp, type AppFacts, type FormulaFacts, type WriteWay } from './formulas';
import { definitionIn, isGuid, plain, readFlow, type FlowInfo } from './flowRead';
import { isSystemColumn, originOf, partsOf } from './shape';

export interface ColumnInfo {
    name: string;
    display: string;
    /** As SharePoint calls it: Text, Note, Number, DateTime, Boolean. Empty when only a Power Fx type is known. */
    type: string;
    fxType: string;
    required: boolean;
    indexed: boolean;
    builtIn: boolean;
    writtenBy: string;
    notes: string;
}
export interface ListInfo {
    name: string;
    /** The file that defines it. Without one it is known from the sample data or the package only. */
    file?: string;
    description: string;
    columns: ColumnInfo[];
    key: string[];
    connector: string;
    site: string;
}
export interface Link { a: { list: string; column: string }; b: { list: string; column: string }; places: string[]; flows: string[]; byKey?: boolean }
export interface Problem { level: 'wrong' | 'note'; kind: string; text: string; where?: Ref; also?: Ref[] }
export type Ref =
    | { kind: 'list'; list: string } | { kind: 'column'; list: string; column: string } | { kind: 'flow'; flow: string } | { kind: 'control'; screen: string; control: string } | { kind: 'store'; name: string };
export interface Generated { files: string; command: string; source: string }
export interface Project {
    /** Every text file of the project by its path. Empty for a package. */
    files: Map<string, string>;
    lists: ListInfo[];
    flows: FlowInfo[];
    app: AppFacts;
    links: Link[];
    problems: Problem[];
    generated: Generated[];
    unread: string[];
}

export const TYPE_NAMES: Record<string, string> = { Text: 'One line of text', Note: 'Several lines of text', Number: 'Number', DateTime: 'Date and time', Boolean: 'Yes or no', Choice: 'Choice', User: 'Person', Lookup: 'Lookup', Currency: 'Currency', URL: 'Link' };
export const FX_TYPES: Record<string, string> = { Text: 'Text', Note: 'Text', Number: 'Number', DateTime: 'DateTime', Boolean: 'Boolean' };

/** Whether a pattern of project.json names the file: a path, a folder with / at the end, or a name with *. Several with commas. */
export const covers = (pattern: string, file: string): boolean => pattern.split(',').map(s => s.trim()).some(one => (one.endsWith('/') ? file.startsWith(one) : one.includes('*') ? new RegExp(`^${one.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`).test(file) : one === file));

/** Which files of a folder are worth reading: the app is chosen elsewhere. */
export const isProjectFile = (path: string): boolean => /\.(json|csv|md|ps1)$/i.test(path) && !/(^|\/)(node_modules|\.git|dist|build|package(-lock)?\.json|tsconfig[^/]*\.json)(\/|$)/.test(path);
export const MAX_PROJECT_FILE = 8 * 1024 * 1024;

/** Reads what belongs to a project out of a folder. The scripts that write files are read as well, to say where a change belongs. */
export async function readFolder(paths: string[], read: (path: string) => Promise<string | null>): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const take = async (wanted: string[]) => { for (const [path, text] of await Promise.all(wanted.map(async path => [path, await read(path)] as const))) if (text !== null) out.set(path, text); };
    await take(paths.filter(path => (isProjectFile(path) || /\.pa\.ya?ml$/i.test(path)) && !/(^|\/)(node_modules|\.git)\//.test(path)).slice(0, MAX_FILES));
    const project = [...out.values()].map(parse).find(j => j?.format === 'canvas-project-v1');
    const sources = (Array.isArray(project?.generated) ? project.generated : []).map((g: any) => String(g?.source ?? '')).filter(Boolean);
    await take(paths.filter(path => !out.has(path) && /\.(m?[jt]s|py|ps1|ya?ml|json|txt)$/i.test(path) && sources.some((s: string) => covers(s, path))).slice(0, MAX_FILES));
    return out;
}
const MAX_FILES = 2000;

const parse = (text: string): any => { try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return null; } };
export const isListFile = (json: any): boolean => typeof json?.list?.title === 'string' && Array.isArray(json.columns);
const nameOfFlow = (path: string, json: any): string => {
    const given = json?.properties?.displayName ?? json?.displayName ?? json?.name;
    if (typeof given === 'string' && !isGuid(given)) return given;
    return path.split('/').pop()!.replace(/\.json$/i, '').replace(/-?[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12}$/i, '');
};

function columnFrom(c: any): ColumnInfo {
    return { name: String(c.internalName ?? c.name ?? ''), display: String(c.displayName ?? c.internalName ?? c.name ?? ''), type: String(c.type ?? ''), fxType: String(c.powerFxType ?? FX_TYPES[c.type] ?? ''), required: c.required === true, indexed: c.indexed === true, builtIn: c.builtIn === true, writtenBy: String(c.writtenBy ?? ''), notes: String(c.notes ?? c.description ?? '') };
}

export function readProject(files: Map<string, string>, app: LoadedApp, connections: ConnectionsConfig | null, packaged = false): Project {
    const lists: ListInfo[] = [], flowFiles: { path: string; json: any }[] = [], unread: string[] = [];
    let generated: Generated[] = [];
    for (const [path, text] of files) {
        if (!/\.json$/i.test(path) || /(^|\/)connections\.json$/i.test(path)) continue;
        const json = parse(text);
        if (!json || typeof json !== 'object') { unread.push(path); continue; }
        if (json.format === 'canvas-project-v1') generated = (Array.isArray(json.generated) ? json.generated : []).filter((g: any) => typeof g?.files === 'string').map((g: any) => ({ files: g.files, command: String(g.command ?? ''), source: String(g.source ?? '') }));
        else if (isListFile(json)) lists.push({ name: json.list.title, file: path, description: String(json.list.description ?? ''), columns: json.columns.map(columnFrom), key: (json.key ?? []).map(String), connector: 'shared_sharepointonline', site: '' });
        else if (definitionIn(json)) flowFiles.push({ path, json });
    }
    // Tables the sample data or the package has and no file defines.
    const sources = connections?.dataSources ?? {}, byId = new Map<string, string>();
    const defined = new Set(lists.map(l => l.name));
    for (const [name, source] of Object.entries(sources)) {
        if (source.tableName) byId.set(source.tableName.toLowerCase(), name);
        const mine = lists.find(l => l.name === name);
        if (mine) { mine.site = source.datasetName ?? ''; continue; }
        const row = source.rows?.find(r => r && typeof r === 'object') ?? {};
        const columns = Object.keys({ ...source.schema, ...row }).filter(c => c !== 'ID' || !/sharepoint/i.test(source.connector ?? ''));
        lists.push({ name, description: '', columns: columns.map(c => ({ ...columnFrom({ internalName: c }), fxType: source.schema?.[c] ?? '' })), key: [source.primaryKey ?? 'ID'], connector: source.connector ?? '', site: source.datasetName ?? '' });
    }
    const names = new Map(lists.map(l => [l.name, [...(l.columns.some(c => c.name === 'ID') ? [] : ['ID']), ...l.columns.map(c => c.name)]]));
    const required = new Map(lists.map(l => [l.name, l.columns.filter(c => c.required).map(c => c.name)]));

    // Flows name a list by its title or, once exported, by its id; a Dataverse table by its logical name.
    const known = JSON.stringify([...byId]);
    const named = (json: any): any => (known === '[]' ? json : JSON.parse(JSON.stringify(json), (key, value) => (/^(table|entityName|subscriptionRequest\/entityname)$/.test(key) && typeof value === 'string' && !(value in sources) && !defined.has(value) ? byId.get(value.toLowerCase()) ?? value : value)));
    const libraries = new Set<string>();
    for (const { json } of flowFiles) for (const t of Object.values<any>(definitionIn(json).triggers)) if (/File/i.test(t?.inputs?.host?.operationId ?? '') && typeof t.inputs.parameters?.table === 'string') libraries.add(t.inputs.parameters.table);
    const flows: FlowInfo[] = [];
    for (const { path, json } of flowFiles.sort((a, b) => a.path.localeCompare(b.path))) {
        try { flows.push(readFlow(path, nameOfFlow(path, json), named(json), names, l => required.get(l) ?? [], libraries)); } catch (e) { unread.push(`${path} (${e instanceof Error ? e.message : String(e)})`); }
    }
    const strict = (list: string) => !packaged && (defined.has(list) || Boolean(sources[list]?.schema));
    const facts = readApp(app, names, strict);

    const project: Project = { files, lists: lists.sort((a, b) => a.name.localeCompare(b.name)), flows, app: facts, links: [], problems: [], generated, unread };
    project.links = linksOf(project);
    project.problems = problemsOf(project, connections, defined, packaged);
    return project;
}

/** Columns of two lists that hold the same thing: compared by a formula or a flow, or one list has the key of the other. */
function linksOf(p: Project): Link[] {
    const all = new Map<string, Link>();
    const add = (x: string, y: string) => {
        const [a, b] = [x, y].sort(), key = `${a}\n${b}`;
        const [al, ac] = partsOf(a), [bl, bc] = partsOf(b);
        if (!all.has(key)) all.set(key, { a: { list: al, column: ac }, b: { list: bl, column: bc }, places: [], flows: [] });
        return all.get(key)!;
    };
    // The row numbers of two lists say nothing about each other; formulas that treat several lists alike compare them.
    for (const j of p.app.joins.values()) if (!(partsOf(j.a)[1] === 'ID' && partsOf(j.b)[1] === 'ID')) add(j.a, j.b).places.push(...j.places);
    for (const f of p.flows) for (const j of f.joins) { const l = add(j.a, j.b); if (!l.flows.includes(f.name)) l.flows.push(f.name); }
    // PageId is the key of Pages, so a PageId in another list says which page.
    for (const owner of p.lists) for (const key of owner.key) {
        if (isSystemColumn(key) || !owner.file) continue;
        const same = p.lists.filter(l => l.key.length === 1 && l.key[0] === key);
        if (owner.key.length > 1 && (same.length || p.lists.some(l => l !== owner && l.key.includes(key)))) continue;
        for (const other of p.lists) if (other !== owner && other.columns.some(c => c.name === key)) { const l = add(originOf(owner.name, key), originOf(other.name, key)); if (!l.places.length && !l.flows.length) l.byKey = true; }
    }
    return [...all.values()].filter(l => l.a.list !== l.b.list || l.a.column !== l.b.column).sort((x, y) => y.places.length + y.flows.length - x.places.length - x.flows.length);
}

const controlOf = (f: { place: { screen: string; control: string } }): Ref => ({ kind: 'control', screen: f.place.screen, control: f.place.control });

function problemsOf(p: Project, connections: ConnectionsConfig | null, defined: Set<string>, packaged: boolean): Problem[] {
    const out: Problem[] = [];
    const wrong = (kind: string, text: string, where?: Ref, also?: Ref[]) => out.push({ level: 'wrong', kind, text, where, also });
    const note = (kind: string, text: string, where?: Ref) => out.push({ level: 'note', kind, text, where });

    // A column the app uses but the list lacks: once for each column, with every place.
    const lacking = new Map<string, typeof p.app.missing>();
    for (const m of p.app.missing) { const key = originOf(m.list, m.column); lacking.set(key, [...(lacking.get(key) ?? []), m]); }
    for (const [key, places] of lacking) {
        const [list, column] = partsOf(key), more = places.length - 1;
        wrong('app-column', `The app ${places.some(m => m.write) ? 'saves' : 'reads'} ${column}, but ${list} has no such column: ${places[0].place.id}${more ? ` and ${more} more` : ''}.`, controlOf(places[0]), places.map(controlOf));
    }
    if (!packaged) for (const [name, places] of p.app.unknownTables) wrong('app-list', `The app saves to ${name}, which is neither a list nor a collection of this project: ${[...places][0]}.`);
    for (const f of p.app.formulas) for (const w of f.writes) if (w.way === 'creates' && !w.partial) {
        const missing = p.lists.find(l => l.name === w.list && l.file)?.columns.filter(c => c.required && !w.columns.has(c.name)).map(c => c.name) ?? [];
        if (missing.length) wrong('app-required', `${f.place.id} adds a row to ${w.list} without ${missing.join(', ')}, which ${missing.length > 1 ? 'are' : 'is'} required. SharePoint refuses such a row.`, controlOf(f));
    }
    // A package holds the flows but not every table they use, and not every column.
    if (packaged) for (const f of p.flows) for (const list of new Set(f.problems.filter(x => x.list && !x.column).map(x => x.list!))) note('outside', `The flow ${f.name} uses ${list}, which the package does not describe.`, { kind: 'flow', flow: f.id });
    else for (const f of p.flows) for (const x of f.problems) wrong(x.column ? 'flow-column' : 'flow-list', `The flow ${f.name} ${x.text}: step ${plain(x.step)}.`, { kind: 'flow', flow: f.id });

    // The sample rows are a copy of the lists, so they have to have the same columns.
    if (defined.size && connections?.dataSources) for (const l of p.lists.filter(x => x.file)) {
        const source = connections.dataSources[l.name];
        if (!source) { wrong('sample', `The sample data has no list ${l.name}.`, { kind: 'list', list: l.name }); continue; }
        if (!source.schema) continue;
        const has = new Set(Object.keys(source.schema)), wants = new Set(l.columns.map(c => c.name));
        for (const c of l.columns) if (!has.has(c.name)) wrong('sample', `The sample data of ${l.name} has no column ${c.name}.`, { kind: 'column', list: l.name, column: c.name });
        for (const c of has) if (!wants.has(c) && !isSystemColumn(c)) wrong('sample', `The sample data of ${l.name} has a column ${c}, which the list does not have.`, { kind: 'list', list: l.name });
        for (const c of l.columns) if (has.has(c.name) && c.fxType && source.schema[c.name] !== c.fxType) wrong('sample', `${l.name}.${c.name} is ${c.fxType} in the list and ${source.schema[c.name]} in the sample data.`, { kind: 'column', list: l.name, column: c.name });
    }
    if (defined.size) for (const name of Object.keys(connections?.dataSources ?? {})) if (!defined.has(name) && /sharepoint/i.test(connections!.dataSources![name].connector ?? '')) wrong('sample', `The sample data has a list ${name}, which no file of the project defines.`, { kind: 'list', list: name });
    for (const path of p.unread) note('file', `Could not read ${path}.`);

    // What nothing uses. Only for lists the project defines: of others the player cannot know what else reads them.
    for (const l of p.lists.filter(x => x.file)) {
        const usage = usageOf(p, l.name);
        if (!usage.apps.length && !usage.flows.length) { note('unused', `Nothing uses the list ${l.name}.`, { kind: 'list', list: l.name }); continue; }
        for (const c of l.columns) {
            if (c.builtIn) continue;
            const u = usageOf(p, l.name, c.name);
            const reads = u.apps.some(x => x.reads) || u.flows.some(x => x.reads), writes = u.apps.some(x => x.writes.length) || u.flows.some(x => x.writes.length);
            const ref: Ref = { kind: 'column', list: l.name, column: c.name };
            if (!reads && !writes) note('unused', `Nothing uses ${l.name}.${c.name}.`, ref);
            else if (!reads) note('unread', `${l.name}.${c.name} is filled in, but no formula and no flow reads it. It may be there for people who open the list.`, ref);
            else if (!writes && c.writtenBy !== 'setup') note('unwritten', `${l.name}.${c.name} is read, but no formula and no flow fills it in.`, ref);
        }
    }
    return out;
}

export interface Usage { apps: { facts: FormulaFacts; reads: boolean; writes: WriteWay[] }[]; flows: { flow: FlowInfo; reads: boolean; writes: WriteWay[]; starts: boolean }[] }
/** Who reads and who writes a list, or one column of it. */
export function usageOf(p: Project, list: string, column?: string): Usage {
    const has = (columns: Set<string> | undefined) => Boolean(columns && (column === undefined || columns.has(column)));
    return {
        apps: p.app.formulas.map(facts => ({ facts, reads: has(facts.reads.get(list)), writes: facts.writes.filter(w => w.list === list && has(w.columns)).map(w => w.way) })).filter(u => u.reads || u.writes.length),
        flows: p.flows.map(flow => ({ flow, reads: has(flow.reads.get(list)), writes: [...new Set(flow.writes.filter(w => w.list === list && has(w.columns)).map(w => w.way))], starts: flow.trigger.list === list })).filter(u => u.reads || u.writes.length || (u.starts && column === undefined)),
    };
}
export const linksFor = (p: Project, list: string): Link[] => p.links.filter(l => l.a.list === list || l.b.list === list);
