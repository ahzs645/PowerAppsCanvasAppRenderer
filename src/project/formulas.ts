/**
 * Goes through every formula of the app without running it, and says which list columns it reads and writes, which
 * other formulas it starts, and which columns two lists are compared by. Columns are followed through collections,
 * variables, galleries and forms, so a label that shows a column of a collection counts for the list behind it.
 */
import { parseFormula, parseFormulas, type Node } from '../utils/powerfx';
import { isBehavior } from '../utils/behavior';
import type { LoadedApp } from '../utils/parser';
import { anything, asRow, asTable, cell, isSystemColumn, merge, originOf, partsOf, shape, shapeOfList, union, weight, type Cell, type Origin, type Shape } from './shape';

export interface Place {
    /** "Screen/Control.Property", unique in the app. */
    id: string;
    control: string;
    /** The screen or the component the control is in, or "App". */
    screen: string;
    property: string;
    type: string;
    /** The formula as the source has it. */
    text: string;
}
export type WriteWay = 'creates' | 'updates' | 'saves' | 'deletes';
export interface FormulaFacts {
    place: Place;
    /** List -> the columns read of it. Reading a whole list gives an entry without columns. */
    reads: Map<string, Set<string>>;
    /** Of those, what is read straight from the list and not from the app's copy of it. */
    direct: Set<string>;
    /** partial: it saves a record whose columns could not all be worked out. */
    writes: { list: string; way: WriteWay; columns: Set<string>; partial?: boolean }[];
    selects: Set<string>;
    navigates: Set<string>;
    /** Variables and collections it sets, and those it reads. */
    sets: Set<string>;
    uses: Set<string>;
    /** Connector operations and flows it calls. */
    calls: { name: string; operation: string }[];
}
/** A name in a formula that has to change when the column's name does. */
export interface Occurrence { place: Place; start: number; end: number; quote: '' | "'" | '"' }
export interface Missing { place: Place; list: string; column: string; write: boolean }
export interface AppFacts {
    formulas: FormulaFacts[];
    /** Pairs of columns that formulas compare, with where. */
    joins: Map<string, { a: Origin; b: Origin; places: Set<string> }>;
    missing: Missing[];
    occurrences: Map<Origin, Occurrence[]>;
    /** Places where a column is passed on under a name that cannot be followed, so a new name needs a person. */
    unsure: Map<Origin, Set<string>>;
    /** Tables the formulas write to or read that are not a list, a collection or anything else the app has. */
    unknownTables: Map<string, Set<string>>;
}

interface Value { shape?: Shape; from?: Set<Origin> }
interface Scope { alias?: string; row?: Shape; names?: Map<string, Value>; outer?: Scope }
interface Item { place: Place; ast: Node; node: any; row: () => Shape | undefined }

const NOTHING: Value = {};
const text = (n: Node | undefined): string | null => (n?.k === 'str' ? n.v : n?.k === 'id' ? n.v : null);
/** Give the value of their first argument, in another form: still a copy of the column. */
const SAME = new Set(['text', 'value', 'trim', 'trimends', 'lower', 'upper', 'proper', 'datevalue', 'datetimevalue', 'timevalue', 'boolean', 'guid', 'colorvalue', 'plaintext']);
const WHOLE = new Set(['filter', 'sort', 'sortbycolumns', 'search', 'firstn', 'lastn', 'shuffle']);
const ONE = new Set(['first', 'last', 'lookup', 'index']);
const SCOPED = new Set(['filter', 'sort', 'lookup', 'forall', 'concat', 'sum', 'average', 'min', 'max', 'countif', 'stdevp', 'varp', 'distinct', 'addcolumns', 'removeif', 'updateif']);
/** Names that are part of the language and never a column that is not there. */
const LANGUAGE = new Set(['self', 'parent', 'thisitem', 'thisrecord', 'app', 'host', 'all', 'first', 'ascending', 'descending', 'blank', 'pi', 'now', 'today', 'sortorder', 'joinoperator']);

