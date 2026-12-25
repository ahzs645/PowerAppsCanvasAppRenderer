/**
 * Changes a column once and everything that follows from it: the list's definition, the sample rows, the page that lists
 * the columns, the files with rows to paste, the flows and the formulas. Where a name cannot be followed with certainty
 * the change says so instead of guessing.
 */
import { append, apply, at, csvFields, cut, findFormulas, jsonPlaces, memberAt, type Change } from './textPlaces';
import { covers, FX_TYPES, isListFile, usageOf, type ColumnInfo, type ListInfo, type Project } from './project';
import { originOf, SYSTEM_COLUMNS } from './shape';

export interface Edit {
    /** One line that says what this did. */
    says: string;
    /** The new text of every file that changed. */
    files: Map<string, string>;
    /** What is left for a person, as sentences. */
    byHand: string[];
}
export interface NewColumn { name: string; type: string; required: boolean; indexed: boolean; writtenBy: string; notes: string }
export class EditError extends Error {}

const CONNECTIONS = /(^|\/)connections\.json$/i;
const connectionsOf = (p: Project) => [...p.files.keys()].find(path => CONNECTIONS.test(path));
const json = (text: string) => JSON.parse(text.replace(/^\uFEFF/, ''));

/** What is wrong with a name for a new column, or null. SharePoint keeps the first 32 letters of an internal name. */
export function nameProblem(list: ListInfo, name: string): string | null {
    if (!name) return 'Give the column a name.';
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) return 'Use letters, numbers and _ only, and begin with a letter. SharePoint writes anything else in code, such as _x0020_ for a space.';
    if (name.length > 32) return 'Use at most 32 letters: SharePoint cuts off the rest.';
    if (list.columns.some(c => c.name.toLowerCase() === name.toLowerCase())) return `${list.name} already has a column ${name}.`;
    if ([...SYSTEM_COLUMNS].some(c => c.toLowerCase() === name.toLowerCase())) return `${name} is the name of a column every SharePoint list has already.`;
    return null;
}

/** Collects changes to several files and gives the new texts. */
class Changes {
    private all = new Map<string, Change[]>();
    readonly byHand: string[] = [];
    private project: Project;
    constructor(project: Project) { this.project = project; }
    text(file: string) { return this.project.files.get(file)!; }
    add(file: string, change: Change | null | undefined) { if (!change) return; const had = this.all.get(file) ?? this.all.set(file, []).get(file)!; if (!had.some(c => c.start === change.start && c.end === change.end && c.text === change.text)) had.push(change); }
    done(says: string): Edit { return { says, files: new Map([...this.all].filter(([, c]) => c.length).map(([file, c]) => [file, apply(this.text(file), c)])), byHand: [...new Set(this.byHand)] }; }
}

function definition(p: Project, listName: string) {
    const list = p.lists.find(l => l.name === listName);
    if (!list?.file || !p.files.has(list.file)) throw new EditError(`No file of this project defines the list ${listName}, so there is nothing to change.`);
    const text = p.files.get(list.file)!, data = json(text), places = jsonPlaces(text);
    if (!isListFile(data)) throw new EditError(`${list.file} is not a list definition.`);
    return { list, file: list.file, text, data, places, columns: at(places, ['columns'])! };
}

