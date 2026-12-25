/**
 * Reads a cloud flow from its definition: what starts it, its steps in order, and which list columns each step reads
 * and writes. Rows are followed from Get items through loops, Select, Filter array and variables, as in formulas.ts.
 */
import { parseExpression, textParts, type Expression } from '../flows/wdl.mjs';
import { anything, asRow, asTable, cell, isSystemColumn, merge, originOf, partsOf, shape, shapeOfList, union, type Origin, type Shape } from './shape';
import type { WriteWay } from './formulas';

/** Where a name stands in the flow file: the way to the text, and the place in it. -1: it is the property's own name. */
export interface FlowOccurrence { path: (string | number)[]; start: number; end: number }
export interface FlowStepInfo {
    name: string;
    type: string;
    /** What it does, in a few words. */
    says: string;
    note?: string;
    list?: string;
    way?: 'reads' | WriteWay;
    columns: string[];
    sends?: string;
    /** When it runs, if not simply after the step before it has succeeded. */
    after?: string;
    branches: { name: string; steps: FlowStepInfo[] }[];
}
export interface FlowProblem { step: string; text: string; list?: string; column?: string }
export interface FlowInfo {
    id: string;
    file: string;
    name: string;
    /** The definition as the simulator takes it. */
    flow: { definition: any };
    trigger: { name: string; says: string; kind: 'schedule' | 'file' | 'row' | 'app' | 'button' | 'other'; list?: string; folder?: string; conditions: string[]; inputs: string[]; on: 'new' | 'changed' | null };
    steps: FlowStepInfo[];
    reads: Map<string, Set<string>>;
    writes: { list: string; way: WriteWay; columns: Set<string>; step: string }[];
    sends: { step: string; says: string }[];
    joins: { a: Origin; b: Origin; step: string }[];
    problems: FlowProblem[];
    occurrences: Map<Origin, FlowOccurrence[]>;
    unsure: Map<Origin, Set<string>>;
}

/** The definition inside a flow file, in any of the ways flows are kept: on its own, in a solution, or from the editor. */
export function definitionIn(json: any): any | null {
    for (const d of [json?.definition, json?.properties?.definition, json]) if (d && typeof d === 'object' && d.triggers && typeof d.triggers === 'object' && d.actions && typeof d.actions === 'object') return d;
    return null;
}
export const definitionPath = (json: any): string[] => (json?.definition?.triggers ? ['definition'] : json?.properties?.definition?.triggers ? ['properties', 'definition'] : []);

interface Value { shape?: Shape; from?: Set<Origin>; props?: Record<string, Value> }
interface Scope { results: Map<string, Value>; items: Map<string, Value>; outer?: Scope }
const NOTHING: Value = {};
const both = (a: Value, b: Value): Value => ({
    ...(a.shape || b.shape ? { shape: a.shape && b.shape ? merge(a.shape, b.shape) : a.shape ?? b.shape } : {}),
    ...(a.from || b.from ? { from: union(a.from ?? new Set(), b.from ?? new Set()) } : {}),
    ...(a.props || b.props ? { props: { ...a.props, ...b.props } } : {}),
});
export const plain = (name: string) => name.replace(/_/g, ' ');
const EVERY: Record<string, string> = { Second: 'second', Minute: 'minute', Hour: 'hour', Day: 'day', Week: 'week', Month: 'month' };
const WAYS: Record<string, WriteWay | 'reads'> = {
    GetItems: 'reads', GetItem: 'reads', PostItem: 'creates', PatchItem: 'updates', DeleteItem: 'deletes', GetItemChanges: 'reads',
    ListRecords: 'reads', GetItemV2: 'reads', CreateRecord: 'creates', UpdateRecord: 'updates', UpdateOnlyRecord: 'updates', DeleteRecord: 'deletes',
};
const SAYS: Record<string, string> = {
    GetItems: 'Get items', GetItem: 'Get one item', PostItem: 'Create an item', PatchItem: 'Update an item', DeleteItem: 'Delete an item',
    GetFileContent: 'Read the file', CreateFile: 'Create a file', SendEmailV2: 'Send an email', HttpRequest: 'Send a request to SharePoint',
    ListRecords: 'List rows', CreateRecord: 'Add a row', UpdateRecord: 'Update a row', DeleteRecord: 'Delete a row',
};
const TYPES: Record<string, string> = {
    Compose: 'Work out a value', InitializeVariable: 'Start a variable', SetVariable: 'Set a variable', AppendToStringVariable: 'Add to a text variable', AppendToArrayVariable: 'Add to a list variable',
    IncrementVariable: 'Count up', DecrementVariable: 'Count down', ParseJson: 'Read as JSON', Select: 'Reshape rows', Query: 'Keep some rows', Table: 'Make a table', Join: 'Join into a text',
    If: 'If', Switch: 'Depending on', Foreach: 'For each', Until: 'Repeat until', Scope: 'Group', Terminate: 'Stop the flow', Wait: 'Wait', Response: 'Answer', Http: 'Call a web address',
};
/** A list the project does not have, given by its id: exported flows name lists that way. */
export const isGuid = (text: string) => /^\{?[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}\}?$/i.test(text);

