/**
 * What a value of a formula or a flow expression can hold, as far as the project view needs to know: which columns a
 * row has, and which column of which list each of them is a copy of. Nothing is run here; both branches of an If count.
 */

/** "List\tColumn". A tab cannot be in either name. */
export type Origin = string;
export const originOf = (list: string, column: string): Origin => `${list}\t${column}`;
export const partsOf = (origin: Origin): [string, string] => origin.split('\t') as [string, string];

export interface Cell {
    /** The list columns this is a copy of. */
    from: Set<Origin>;
    /** The list columns whose name this column has, because whole rows were passed on. */
    named: Set<Origin>;
    /** Rows with this column were also made somewhere else, under a name written there. */
    mixed?: boolean;
    value?: Shape;
}

export interface Shape {
    cols: Map<string, Cell>;
    /** There may be more columns than these. */
    open: boolean;
    table: boolean;
    /** Rows as this list gives them. */
    list?: string;
}

const NONE: ReadonlySet<Origin> = new Set();
export const union = <T,>(a: ReadonlySet<T>, b: ReadonlySet<T>): Set<T> => (b.size ? new Set([...a, ...b]) : new Set(a));
export const cell = (from: ReadonlySet<Origin> = NONE, value?: Shape): Cell => ({ from: new Set(from), named: new Set(), ...(value ? { value } : {}) });
export const shape = (cols: Iterable<[string, Cell]> = [], table = false, open = false): Shape => ({ cols: new Map(cols), open, table });
export const anything = (table = false): Shape => shape([], table, true);
export const asRow = (s: Shape): Shape => (s.table ? { ...s, table: false } : s);
export const asTable = (s: Shape): Shape => (s.table ? s : { ...s, table: true });

const MAX_DEPTH = 3;
const mergeCells = (a: Cell, b: Cell, depth: number): Cell => {
    const value = a.value && b.value ? merge(a.value, b.value, depth + 1) : a.value ?? b.value;
    return { from: union(a.from, b.from), named: union(a.named, b.named), mixed: a.mixed || b.mixed || (a.named.size > 0) !== (b.named.size > 0), ...(value && depth < MAX_DEPTH ? { value } : {}) };
};
export function merge(a: Shape, b: Shape, depth = 0): Shape {
    if (a === b) return a;
    const cols = new Map(a.cols);
    for (const [name, c] of b.cols) { const had = cols.get(name); cols.set(name, had ? mergeCells(had, c, depth) : c); }
    return { cols, open: a.open || b.open, table: a.table || b.table, ...(a.list && a.list === b.list ? { list: a.list } : {}) };
}
/** Grows whenever a shape learns something, so that working in rounds knows when to stop. */
export const weight = (s: Shape | undefined, depth = 0): number => {
    if (!s || depth > MAX_DEPTH) return 0;
    let n = 1 + (s.open ? 1 : 0);
    for (const c of s.cols.values()) n += 1 + c.from.size + c.named.size + (c.mixed ? 1 : 0) + weight(c.value, depth + 1);
    return n;
};

/** The columns every SharePoint list has without being asked. */
export const SYSTEM_COLUMNS = new Set(['ID', 'Id', 'Title', 'Created', 'Modified', 'Author', 'Editor', 'Created By', 'Modified By', 'Attachments', 'ContentType', 'Content type', 'Name', 'GUID', 'ComplianceAssetId', 'Version', 'OData__UIVersionString']);
export const isSystemColumn = (name: string): boolean => SYSTEM_COLUMNS.has(name) || /^[{@]/.test(name);

export function shapeOfList(list: string, columns: Iterable<string>): Shape {
    const cols = new Map<string, Cell>();
    for (const name of columns) { const from = new Set([originOf(list, name)]); cols.set(name, { from, named: from }); }
    return { cols, open: false, table: true, list };
}