/** One value of a column's definition, on one line as the others. */
const line = (o: Record<string, unknown>) => `{ ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;

// ---- the page that lists the columns
interface Table { heads: string[]; rows: { start: number; end: number; cells: string[] }[]; end: number }
function tablesFor(text: string, list: string): Table[] {
    const out: Table[] = [];
    let at = 0, here = false, table: Table | null = null;
    for (const raw of text.split('\n')) {
        const lineText = raw.replace(/\r$/, ''), start = at, end = at + lineText.length;
        at += raw.length + 1;
        if (/^#+ /.test(lineText)) here = lineText.replace(/^#+ /, '').replace(/`/g, '').trim() === list;
        if (!here || !lineText.startsWith('|')) { table = null; continue; }
        const cells = lineText.split(/(?<!\\)\|/).slice(1, -1).map(c => c.trim());
        if (!table) { table = { heads: cells, rows: [], end }; if (/^column|^name/i.test(cells[0] ?? '')) out.push(table); }
        else { table.end = end; if (!/^:?-+:?$/.test(cells[0] ?? '')) table.rows.push({ start, end, cells }); }
    }
    return out;
}
const KINDS: Record<string, string> = { Text: 'Single line of text', Note: 'Multiple lines of text, plain text', Number: 'Number, 0 decimal places', DateTime: 'Date and time, include time', Boolean: 'Yes/No' };
const WHO: Record<string, string> = { flow: 'a flow', app: 'the app', setup: 'you, in Setup or the list' };
const rowFor = (heads: string[], c: NewColumn & { builtIn?: boolean }, had?: string[]) => `| ${heads.map((head, i) => {
    if (/^column|^name/i.test(head)) return c.name;
    if (/type/i.test(head)) return c.builtIn ? had?.[i] ?? 'Already there' : KINDS[c.type] ?? c.type;
    if (/required/i.test(head)) return c.required ? 'Yes' : '';
    if (/index/i.test(head)) return c.indexed ? 'Yes' : '';
    if (/written|filled/i.test(head)) return WHO[c.writtenBy] ?? '';
    if (/note|description/i.test(head)) return c.notes.replaceAll('|', '\\|');
    return had?.[i] ?? '';
}).join(' | ')} |`;
const pages = (p: Project) => [...p.files].filter(([path]) => /\.md$/i.test(path));
const seeds = (p: Project, list: string) => [...p.files].filter(([path]) => path.split('/').pop() === `${list}.csv`);

/** What a change of the lists asks of whoever keeps the project, besides the files. */
function after(p: Project, list: ListInfo) {
    const script = [...p.files].find(([path, text]) => /\.ps1$/i.test(path) && /columns\.json/.test(text))?.[0];
    return script ? `If ${list.name} is already in SharePoint, run ${script} again: it reads the definition and adds what is missing.` : `If ${list.name} is already in SharePoint, add the column there as well.`;
}

export function addColumn(p: Project, listName: string, c: NewColumn): Edit {
    const d = definition(p, listName), wrong = nameProblem(d.list, c.name);
    if (wrong) throw new EditError(wrong);
    if (c.indexed && c.type === 'Note') throw new EditError('A column with several lines of text cannot be indexed.');
    const changes = new Changes(p), fx = FX_TYPES[c.type] ?? 'Text';
    changes.add(d.file, append(d.text, d.columns, line({ internalName: c.name, displayName: c.name, type: c.type, required: c.required, indexed: c.indexed, powerFxType: fx, writtenBy: c.writtenBy, notes: c.notes })));
    const path = connectionsOf(p);
    if (path) {
        const text = changes.text(path), places = jsonPlaces(text), source = at(places, ['dataSources', listName]);
        const schema = at(source, ['schema']);
        if (schema) changes.add(path, append(text, schema, `"${c.name}": "${fx}"`));
        for (const row of at(source, ['rows'])?.items ?? []) changes.add(path, append(text, row, `"${c.name}": null`));
        if (!source) changes.byHand.push(`${path} has no sample data for ${listName}.`);
    }
    for (const [file, text] of pages(p)) for (const t of tablesFor(text, listName)) changes.add(file, { start: t.end, end: t.end, text: `\n${rowFor(t.heads, c)}` });
    if (c.required) {
        const u = usageOf(p, listName);
        for (const f of u.apps) if (f.writes.includes('creates')) changes.byHand.push(`${f.facts.place.id} adds rows to ${listName} and has to fill in ${c.name}, because it is required.`);
        for (const f of u.flows) if (f.writes.includes('creates')) changes.byHand.push(`The flow ${f.flow.name} adds rows to ${listName} and has to fill in ${c.name}, because it is required.`);
    }
    changes.byHand.push(after(p, d.list));
    return changes.done(`Added ${c.name} to ${listName}`);
}