export function readFlow(file: string, name: string, json: any, lists: Map<string, string[]>, required: (list: string) => string[], libraries: Set<string>): FlowInfo {
    const definition = definitionIn(json), base = definitionPath(json);
    const known = new Map([...lists].map(([list, columns]) => [list, shapeOfList(list, columns)]));
    const info: FlowInfo = {
        id: file, file, name, flow: { definition }, trigger: { name: '', says: '', kind: 'other', conditions: [], inputs: [], on: null }, steps: [], reads: new Map(), writes: [], sends: [], joins: [], problems: [], occurrences: new Map(), unsure: new Map(),
    };
    const variables = new Map<string, Value>();
    let step = '', triggerValue: Value = NOTHING, writing = false, itemNow: Value = NOTHING;
    const problem = (text: string, list?: string, column?: string) => { if (writing && !info.problems.some(p => p.step === step && p.text === text)) info.problems.push({ step, text, list, column }); };
    const read = (from: ReadonlySet<Origin> | undefined) => { for (const o of from ?? []) { const [list, column] = partsOf(o); if (!info.reads.has(list)) info.reads.set(list, new Set()); info.reads.get(list)!.add(column); stepColumns.add(column); } };
    let stepColumns = new Set<string>();
    const occurs = (named: ReadonlySet<Origin>, path: (string | number)[], start: number, end: number) => {
        if (!writing) return;
        for (const o of named) {
            if (named.size > 1) { unsure(o); continue; }
            if (!info.occurrences.has(o)) info.occurrences.set(o, []);
            info.occurrences.get(o)!.push({ path, start, end });
        }
    };
    const unsure = (o: Origin) => { if (!writing) return; if (!info.unsure.has(o)) info.unsure.set(o, new Set()); info.unsure.get(o)!.add(step); };
    const write = (list: string, way: WriteWay, columns: Iterable<string>) => { if (writing) info.writes.push({ list, way, columns: new Set(columns), step }); };

    // ---- expressions
    const lookup = (scope: Scope, what: string): Value => { for (let s: Scope | undefined = scope; s; s = s.outer) if (s.results.has(what)) return s.results.get(what)!; return NOTHING; };
    function index(target: Value, key: Expression, path: (string | number)[], at: number): Value {
        if (key.type !== 'literal') return target.shape?.table ? { shape: asRow(target.shape) } : NOTHING;
        if (typeof key.value === 'number') return target.shape ? { shape: asRow(target.shape) } : NOTHING;
        let value = target;
        const parts = String(key.value ?? '').split('/');
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (value.props && part in value.props) { value = value.props[part]; continue; }
            if (!value.shape || value.shape.table) return value.shape ? { shape: asRow(value.shape) } : NOTHING;
            const c = value.shape.cols.get(part);
            if (!c) { if (value.shape.list && !value.shape.open && !isSystemColumn(part)) problem(`reads ${part}, which is not a column of ${value.shape.list}`, value.shape.list, part); return NOTHING; }
            read(c.from);
            if (key.s !== undefined) { const start = at + key.s + 1 + parts.slice(0, i).join('/').length + (i ? 1 : 0); occurs(c.named, path, start, start + part.length); }
            value = { from: c.from, ...(c.value ? { shape: c.value } : {}) };
        }
        return value;
    }
    function look(node: Expression, scope: Scope, path: (string | number)[], at: number): Value {
        if (node.type === 'literal') return NOTHING;
        if (node.type === 'index') return index(look(node.target, scope, path, at), node.key, path, at);
        const first = node.args[0], name = first?.type === 'literal' ? String(first.value) : '';
        switch (node.name) {
            case 'triggerOutputs': return { props: { body: triggerValue } };
            case 'triggerBody': return triggerValue;
            case 'outputs': case 'actions': return lookup(scope, name);
            case 'body': return lookup(scope, name).props?.body ?? lookup(scope, name);
            case 'items': for (let s: Scope | undefined = scope; s; s = s.outer) if (s.items.has(name)) return s.items.get(name)!; return NOTHING;
            case 'item': return itemNow;
            case 'variables': return variables.get(name) ?? NOTHING;
        }
        const values = node.args.map(a => look(a, scope, path, at));
        switch (node.name) {
            case 'first': case 'last': return values[0]?.shape ? { shape: asRow(values[0].shape) } : NOTHING;
            case 'if': return both(values[1] ?? NOTHING, values[2] ?? NOTHING);
            case 'coalesce': case 'union': case 'createArray': case 'intersection': return values.reduce(both, NOTHING);
            case 'take': case 'skip': case 'reverse': case 'sort': case 'chunk': case 'string': case 'json': case 'trim': case 'toLower': case 'toUpper': return values[0] ?? NOTHING;
            case 'removeProperty': case 'setProperty': case 'addProperty': {
                const s = values[0]?.shape, key = node.args[1];
                if (!s || key?.type !== 'literal') return values[0] ?? NOTHING;
                const cols = new Map(s.cols);
                if (node.name === 'removeProperty') cols.delete(String(key.value)); else cols.set(String(key.value), cell(values[2]?.from, values[2]?.shape));
                return { shape: { ...s, cols, list: undefined } };
            }
            case 'equals': compare(values[0], values[1]); return NOTHING;
            default: return NOTHING;
        }
    }
    const compare = (l?: Value, r?: Value) => { if (!writing || !l?.from || !r?.from || l.from.size > 3 || r.from.size > 3) return; for (const x of l.from) for (const y of r.from) if (x !== y) { const [a, b] = [x, y].sort(); if (!info.joins.some(j => j.a === a && j.b === b)) info.joins.push({ a, b, step }); } };
    const expression = (source: string, scope: Scope, path: (string | number)[], at: number): Value => { try { return look(parseExpression(source), scope, path, at); } catch { return NOTHING; } };
    /** Any value of the definition: a text with expressions in it, or something that holds such texts. */
    function value(given: unknown, scope: Scope, path: (string | number)[]): Value {
        if (typeof given === 'string') {
            if (!given.includes('@')) return NOTHING;
            const parts = textParts(given);
            let sum: Value = NOTHING;
            for (const part of parts) if ('expression' in part) { const v = expression(part.expression, scope, path, part.at); if (part.whole) return v; sum = v; }
            return parts.length === 1 ? sum : NOTHING;
        }
        if (Array.isArray(given)) return given.map((g, i) => value(g, scope, [...path, i])).reduce(both, NOTHING);
        if (given && typeof given === 'object') return { shape: shape(Object.entries(given).map(([k, v]) => { const got = value(v, scope, [...path, k]); return [k, cell(got.from, got.shape)]; })) };
        return NOTHING;
    }

    const listOf = (parameters: any): string | undefined => { const t = parameters?.table ?? parameters?.entityName; return typeof t === 'string' ? t : undefined; };
    const needs = (list: string) => {
        if (known.has(list) || libraries.has(list)) return;
        problem(isGuid(list) ? `uses the list with the id ${list}; the project's files do not say which that is` : `uses ${list}, which is not one of the project's lists`, list);
    };
    function filter(given: unknown, list: string, scope: Scope, path: (string | number)[]) {
        if (typeof given !== 'string') return;
        const row = known.get(list);
        // The expressions are cut out by blanks of the same length, so that the names keep their places.
        let bare = given, from: { at: number; value: Value }[] = [];
        for (const part of textParts(given)) if ('expression' in part) {
            const v = expression(part.expression, scope, path, part.at);
            from = [...from, { at: part.at, value: v }];
            bare = bare.slice(0, part.at - 2) + ' '.repeat(part.expression.length + 3) + bare.slice(part.at + part.expression.length + 1);
        }
        if (!row) return;
        for (const m of bare.matchAll(/([A-Za-z_]\w*)(\/\w+)?\s+(?:eq|ne|lt|le|gt|ge)\b|(?:startswith|substringof)\(\s*(?:'[^']*'\s*,\s*)?([A-Za-z_]\w*)/g)) {
            const column = m[1] ?? m[3], start = m.index + m[0].indexOf(column);
            const c = row.cols.get(column);
            if (!c) { if (!isSystemColumn(column)) problem(`filters ${list} by ${column}, which is not a column of it`, list, column); continue; }
            read(c.from); occurs(c.named, path, start, start + column.length);
            const other = from.find(f => f.at > start && !/\b(and|or)\b/.test(bare.slice(start, f.at)));
            if (/\beq\b/.test(m[0]) && other) compare({ from: c.from }, other.value);
        }
    }
    function order(given: unknown, list: string, path: (string | number)[]) {
        if (typeof given !== 'string') return;
        for (const m of given.matchAll(/([A-Za-z_]\w*)(?:\s+(?:asc|desc))?\s*(?:,|$)/g)) {
            const c = known.get(list)?.cols.get(m[1]);
            if (c) { read(c.from); occurs(c.named, path, m.index, m.index + m[1].length); } else if (known.has(list) && !isSystemColumn(m[1])) problem(`sorts ${list} by ${m[1]}, which is not a column of it`, list, m[1]);
        }
    }

    // ---- steps
    function steps(actions: Record<string, any>, scope: Scope, path: (string | number)[]): FlowStepInfo[] {
        const names = Object.keys(actions ?? {}), sorted: string[] = [];
        while (sorted.length < names.length) {
            const next = names.find(n => !sorted.includes(n) && Object.keys(actions[n].runAfter ?? {}).every(d => sorted.includes(d) || !names.includes(d))) ?? names.find(n => !sorted.includes(n))!;
            sorted.push(next);
        }
        return sorted.map(n => one(n, actions[n], scope, [...path, n]));
    }
    function one(name: string, action: any, scope: Scope, path: (string | number)[]): FlowStepInfo {
        step = name;
        stepColumns = new Set();
        const inner = (items: [string, Value][] = []): Scope => ({ results: new Map(), items: new Map(items), outer: scope });
        const out: FlowStepInfo = { name, type: action.type, says: TYPES[action.type] ?? action.type, note: action.description, columns: [], branches: [] };
        const failing = Object.entries<string[]>(action.runAfter ?? {}).filter(([, s]) => !s.includes('Succeeded'));
        if (failing.length) out.after = `only if ${failing.map(([n]) => plain(n)).join(' and ')} did not succeed`;
        else if (Object.values<string[]>(action.runAfter ?? {}).some(s => s.length > 1)) out.after = 'also if the step before it failed';
        const inputs = action.inputs ?? {}, at = [...path, 'inputs'];
        const done = (result: Value) => { scope.results.set(name, result); return result; };
        if (action.type === 'OpenApiConnection' || action.type === 'ApiConnection' || action.type === 'OpenApiConnectionWebhook') {
            const op: string = inputs.host?.operationId ?? '', parameters = inputs.parameters ?? {}, list = listOf(parameters), way = WAYS[op];
            const api = String(inputs.host?.apiId ?? inputs.host?.connectionName ?? '').split('/').pop()!.replace(/^shared_/, '');
            out.says = SAYS[op] ?? `${api}: ${op}`;
            const given = Object.fromEntries(Object.entries(parameters).filter(([k]) => !/^(item\/|\$filter$|\$orderby$)/.test(k)).map(([k, v]) => [k, value(v, scope, [...at, 'parameters', k])]));
            if (list && way) {
                out.list = list; out.way = way;
                needs(list);
                const row = known.get(list);
                filter(parameters.$filter, list, scope, [...at, 'parameters', '$filter']);
                order(parameters.$orderby, list, [...at, 'parameters', '$orderby']);
                if (way === 'reads') { if (!info.reads.has(list)) info.reads.set(list, new Set()); }
                else {
                    const set = new Set<string>();
                    for (const [key, v] of Object.entries(parameters)) if (key.startsWith('item/')) {
                        const column = key.split('/')[1];
                        value(v, scope, [...at, 'parameters', key]);
                        if (row && !row.cols.has(column) && !isSystemColumn(column)) problem(`writes ${column}, which is not a column of ${list}`, list, column);
                        else { set.add(column); const c = row?.cols.get(column); if (c) occurs(c.named, [...at, 'parameters', key], -1, -1); }
                    }
                    if (op === 'PostItem' && row) for (const column of required(list)) if (!set.has(column)) problem(`creates a row in ${list} without ${column}, which is required`, list, column);
                    write(list, way, set);
                    out.columns = [...set];
                }
                const rows = row ?? anything(true);
                done({ props: { body: op === 'GetItems' || op === 'ListRecords' ? { props: { value: { shape: asTable(rows) } } } : { shape: asRow(rows) } } });
            } else if (list) { out.list = list; needs(list); done({ props: { body: NOTHING } }); }
            else {
                const to = parameters['emailMessage/To'] ?? parameters['body/recipient/to'];
                if (/send|post(message|card)|create.*notification/i.test(op) && api !== 'sharepointonline') { out.sends = `${out.says}${typeof to === 'string' && !to.includes('@{') && !to.startsWith('@') ? ` to ${to}` : ''}`; if (writing) info.sends.push({ step: name, says: out.says }); }
                done({ props: { body: NOTHING } });
            }
            void given;
            if (out.way === 'reads' || !out.columns.length) out.columns = [...stepColumns];
            return out;
        }
        switch (action.type) {
            case 'If': case 'Until': case 'Switch': {
                const test = (e: any, p: (string | number)[]): void => {
                    if (typeof e === 'string') { value(e, scope, p); return; }
                    if (!e || typeof e !== 'object') return;
                    for (const [op, operands] of Object.entries<any>(e)) {
                        if (op === 'equals' && Array.isArray(operands)) compare(value(operands[0], scope, [...p, op, 0]), value(operands[1], scope, [...p, op, 1]));
                        else if (Array.isArray(operands)) operands.forEach((o, i) => test(o, [...p, op, i])); else test(operands, [...p, op]);
                    }
                };
                if (action.type !== 'Until') test(action.expression, [...path, 'expression']);
                out.columns = [...stepColumns];
                if (action.type === 'If') {
                    out.says = `If ${conditionText(action.expression)}`;
                    out.branches = [{ name: 'Then', steps: steps(action.actions ?? {}, inner(), [...path, 'actions']) }];
                    if (Object.keys(action.else?.actions ?? {}).length) out.branches.push({ name: 'Otherwise', steps: steps(action.else.actions, inner(), [...path, 'else', 'actions']) });
                } else if (action.type === 'Switch') {
                    out.branches = Object.entries<any>(action.cases ?? {}).map(([key, one]) => ({ name: `When ${String(one.case ?? key)}`, steps: steps(one.actions ?? {}, inner(), [...path, 'cases', key, 'actions']) }));
                    if (Object.keys(action.default?.actions ?? {}).length) out.branches.push({ name: 'Otherwise', steps: steps(action.default.actions, inner(), [...path, 'default', 'actions']) });
                } else out.branches = [{ name: 'Each time', steps: steps(action.actions ?? {}, inner(), [...path, 'actions']) }];
                step = name;
                done(NOTHING);
                return out;
            }
            case 'Foreach': {
                const rows = value(action.foreach, scope, [...path, 'foreach']);
                out.columns = [...stepColumns];
                out.branches = [{ name: 'Each time', steps: steps(action.actions ?? {}, inner([[name, rows.shape ? { shape: asRow(rows.shape) } : NOTHING]]), [...path, 'actions']) }];
                done(NOTHING);
                return out;
            }
            case 'Scope': out.branches = [{ name: 'In it', steps: steps(action.actions ?? {}, inner(), [...path, 'actions']) }]; done(NOTHING); return out;
            case 'Select': case 'Query': {
                const from = value(inputs.from, scope, [...at, 'from']);
                const before = itemNow;
                itemNow = from.shape ? { shape: asRow(from.shape) } : NOTHING;
                const key = action.type === 'Select' ? 'select' : 'where', made = value(inputs[key], scope, [...at, key]);
                // Requests that are put together as text: the row that goes in is what is written.
                const said = JSON.stringify(inputs[key] ?? ''), list = /getbytitle\(''?'?([^')]+)/i.exec(said)?.[1];
                if (action.type === 'Select' && list && known.has(list)) {
                    const row = itemNow.shape ?? shape(), columns = [...row.cols.keys()].filter(c => known.get(list)!.cols.has(c) && !(new RegExp(`removeProperty\\([^()]*(\\([^()]*\\))?[^()]*'${c}'`).test(said)));
                    const literal = [...said.matchAll(/\\"(\w+)\\":/g)].map(m => m[1]).filter(c => known.get(list)!.cols.has(c));
                    const way: WriteWay = /PATCH/.test(said) ? 'updates' : 'creates', all = new Set(literal.length ? literal : columns);
                    out.list = list; out.way = way; out.says = `Prepare requests that ${way === 'creates' ? 'create' : 'update'} rows`; out.columns = [...all];
                    write(list, way, all);
                    for (const c of all) unsure(originOf(list, c));
                }
                itemNow = before;
                done({ props: { body: action.type === 'Query' ? from : made.shape ? { shape: asTable(made.shape) } : NOTHING } });
                break;
            }
            case 'InitializeVariable': (inputs.variables ?? []).forEach((v: any, i: number) => { variables.set(v.name, value(v.value, scope, [...at, 'variables', i, 'value'])); }); done(NOTHING); out.says = `Start ${(inputs.variables ?? []).map((v: any) => v.name).join(', ')}`; break;
            case 'SetVariable': case 'AppendToStringVariable': case 'AppendToArrayVariable': case 'IncrementVariable': {
                const v = value(inputs.value, scope, [...at, 'value']);
                variables.set(inputs.name, both(variables.get(inputs.name) ?? NOTHING, action.type === 'AppendToArrayVariable' && v.shape ? { shape: asTable(v.shape) } : v));
                out.says = `${TYPES[action.type]}: ${inputs.name}`;
                done(NOTHING);
                break;
            }
            case 'Terminate': out.says = `Stop the flow as ${String(inputs.runStatus ?? '').toLowerCase()}`; value(inputs, scope, at); done(NOTHING); break;
            case 'Http': if (writing) info.sends.push({ step: name, says: 'Calls a web address' }); out.sends = 'Calls a web address'; value(inputs, scope, at); done(NOTHING); break;
            case 'Compose': done(value(inputs, scope, at)); break;
            default: { const v = value(inputs, scope, at); done({ props: { body: v } }); }
        }
        if (!out.columns.length) out.columns = [...stepColumns];
        return out;
    }

    // ---- what starts it
    const [triggerName, trigger] = Object.entries<any>(definition.triggers)[0] ?? ['', {}];
    const t = info.trigger, op: string = trigger.inputs?.host?.operationId ?? '', parameters = trigger.inputs?.parameters ?? {};
    t.name = triggerName;
    const rowTable = listOf(parameters);
    if (trigger.type === 'Recurrence') {
        const { frequency = '', interval = 1 } = trigger.recurrence ?? {}, unit = EVERY[frequency] ?? frequency.toLowerCase();
        const hours = trigger.recurrence?.schedule?.hours;
        t.kind = 'schedule'; t.says = `Every ${interval > 1 ? `${interval} ${unit}s` : unit}${hours ? ` at ${[hours].flat().map(h => `${h}:${String([trigger.recurrence.schedule.minutes ?? 0].flat()[0]).padStart(2, '0')}`).join(', ')}` : ''}`;
    } else if (/FileItems|NewFile|UpdatedFile/i.test(op)) { t.kind = 'file'; t.folder = rowTable ?? parameters.folderId; t.on = /New/.test(op) ? 'new' : 'changed'; t.says = `When a file is ${/New/.test(op) ? 'created' : 'created or changed'} in ${t.folder ?? 'a library'}`; if (rowTable) libraries.add(rowTable); }
    else if (/GetOn(New|Updated|Changed|Deleted)Items/.test(op) || /SubscribeWebhookTrigger/.test(op)) {
        t.kind = 'row'; t.on = /New/.test(op) ? 'new' : 'changed'; t.list = rowTable ?? parameters['subscriptionRequest/entityname'];
        t.says = `When a row is ${/New/.test(op) ? 'created' : /Deleted/.test(op) ? 'deleted' : 'created or changed'} in ${t.list ?? 'a list'}`;
    } else if (trigger.type === 'Request') { t.kind = /powerapp/i.test(trigger.kind ?? '') || /powerapp/i.test(triggerName) ? 'app' : 'button'; t.inputs = Object.entries<any>(trigger.inputs?.schema?.properties ?? {}).map(([k, v]) => (v?.title ? `${v.title}` : k)); t.says = t.kind === 'app' ? 'When the app calls it' : trigger.kind === 'Button' ? 'When somebody presses its button' : 'When its address is called'; }
    else t.says = plain(triggerName);
    t.conditions = (trigger.conditions ?? []).map((c: any) => String(c.expression ?? ''));
    if (t.list && known.has(t.list)) { const row = asRow(known.get(t.list)!); triggerValue = { shape: row, props: {} }; }
    // Twice: a variable that is set late can hold rows for a step that reads it early in a loop.
    for (writing of [false, true]) {
        step = triggerName;
        if (writing) { info.reads.clear(); if (t.list) { needs(t.list); info.reads.set(t.list, new Set()); } }
        const root: Scope = { results: new Map(), items: new Map() };
        (trigger.conditions ?? []).forEach((c: any, i: number) => value(c.expression, root, [...base, 'triggers', triggerName, 'conditions', i, 'expression']));
        info.steps = steps(definition.actions, root, [...base, 'actions']);
    }
    return info;
}