export function readApp(app: LoadedApp, lists: Map<string, string[]>, strict: (list: string) => boolean): AppFacts {
    const out: AppFacts = { formulas: [], joins: new Map(), missing: [], occurrences: new Map(), unsure: new Map(), unknownTables: new Map() };
    const known = new Map([...lists].map(([name, columns]) => [name, shapeOfList(name, columns)]));
    const world = new Map<string, Value>();   // variables, collections and named formulas
    const collections = new Set<string>();
    const controls = new Map<string, any>();
    const rowOf = new Map<string, () => Shape | undefined>(); // a gallery or form -> the row in it
    const items: Item[] = [];
    let now: FormulaFacts | null = null; // null while the shapes are still being worked out
    let place: Place | null = null;

    // ---- what the app consists of
    const add = (control: string, screen: string, property: string, type: string, formula: string, node: any, row: () => Shape | undefined) => {
        let ast: Node;
        try { ast = parseFormula(formula); } catch { return; }
        items.push({ place: { id: `${screen === control ? '' : `${screen}/`}${control}.${property}`, control, screen, property, type, text: formula }, ast, node, row });
    };
    const memo = new Map<string, Shape | undefined>(), busy = new Set<string>();
    const lazily = (key: string, work: () => Shape | undefined) => () => {
        if (memo.has(key)) return memo.get(key);
        if (busy.has(key)) return undefined;
        busy.add(key);
        const silent = [now, place] as const; // worked out for somebody else: not that formula's own reading
        now = null;
        try { const made = work(); memo.set(key, made); return made; } finally { busy.delete(key); [now, place] = silent; }
    };
    const seen = new Set<object>();
    const walk = (node: any, screen: string, row: () => Shape | undefined) => {
        if (!node || typeof node !== 'object' || seen.has(node)) return;
        seen.add(node);
        const name: string = node.ControlName ?? screen;
        controls.set(name, node);
        let inside = row;
        if (typeof node.Items === 'string') {
            const read = lazily(`${screen}/${name}`, () => evaluate(parseFormula(node.Items), { row: undefined }, row).shape);
            const one = () => { const s = read(); return s && asRow(s); };
            rowOf.set(name, one);
            if (node.As === 'gallery') inside = one;
        } else if (node.As === 'form' && typeof node.DataSource === 'string') {
            const read = lazily(`${screen}/${name}`, () => evaluate(parseFormula(node.DataSource), {}, row).shape);
            inside = () => { const s = read(); return s && asRow(s); };
            rowOf.set(name, inside);
        }
        for (const [property, value] of Object.entries(node)) {
            if (property.startsWith('_') || property === 'As' || property === 'ControlName' || property === 'Variant' || typeof value !== 'string') continue;
            add(name, screen, property, node.As ?? 'screen', value, node, property === 'Items' || property === 'DataSource' ? row : inside);
        }
        node._Children?.forEach((child: any) => walk(child, screen, inside));
        if (node._Component && !seen.has(node._Component)) {
            seen.add(node._Component);
            for (const [property, value] of Object.entries<string>(node._Component.defaults ?? {})) if (typeof value === 'string') add(node._Component.name, node._Component.name, property, 'component', value, null, () => undefined);
            node._Component.children.forEach((child: any) => walk(child, node._Component.name, () => undefined));
        }
    };
    if (app.onStart) add('App', 'App', 'OnStart', 'app', app.onStart, null, () => undefined);
    if (app.startFormula) add('App', 'App', 'StartScreen', 'app', app.startFormula, null, () => undefined);
    let functions: Record<string, { params: string[]; body: Node }> = {};
    try {
        const own = parseFormulas(app.formulas ?? '');
        functions = own.functions;
        for (const [name, ast] of Object.entries(own.formulas)) items.push({ place: { id: `App.Formulas: ${name}`, control: 'App', screen: 'App', property: `Formulas: ${name}`, type: 'app', text: app.formulas ?? '' }, ast, node: { named: name }, row: () => undefined });
        for (const [name, f] of Object.entries(functions)) items.push({ place: { id: `App.Formulas: ${name}()`, control: 'App', screen: 'App', property: `Formulas: ${name}()`, type: 'app', text: app.formulas ?? '' }, ast: f.body, node: { params: f.params }, row: () => undefined });
    } catch { /* the problems panel says so */ }
    for (const [name, screen] of Object.entries(app.screens ?? {})) walk(screen, name, () => undefined);

    // ---- noting things down
    const noteRead = (from: ReadonlySet<Origin> | undefined, straight?: string) => {
        if (!now || !from) return;
        for (const origin of from) {
            const [list, column] = partsOf(origin);
            if (!now.reads.has(list)) now.reads.set(list, new Set());
            now.reads.get(list)!.add(column);
        }
        if (straight) now.direct.add(straight);
    };
    const noteTable = (list: string) => { if (now) { if (!now.reads.has(list)) now.reads.set(list, new Set()); now.direct.add(list); } };
    const occurs = (named: ReadonlySet<Origin>, at: { s?: number; e?: number }, quote: Occurrence['quote'] = '') => {
        if (!now || !place || at.s === undefined || at.e === undefined || !named.size) return;
        for (const origin of named) {
            if (named.size > 1) { unsure(origin); continue; }
            if (!out.occurrences.has(origin)) out.occurrences.set(origin, []);
            const all = out.occurrences.get(origin)!;
            if (!all.some(o => o.place === place && o.start === at.s)) all.push({ place, start: at.s, end: at.e, quote });
        }
    };
    const unsure = (origin: Origin) => { if (!now || !place) return; if (!out.unsure.has(origin)) out.unsure.set(origin, new Set()); out.unsure.get(origin)!.add(place.id); };
    const lacks = (list: string, column: string, write: boolean) => {
        if (!now || !place || isSystemColumn(column) || !strict(list)) return;
        if (!out.missing.some(m => m.place === place && m.list === list && m.column === column)) out.missing.push({ place, list, column, write });
    };
    const noteWrite = (list: string, way: WriteWay, columns: Iterable<string>, partial = false) => {
        if (!now) return;
        const had = now.writes.find(w => w.list === list && w.way === way) ?? (now.writes[now.writes.push({ list, way, columns: new Set() }) - 1]);
        for (const c of columns) had.columns.add(c);
        if (partial) had.partial = true;
    };
    const learn = (name: string, value: Value) => {
        now?.sets.add(name);
        const had = world.get(name);
        world.set(name, had ? both(had, value) : value);
    };
    const both = (a: Value, b: Value): Value => ({
        ...(a.shape || b.shape ? { shape: a.shape && b.shape ? merge(a.shape, b.shape) : a.shape ?? b.shape } : {}),
        ...(a.from || b.from ? { from: union(a.from ?? new Set(), b.from ?? new Set()) } : {}),
    });

    /** A column of a row, by name. */
    const column = (row: Shape, name: string, at?: { s?: number; e?: number }, quote?: Occurrence['quote']): Value | null => {
        const c = row.cols.get(name);
        if (c) {
            noteRead(c.from, row.list);
            if (at) occurs(c.named, at, quote);
            if (c.mixed) c.named.forEach(unsure);
            return { from: c.from, ...(c.value ? { shape: c.value } : {}) };
        }
        if (row.list && !row.open) { if (isSystemColumn(name)) return NOTHING; lacks(row.list, name, false); return NOTHING; }
        return row.open ? NOTHING : null;
    };
    const inScope = (scope: Scope, row: Shape | undefined, alias?: string): Scope => ({ outer: scope, row: row && asRow(row), alias });

    // ---- reading a formula
    let itemRow: () => Shape | undefined = () => undefined;
    function evaluate(node: Node, scope: Scope, row: () => Shape | undefined): Value {
        const before = itemRow;
        itemRow = row;
        try { return look(node, scope); } finally { itemRow = before; }
    }
    function identifier(node: Extract<Node, { k: 'id' }>, scope: Scope): Value {
        const name = node.v, lower = name.toLowerCase();
        let straight: string | undefined;
        for (let s: Scope | undefined = scope; s; s = s.outer) {
            if (s.alias === name) return { shape: s.row ?? anything() };
            const own = s.names?.get(name);
            if (own) return own;
            if (s.row && !s.alias) {
                if (lower === 'thisrecord') return { shape: s.row };
                if (s.row.cols.has(name)) return column(s.row, name, node) ?? NOTHING;
                if (s.row.open) straight = ''; else if (s.row.list && straight === undefined) straight = s.row.list;
            }
        }
        if (lower === 'thisitem') return { shape: itemRow() ?? anything() };
        const set = world.get(name);
        if (set) { now?.uses.add(name); return set; }
        const list = known.get(name);
        if (list) { noteTable(name); return { shape: list }; }
        if (straight && !controls.has(name) && !collections.has(name) && !LANGUAGE.has(lower) && !isSystemColumn(name) && !functions[name]) lacks(straight, name, false);
        return NOTHING;
    }
    function member(node: Extract<Node, { k: 'member' }>, scope: Scope): Value {
        if (node.obj.k === 'id') {
            const owner = node.obj.v;
            const isRow = resolves(owner, scope);
            const row = !isRow ? rowOf.get(owner) : undefined;
            if (row) {
                if (/^(Selected|LastSubmit|Updates|SelectedItem)$/.test(node.name)) { const r = row(); return r ? { shape: r } : { shape: anything() }; }
                if (/^(AllItems|SelectedItems|AllItemsCount)$/.test(node.name)) { const r = row(); return { shape: r ? asTable(r) : anything(true) }; }
                if (node.name === 'SelectedText') return NOTHING;
            }
            if (!isRow && controls.has(owner)) return NOTHING;
            if (!isRow && !known.has(owner) && !world.has(owner) && !LANGUAGE.has(owner.toLowerCase())) return NOTHING; // an enum, a connector, a picture
        }
        const target = look(node.obj, scope);
        if (!target.shape) return NOTHING;
        const got = column(target.shape, node.name, node);
        if (!got) return NOTHING;
        return target.shape.table ? { shape: shape([[node.name, target.shape.cols.get(node.name) ?? cell()]], true) } : got;
    }
    const resolves = (name: string, scope: Scope): boolean => {
        for (let s: Scope | undefined = scope; s; s = s.outer) if (s.alias === name || s.names?.has(name) || (s.row && !s.alias && s.row.cols.has(name))) return true;
        return false;
    };
    function join(l: Value, r: Value) {
        if (!now || !place || !l.from || !r.from || l.from.size > 3 || r.from.size > 3) return;
        for (const x of l.from) for (const y of r.from) {
            if (x === y) continue;
            const [a, b] = [x, y].sort();
            const key = `${a}\n${b}`;
            if (!out.joins.has(key)) out.joins.set(key, { a, b, places: new Set() });
            out.joins.get(key)!.places.add(place.id);
        }
    }
    function look(node: Node, scope: Scope): Value {
        switch (node.k) {
            case 'id': return identifier(node, scope);
            case 'member': return member(node, scope);
            case 'at': { const list = known.get(node.table) ?? world.get(node.table)?.shape; return (list && column(list, node.field, node)) ?? NOTHING; }
            case 'record': return { shape: shape(node.fields.map(f => { const v = look(f.value, scope); return [f.key, cell(v.from, v.shape)] as [string, Cell]; })) };
            case 'table': {
                let made: Shape | undefined;
                for (const item of node.items) { const v = look(item, scope); const s = v.shape ? asTable(v.shape) : shape([['Value', cell(v.from)]], true); made = made ? merge(made, s) : s; }
                return { shape: made ?? shape([['Value', cell()]], true) };
            }
            case 'istr': {
                for (const inner of node.v.matchAll(/\{([^{}]*)\}/g)) {
                    let ast: Node; try { ast = parseFormula(inner[1]); } catch { continue; }
                    const had = place; // a name in here has no place of its own
                    const v = withoutPlaces(ast); look(v, scope); place = had;
                }
                return NOTHING;
            }
            case 'unary': look(node.e, scope); return NOTHING;
            case 'binary': {
                const l = look(node.l, scope), r = look(node.r, scope);
                if (node.op === '=') join(l, r);
                return NOTHING;
            }
            case 'seq': { let last: Value = NOTHING; for (const item of node.items) last = look(item, scope); return last; }
            case 'mcall': {
                const owner = node.obj.k === 'id' ? node.obj.v : null;
                const values = node.args.map(a => look(a, scope));
                void values;
                if (owner && !resolves(owner, scope) && !world.has(owner)) { now?.calls.push({ name: owner, operation: node.name }); return { shape: anything() }; }
                look(node.obj, scope);
                return NOTHING;
            }
            case 'call': return call(node, scope);
            default: return NOTHING;
        }
    }
    const withoutPlaces = (n: any): any => (Array.isArray(n) ? n.map(withoutPlaces) : n && typeof n === 'object' ? Object.fromEntries(Object.entries(n).filter(([k]) => k !== 's' && k !== 'e').map(([k, v]) => [k, withoutPlaces(v)])) : n);

    /** The table a writing function is given: a list or a collection, by name. */
    const target = (node: Node | undefined): { list?: string; name: string } | null => {
        if (node?.k !== 'id') return null;
        if (known.has(node.v)) return { list: node.v, name: node.v };
        return { name: node.v };
    };
    /** What a save gives a list: checks and notes the columns. */
    const save = (list: string, way: WriteWay, given: Node, value: Value) => {
        const columns = known.get(list)!.cols;
        if (!value.shape) { noteWrite(list, way, [], true); return; }
        noteWrite(list, way, [...value.shape.cols.keys()].filter(name => columns.has(name)), value.shape.open);
        const literal = given.k === 'record' ? given.fields : null;
        for (const [name, c] of value.shape.cols) {
            if (!columns.has(name)) { if (!value.shape.open && (literal || !value.shape.list)) lacks(list, name, true); continue; }
            const own = originOf(list, name), field = literal?.find(f => f.key === name);
            if (field) occurs(new Set([own]), field);
            else if (!c.named.has(own)) unsure(own);
        }
    };
    /** Rows put in a collection. A name written right there is a name of the collection's columns. */
    const collect = (name: string, given: Node, value: Value) => {
        const made = value.shape ? asTable(value.shape) : shape([['Value', cell(value.from)]], true);
        const had = world.get(name)?.shape;
        if (given.k === 'record' && had) for (const f of given.fields) { const c = had.cols.get(f.key); if (c) occurs(c.named, f); }
        if (given.k === 'record' && had) { // the same names, and they change along
            const cols = new Map(made.cols);
            for (const [key, c] of cols) { const old = had.cols.get(key); if (old?.named.size) cols.set(key, { ...c, named: old.named }); }
            made.cols = cols;
        }
        learn(name, { shape: made });
    };

    function call(node: Extract<Node, { k: 'call' }>, scope: Scope): Value {
        const fn = node.name.toLowerCase(), args = node.args, raw = node.rawArgs;
        const own = functions[node.name];
        if (own) { args.forEach(a => look(a, scope)); return NOTHING; }
        const named = (value: Value, arg: Node | undefined) => { // a column given as a text or a name: SortByColumns(t, "Title")
            const name = text(arg);
            if (!name || !value.shape || !arg) return;
            const c = value.shape.cols.get(name);
            if (c || (value.shape.list && arg.k === 'str')) column(value.shape, name, arg as { s?: number; e?: number }, arg.k === 'str' ? '"' : '');
        };
        switch (fn) {
            case 'set': { const name = text(args[0]); const v = args[1] ? look(args[1], scope) : NOTHING; if (name) learn(name, v.shape || v.from?.size ? v : world.get(name) ?? NOTHING); return NOTHING; }
            case 'updatecontext': case 'navigate': {
                const ctx = fn === 'navigate' ? args[2] : args[0];
                if (fn === 'navigate') { const screen = args[0]?.k === 'id' ? args[0].v : null; if (screen && app.screens?.[screen]) now?.navigates.add(screen); else if (args[0]) { look(args[0], scope); for (const name of namesIn(args[0])) if (app.screens?.[name]) now?.navigates.add(name); } }
                if (ctx?.k === 'record') for (const f of ctx.fields) learn(f.key, look(f.value, scope));
                return NOTHING;
            }
            case 'select': { const name = text(args[0]); if (name && controls.has(name)) now?.selects.add(name); return NOTHING; }
            case 'collect': case 'clearcollect': {
                const to = target(args[0]);
                if (!to) { args.slice(1).forEach(a => look(a, scope)); return NOTHING; }
                if (!to.list) collections.add(to.name);
                if (to.list && fn === 'clearcollect') noteWrite(to.list, 'deletes', []);
                for (const a of args.slice(1)) { const v = look(a, scope); if (to.list) save(to.list, 'creates', a, v); else collect(to.name, a, v); }
                return { shape: known.get(to.name) ?? world.get(to.name)?.shape ?? anything(true) };
            }
            case 'clear': { const to = target(args[0]); if (to?.list) noteWrite(to.list, 'deletes', []); else if (to) { collections.add(to.name); now?.sets.add(to.name); } return NOTHING; }
            case 'defaults': { const to = target(args[0]); return to?.list ? { shape: asRow(known.get(to.list)!) } : NOTHING; }
            case 'patch': {
                const to = target(args[0]);
                if (to?.list) {
                    const made = args[1]?.k === 'call' && args[1].name.toLowerCase() === 'defaults';
                    const base = args[1] && args.length > 2 ? look(args[1], scope) : NOTHING;
                    const changes = args.length > 2 ? args.slice(2) : args.slice(1);
                    for (const a of changes) save(to.list, made ? 'creates' : base.shape ? 'updates' : 'saves', a, look(a, scope));
                    return { shape: asRow(known.get(to.list)!) };
                }
                const had = to && (world.get(to.name)?.shape ?? (collections.has(to.name) ? anything(true) : undefined));
                if (to && had?.table) {
                    if (args[1]) look(args[1], scope);
                    for (const a of args.slice(2)) collect(to.name, a, look(a, scope));
                    return { shape: asRow(world.get(to.name)?.shape ?? had) };
                }
                if (to && now && !world.has(to.name) && !collections.has(to.name) && !resolves(to.name, scope) && args.length > 2) noteUnknown(to.name);
                return args.map(a => look(a, scope)).reduce(both, NOTHING);
            }
            case 'remove': case 'removeif': case 'updateif': case 'update': {
                const to = target(args[0]);
                const table = to ? look(args[0], scope).shape : undefined;
                const inside = fn.endsWith('if') ? inScope(scope, table, raw[0]?.alias) : scope;
                args.slice(1).forEach((a, i) => {
                    const v = look(a, inside);
                    if (fn.startsWith('update') && i % 2 === 1 && to) { if (to.list) save(to.list, 'updates', a, v); else collect(to.name, a, v); }
                });
                if (to?.list && fn.startsWith('remove')) noteWrite(to.list, 'deletes', []);
                else if (to && !to.list) now?.sets.add(to.name);
                return NOTHING;
            }
            case 'submitform': { const name = text(args[0]); const form = name && controls.get(name); const list = form && typeof form.DataSource === 'string' ? form.DataSource.replace(/^=/, '').trim().replace(/^'|'$/g, '') : ''; if (known.has(list)) noteWrite(list, 'saves', cardsOf(form)); return NOTHING; }
            case 'if': case 'iferror': case 'switch': case 'coalesce': case 'ifs': {
                const values = args.map(a => look(a, scope));
                const branches = fn === 'coalesce' || fn === 'iferror' ? values : fn === 'if' ? values.filter((_, i) => i % 2 === 1 || i === values.length - 1) : values.slice(1).filter((_, i, all) => i % 2 === 1 || i === all.length - 1);
                return branches.reduce(both, NOTHING);
            }
            case 'with': { const row = look(args[0], scope); return args[1] ? look(args[1], inScope(scope, row.shape ?? anything(), raw[0]?.alias)) : NOTHING; }
            case 'split': case 'matchall': args.forEach(a => look(a, scope)); return { shape: fn === 'split' ? shape([['Value', cell()], ['Result', cell()]], true) : anything(true) };
            case 'match': args.forEach(a => look(a, scope)); return { shape: anything() };
            case 'sequence': args.forEach(a => look(a, scope)); return { shape: shape([['Value', cell()]], true) };
            case 'parsejson': args.forEach(a => look(a, scope)); return { shape: anything() };
            case 'table': return { shape: args.map(a => look(a, scope)).reduce<Shape | undefined>((sum, v) => (v.shape ? (sum ? merge(sum, asTable(v.shape)) : asTable(v.shape)) : sum), undefined) ?? anything(true) };
            case 'choices': args.forEach(a => look(a, scope)); return { shape: shape([['Value', cell()], ['Id', cell()]], true, true) };
        }
        if (!args.length) return NOTHING;
        const first = look(args[0], scope), table = first.shape;
        const inside = SCOPED.has(fn) && (table || raw[0]?.alias) ? inScope(scope, table ?? anything(), raw[0]?.alias) : scope;
        const rest = (from = 1) => args.slice(from).map(a => look(a, inside));
        switch (fn) {
            case 'forall': { const v = args[1] ? look(args[1], inside) : NOTHING; return { shape: v.shape ? asTable(v.shape) : shape([['Value', cell(v.from)]], true) }; }
            case 'distinct': { const v = args[1] ? look(args[1], inside) : NOTHING; return { shape: shape([['Value', cell(v.from)], ['Result', cell(v.from)]], true) }; }
            case 'addcolumns': {
                const cols = new Map(table?.cols ?? []);
                for (let i = 1; i + 1 < args.length; i += 2) { const name = text(args[i]); const v = look(args[i + 1], inside); if (name) cols.set(name, cell(v.from, v.shape)); }
                return { shape: { cols, open: table?.open ?? true, table: true } };
            }
            case 'dropcolumns': case 'showcolumns': {
                const names = args.slice(1).map(a => { named(first, a); return text(a); });
                if (!table) return { shape: anything(true) };
                return { shape: { cols: new Map([...table.cols].filter(([name]) => names.includes(name) === (fn === 'showcolumns'))), open: table.open, table: true } };
            }
            case 'renamecolumns': {
                const cols = new Map(table?.cols ?? []);
                for (let i = 1; i + 1 < args.length; i += 2) { const a = text(args[i]), b = text(args[i + 1]); named(first, args[i]); const c = a ? cols.get(a) : undefined; if (a && b) { cols.delete(a); cols.set(b, cell(c?.from, c?.value)); } }
                return { shape: { cols, open: table?.open ?? true, table: true } };
            }
            case 'groupby': {
                const names = args.slice(1).map(a => text(a)), into = names.pop();
                args.slice(1, -1).forEach(a => named(first, a));
                if (!table || !into) return { shape: anything(true) };
                return { shape: { cols: new Map([...[...table.cols].filter(([name]) => names.includes(name)), [into, cell(undefined, asTable({ ...table, list: undefined }))]]), open: table.open, table: true } };
            }
            case 'ungroup': return { shape: anything(true) };
            case 'sortbycolumns': case 'search': args.slice(1).forEach((a, i) => { if (a.k === 'str' && (fn === 'search' ? i > 0 : i % 2 === 0)) named(first, a); else look(a, scope); }); return { shape: table && asTable(table) };
        }
        if (WHOLE.has(fn)) { rest(); return { shape: table && asTable(table) }; }
        if (ONE.has(fn)) { const v = rest(); if (fn === 'lookup' && args.length > 2) return v[1]; return table ? { shape: asRow(table) } : NOTHING; }
        rest();
        return SAME.has(fn) ? { from: first.from } : NOTHING;
    }
    const noteUnknown = (name: string) => { if (!place) return; if (!out.unknownTables.has(name)) out.unknownTables.set(name, new Set()); out.unknownTables.get(name)!.add(place.id); };
    const namesIn = (n: any): string[] => (n && typeof n === 'object' ? (n.k === 'id' ? [n.v] : Object.entries(n).filter(([k]) => k !== 'rawArgs').flatMap(([, v]) => (Array.isArray(v) ? v.flatMap(namesIn) : namesIn(v)))) : []);
    const cardsOf = (form: any): string[] => (form?._Children ?? []).flatMap((c: any) => { const f = typeof c.DataField === 'string' ? /^="(.*)"$/.exec(c.DataField.trim()) : null; return [...(f ? [f[1]] : []), ...cardsOf(c)]; });

    /** Names that are given as text in a property of a control. */
    const inProperty = (item: Item) => {
        const { property, control, type } = item.place;
        const names = item.ast.k === 'str' ? [item.ast] : item.ast.k === 'table' ? item.ast.items.filter(n => n.k === 'str') : [];
        if (!names.length) return;
        const row = property === 'DataField' && /card/.test(type) ? item.row() : (property === 'Value' && /dropdown|listbox|radio/.test(type)) || property === 'SearchFields' || property === 'DisplayFields' ? rowOf.get(control)?.() : undefined;
        if (row) for (const n of names) if (n.k === 'str') column(row, n.v, n, '"');
    };

    // ---- first the shapes, in rounds until nothing new is learned, then what each formula does
    const makes = items.filter(i => isBehavior(i.place.property) || i.node?.named || /\b(Set|Collect|ClearCollect|UpdateContext|Navigate)\s*\(/.test(i.place.text));
    const run = (item: Item) => {
        const names = item.node?.params ? new Map<string, Value>(item.node.params.map((p: string) => [p, { shape: anything() }])) : undefined;
        const v = evaluate(item.ast, names ? { names } : {}, item.row);
        if (item.node?.named) learn(item.node.named, v);
    };
    let had = -1;
    for (let round = 0; round < 12; round++) {
        for (const item of makes) run(item);
        memo.clear();
        let sum = world.size + collections.size;
        for (const v of world.values()) sum += weight(v.shape) + (v.from?.size ?? 0);
        if (sum === had) break;
        had = sum;
    }
    for (const item of items) {
        place = item.place;
        now = { place, reads: new Map(), direct: new Set(), writes: [], selects: new Set(), navigates: new Set(), sets: new Set(), uses: new Set(), calls: [] };
        const facts = now;
        inProperty(item);
        run(item);
        now = null;
        if (facts.reads.size || facts.writes.length || facts.selects.size || facts.navigates.size || facts.sets.size || facts.uses.size || facts.calls.length) out.formulas.push(facts);
    }
    return out;
}