/** Changes what a column is like, not its name. */
export function changeColumn(p: Project, listName: string, name: string, to: Partial<Omit<NewColumn, 'name'>>): Edit {
    const d = definition(p, listName), index = d.data.columns.findIndex((c: any) => c.internalName === name), had = d.data.columns[index];
    if (!had) throw new EditError(`${listName} has no column ${name}.`);
    const next = { ...had, ...to };
    if (next.indexed && next.type === 'Note') throw new EditError('A column with several lines of text cannot be indexed.');
    const changes = new Changes(p), place = d.columns.items![index];
    const put = (key: string, value: unknown) => {
        if (had[key] === value) return;
        const m = memberAt(place, [key]);
        changes.add(d.file, m ? { start: m.value.start, end: m.value.end, text: JSON.stringify(value) } : append(d.text, place, `${JSON.stringify(key)}: ${JSON.stringify(value)}`));
    };
    for (const [key, value] of Object.entries(to)) put(key, value);
    const retyped = to.type !== undefined && to.type !== had.type;
    if (retyped) {
        const fx = FX_TYPES[to.type!] ?? 'Text';
        put('powerFxType', fx);
        const path = connectionsOf(p), schema = path ? at(jsonPlaces(changes.text(path)), ['dataSources', listName, 'schema', name]) : undefined;
        if (path && schema && fx !== had.powerFxType) {
            changes.add(path, { start: schema.start, end: schema.end, text: JSON.stringify(fx) });
            const rows = json(changes.text(path)).dataSources[listName].rows ?? [];
            const kind = ({ Number: 'number', Boolean: 'boolean' } as Record<string, string>)[fx] ?? 'string';
            const off = rows.filter((r: any) => r[name] !== null && r[name] !== undefined && typeof r[name] !== kind).length;
            if (off) changes.byHand.push(`${off} sample row${off === 1 ? '' : 's'} of ${listName} hold${off === 1 ? 's' : ''} a value of the old kind in ${name}: ${path}.`);
            const u = usageOf(p, listName, name);
            for (const f of u.apps) changes.byHand.push(`${f.facts.place.id} uses ${name}: check it for ${fx}.`);
            for (const f of u.flows) changes.byHand.push(`The flow ${f.flow.name} uses ${name}: check it for ${fx}.`);
        }
        changes.byHand.push(`SharePoint does not turn a filled ${had.type} column into ${to.type} by itself, and the setup script leaves a column that exists as it is. Change it in the list, or before the list is created.`);
    }
    const now = { name, type: next.type, required: next.required === true, indexed: next.indexed === true, writtenBy: next.writtenBy ?? '', notes: next.notes ?? '', builtIn: next.builtIn === true };
    for (const [file, text] of pages(p)) for (const t of tablesFor(text, listName)) for (const r of t.rows) if (r.cells[0] === name) changes.add(file, { start: r.start, end: r.end, text: rowFor(t.heads, now, r.cells) });
    if (to.required && !had.required) {
        const u = usageOf(p, listName);
        for (const f of u.apps) for (const w of f.facts.writes) if (w.list === listName && w.way === 'creates' && !w.columns.has(name)) changes.byHand.push(`${f.facts.place.id} adds rows to ${listName} without ${name}.`);
        for (const f of u.flows) for (const w of f.flow.writes) if (w.list === listName && w.way === 'creates' && !w.columns.has(name)) changes.byHand.push(`The flow ${f.flow.name} adds rows to ${listName} without ${name}.`);
        changes.byHand.push(`The setup script does not make a column that exists required: set it in the list's settings.`);
    }
    return changes.done(`Changed ${listName}.${name}`);
}