const OPS: Record<string, string> = { equals: 'is', greater: 'is more than', greaterOrEquals: 'is at least', less: 'is less than', lessOrEquals: 'is at most', contains: 'contains', startsWith: 'starts with', endsWith: 'ends with' };
/** A condition in words, with what it compares shortened to the last names. */
export function conditionText(e: any): string {
    if (typeof e === 'string') return shorten(e);
    if (!e || typeof e !== 'object') return String(e);
    const [[op, given]] = Object.entries<any>(e);
    if (op === 'and' || op === 'or') { const parts = given.map(conditionText); return parts.length > 1 ? parts.join(op === 'and' ? ' and ' : ' or ') : parts[0] ?? 'always'; }
    if (op === 'not') return `not (${conditionText(Array.isArray(given) ? given[0] : given)})`;
    if (Array.isArray(given)) return `${conditionText(given[0])} ${OPS[op] ?? op} ${given[1] === '' ? 'empty' : conditionText(given[1])}`;
    return op;
}
const shorten = (text: string): string => {
    if (!text.startsWith('@')) return text;
    const bare = text.replace(/^@\{?|\}$/g, '');
    const names = [...bare.matchAll(/'([^']+)'/g)].map(m => plain(m[1].replace(/^body\//, ''))).filter(n => n !== 'value');
    const fn = /^(length|empty|not|first|last)\(/.exec(bare)?.[1];
    const what = [...new Set(names)].slice(0, 3).join(' ') || bare.slice(0, 40);
    return fn === 'length' ? `the number of ${what}` : fn === 'empty' ? `${what} being empty` : what;
};