export function removeColumn(p: Project, listName: string, name: string): Edit {
    const d = definition(p, listName), index = d.data.columns.findIndex((c: any) => c.internalName === name);
    if (index < 0) throw new EditError(`${listName} has no column ${name}.`);
    if (d.data.columns[index].builtIn) throw new EditError(`${name} is there in every SharePoint list and cannot be taken away.`);
    if (d.data.key?.includes(name)) throw new EditError(`${name} is what tells the rows of ${listName} apart (key in ${d.file}).`);
    const changes = new Changes(p);
    changes.add(d.file, cut(d.columns, index));
    const path = connectionsOf(p);
    if (path) {
        const source = at(jsonPlaces(changes.text(path)), ['dataSources', listName]);
        for (const holder of [at(source, ['schema']), ...(at(source, ['rows'])?.items ?? [])]) { const i = holder?.members?.findIndex(m => m.key === name) ?? -1; if (holder && i >= 0) changes.add(path, cut(holder, i)); }
    }
    for (const [file, text] of pages(p)) for (const t of tablesFor(text, listName)) for (const r of t.rows) if (r.cells[0] === name) changes.add(file, { start: r.start, end: Math.min(text.length, text.indexOf('\n', r.end) + 1 || r.end), text: '' });
    for (const [file, text] of seeds(p, listName)) {
        const rows = csvFields(text), i = rows[0]?.findIndex(f => f.value === name) ?? -1;
        if (i >= 0) for (const r of rows) if (r[i]) changes.add(file, i ? { start: r[i - 1].end, end: r[i].end, text: '' } : { start: r[i].start, end: r[i + 1]?.start ?? r[i].end, text: '' });
    }
    const u = usageOf(p, listName, name);
    for (const f of u.apps) changes.byHand.push(`${f.facts.place.id} ${f.writes.length ? 'fills in' : 'reads'} ${name}.`);
    for (const f of u.flows) changes.byHand.push(`The flow ${f.flow.name} ${f.writes.length ? 'fills in' : 'reads'} ${name}.`);
    changes.byHand.push(`The setup script takes nothing away. If ${listName} is already in SharePoint, delete the column there when nothing uses it any more.`);
    return changes.done(`Removed ${name} from ${listName}`);
}

/** Every file with formulas, and where in it a formula stands. Null when it cannot be found with certainty. */
function formulaIn(p: Project, screen: string, control: string, property: string, text: string) {
    const way = property.startsWith('Formulas: ') ? ['App', 'Formulas'] : control === screen ? [control, property] : [screen, control, property];
    const found = [...p.files].filter(([path]) => /\.pa\.ya?ml$/i.test(path)).flatMap(([path, content]) => findFormulas(path, content, way));
    const bare = (t: string) => t.trim().replace(/^=/, '').trim();
    const same = found.filter(f => bare(f.value) === bare(text));
    return same.length === 1 ? same[0] : null;
}
const word = (name: string) => new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`);

export function renameColumn(p: Project, listName: string, name: string, next: string): Edit {
    const d = definition(p, listName), index = d.data.columns.findIndex((c: any) => c.internalName === name);
    if (index < 0) throw new EditError(`${listName} has no column ${name}.`);
    if (d.data.columns[index].builtIn) throw new EditError(`${name} is there in every SharePoint list and keeps its name.`);
    const wrong = nameProblem(d.list, next);
    if (wrong) throw new EditError(wrong);
    const changes = new Changes(p), origin = originOf(listName, name), quoted = JSON.stringify(next);
    const column = d.columns.items![index];
    for (const key of ['internalName', 'displayName']) { const m = memberAt(column, [key]); if (m && d.data.columns[index][key] === name) changes.add(d.file, { start: m.value.start, end: m.value.end, text: quoted }); }
    (d.data.key ?? []).forEach((key: string, i: number) => { const place = at(d.places, ['key', i]); if (key === name && place) changes.add(d.file, { start: place.start, end: place.end, text: quoted }); });

    const path = connectionsOf(p);
    if (path) {
        const source = at(jsonPlaces(changes.text(path)), ['dataSources', listName]);
        for (const holder of [at(source, ['schema']), ...(at(source, ['rows'])?.items ?? [])]) { const m = holder?.members?.find(x => x.key === name); if (m) changes.add(path, { start: m.start, end: m.end, text: quoted }); }
        const key = at(source, ['primaryKey']);
        if (key && changes.text(path).slice(key.start, key.end) === JSON.stringify(name)) changes.add(path, { start: key.start, end: key.end, text: quoted });
    }
    for (const [file, text] of pages(p)) for (const t of tablesFor(text, listName)) for (const r of t.rows) if (r.cells[0] === name) { const s = text.indexOf(name, r.start); changes.add(file, { start: s, end: s + name.length, text: next }); }
    for (const [file, text] of seeds(p, listName)) { const f = csvFields(text)[0]?.find(x => x.value === name); if (f) changes.add(file, { start: f.start, end: f.end, text: next }); }

    // Flows: the name is a parameter (item/Name), or stands in an expression or a filter.
    for (const flow of p.flows) {
        const hits = flow.occurrences.get(origin) ?? [], text = changes.text(flow.file), places = hits.length ? jsonPlaces(text) : null;
        for (const h of hits) {
            if (h.start < 0) { const m = memberAt(places!, h.path); const key = String(h.path[h.path.length - 1]); if (m) changes.add(flow.file, { start: m.start, end: m.end, text: JSON.stringify(key.replace(`item/${name}`, `item/${next}`)) }); continue; }
            const place = at(places!, h.path);
            const value = place ? (JSON.parse(text.slice(place.start, place.end)) as string) : '';
            // A place in the value is a place in the file only up to what is written with a backslash there.
            if (!place || value.slice(h.start, h.end) !== name) { changes.byHand.push(`The flow ${flow.name} uses ${name} in ${h.path.join(' > ')}.`); continue; }
            const s = place.start + JSON.stringify(value.slice(0, h.start)).length - 1;
            if (text.slice(s, s + name.length) !== name) { changes.byHand.push(`The flow ${flow.name} uses ${name} in ${h.path.join(' > ')}.`); continue; }
            changes.add(flow.file, { start: s, end: s + name.length, text: next });
        }
        for (const step of flow.unsure.get(origin) ?? []) changes.byHand.push(`The flow ${flow.name} passes whole rows with ${name} through the step ${step.replace(/_/g, ' ')}: check that the new name arrives.`);
    }
    // Formulas.
    const touched = new Map<string, boolean>();
    for (const o of p.app.occurrences.get(origin) ?? []) {
        const place = formulaIn(p, o.place.screen, o.place.control, o.place.property, o.place.text);
        const bare = place?.value ?? '', skip = bare.trim().startsWith('=') ? 1 : 0;
        const shift = bare.length - bare.trimStart().length + skip;
        const written = bare.slice(o.start + shift, o.end + shift), strip = /^(['"]?)(.*)\1$/s.exec(written);
        if (!place || strip?.[2] !== name) { changes.byHand.push(`${o.place.id} uses ${name}, but the player could not find where it stands in the file.`); continue; }
        const s = o.start + shift + strip[1].length;
        changes.add(place.file, { start: place.map(s), end: place.map(s) + name.length, text: next });
        if (!touched.has(o.place.id)) { touched.set(o.place.id, true); if (word(next).test(o.place.text)) changes.byHand.push(`${o.place.id} already uses the name ${next} for something: read the formula again.`); }
    }
    for (const id of p.app.unsure.get(origin) ?? []) changes.byHand.push(`${id} hands ${name} on under a name that also has other sources: check it.`);
    changes.byHand.push(`SharePoint never changes the internal name of a column. If ${listName} already exists there, this makes a new column ${next} beside ${name}, and the old values stay in ${name}.`);
    return changes.done(`Renamed ${listName}.${name} to ${next}`);
}

export const asNew = (c: ColumnInfo): NewColumn => ({ name: c.name, type: c.type || 'Text', required: c.required, indexed: c.indexed, writtenBy: c.writtenBy, notes: c.notes });

/** For a changed file that a script writes: what writes it, and where the same change belongs. */
export interface SourceNote { file: string; command: string; source: string; places: { file: string; line: number; text: string }[] }
export function sourceNotes(p: Project, changed: Iterable<string>, names: string[]): SourceNote[] {
    const out: SourceNote[] = [];
    for (const g of p.generated) {
        const files = [...changed].filter(f => covers(g.files, f));
        if (!files.length || !g.source) continue;
        const places = [...p.files].filter(([path]) => covers(g.source, path)).flatMap(([file, text]) => text.split('\n').flatMap((t, i) => (names.some(n => word(n).test(t)) ? [{ file, line: i + 1, text: t.trim().slice(0, 160) }] : [])));
        out.push({ file: files.length > 3 ? `${files.length} files in ${g.files}` : files.join(', '), command: g.command, source: g.source, places });
    }
    return out;
}
