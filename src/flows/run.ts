/**
 * Runs a flow of the project on the rows the app has now, in the simulator, and says what it did: every step, the rows
 * that changed, and the messages it would send. Nothing leaves the browser, and no message is sent.
 */
import { FakeSharePoint, runFlow, type ListDefinition } from './flow-sim-core.mjs';
import type { FlowInfo } from '../project/flowRead';
import type { ListInfo, Project } from '../project/project';

export type Row = Record<string, unknown>;
export interface RowChange { list: string; id: unknown; what: 'new' | 'changed' | 'gone'; title: string; columns: { name: string; before: unknown; after: unknown }[] }
export interface StepResult { ran: number; failed: number; skipped: number; message: string }
export interface FlowRun {
    started: boolean;
    status: string;
    message: string;
    steps: Map<string, StepResult>;
    changes: RowChange[];
    emails: { to: string; subject: string; body: string }[];
    files: { path: string; content: string }[];
    /** Rows of every list that changed, as they are now. */
    rows: Record<string, Row[]>;
    /** Other flows that a new or changed row would start. */
    starts: { flow: FlowInfo; id: unknown }[];
}
export interface FlowStart { row?: Row; file?: { name: string; text: string }; inputs?: Record<string, string>; now: string }

const guess = (rows: Row[], name: string): string => { const v = rows.map(r => r[name]).find(x => x !== null && x !== undefined); return typeof v === 'number' ? 'Number' : typeof v === 'boolean' ? 'Boolean' : v instanceof Date ? 'DateTime' : 'Text'; };
/** Rows as a list gives them: dates as text, every column there. */
const flat = (row: Row, names: string[]): Row => {
    const out: Row = {};
    for (const name of names) if (!(name in row)) out[name] = null;
    for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? (Number.isNaN(v.getTime()) ? null : `${v.toISOString().slice(0, 19)}Z`) : v === undefined ? null : typeof v === 'object' && v !== null ? structuredClone(v) : v;
    return out;
};

function tenant(lists: ListInfo[], rows: (list: string) => Row[]): FakeSharePoint {
    const definitions = new Map<string, ListDefinition>();
    for (const l of lists) {
        const own = rows(l.name), columns = l.columns.map(c => ({ internalName: c.name, type: c.type || 'Note', powerFxType: c.fxType || guess(own, c.name), required: c.required }));
        if (!columns.some(c => c.internalName === 'Title')) columns.unshift({ internalName: 'Title', type: 'Text', powerFxType: 'Text', required: false });
        definitions.set(l.name, { list: { title: l.name }, columns, byName: new Map(columns.map(c => [c.internalName, c])) });
    }
    const sharepoint = new FakeSharePoint(definitions);
    for (const l of lists) {
        const names = [...definitions.get(l.name)!.byName.keys()];
        const own = rows(l.name).map((r, i) => ({ ID: r.ID ?? i + 1, ...flat(r, names) }) as Row);
        sharepoint.lists.set(l.name, { rows: own, nextId: Math.max(0, ...own.map(r => Number(r.ID) || 0)) + 1 });
    }
    return sharepoint;
}
const triggerOf = (flow: FlowInfo, start: FlowStart, sharepoint: FakeSharePoint): unknown => {
    if (flow.trigger.kind === 'file') return sharepoint.dropFile(start.file?.name ?? 'file.json', start.file?.text ?? '', `/${(flow.trigger.folder ?? 'Files').replace(/\s+/g, '')}`);
    if (flow.trigger.kind === 'row') return { body: start.row ?? {} };
    if (flow.trigger.kind === 'app' || flow.trigger.kind === 'button') return { headers: {}, body: { ...start.inputs } };
    return {};
};

export function runOnRows(project: Project, flow: FlowInfo, start: FlowStart, rows: (list: string) => Row[]): FlowRun {
    const sharepoint = tenant(project.lists, rows), steps = new Map<string, StepResult>();
    const given = start.row && { ...start, row: flat(start.row, []) };
    const trigger = triggerOf(flow, given ?? start, sharepoint);
    const before = new Map([...sharepoint.lists].map(([name, l]) => [name, new Map(l.rows.map(r => [r.ID, JSON.stringify(r)]))]));
    const files = new Set(sharepoint.files.keys());
    let result;
    try {
        result = runFlow(flow.flow, {
            trigger, sharepoint, now: start.now,
            onStep: s => {
                const had = steps.get(s.name) ?? { ran: 0, failed: 0, skipped: 0, message: '' };
                if (s.status === 'Skipped') had.skipped++; else if (s.status === 'Failed') { had.failed++; had.message ||= s.message ?? ''; } else had.ran++;
                steps.set(s.name, had);
            },
        });
    } catch (e) { result = { triggered: true, status: 'Failed', message: e instanceof Error ? e.message : String(e) }; }

    const changes: RowChange[] = [], now: Record<string, Row[]> = {};
    for (const [list, l] of sharepoint.lists) {
        const had = before.get(list)!, seen = new Set<unknown>();
        const own: RowChange[] = [];
        for (const r of l.rows) {
            seen.add(r.ID);
            const was = had.get(r.ID), title = String(r.Title ?? '');
            if (was === undefined) own.push({ list, id: r.ID, what: 'new', title, columns: Object.entries(r).filter(([k, v]) => k !== 'ID' && v !== null && v !== '').map(([name, after]) => ({ name, before: null, after })) });
            else if (was !== JSON.stringify(r)) { const old = JSON.parse(was) as Row; own.push({ list, id: r.ID, what: 'changed', title, columns: Object.keys(r).filter(k => JSON.stringify(old[k] ?? null) !== JSON.stringify(r[k] ?? null)).map(name => ({ name, before: old[name] ?? null, after: r[name] ?? null })) }); }
        }
        for (const [id, was] of had) if (!seen.has(id)) own.push({ list, id, what: 'gone', title: String((JSON.parse(was) as Row).Title ?? ''), columns: [] });
        if (own.length) { changes.push(...own); now[list] = l.rows; }
    }
    return {
        started: result.triggered, status: result.triggered ? result.status : 'Not started', message: result.message, steps, changes,
        emails: sharepoint.outbox, files: [...sharepoint.files].filter(([id]) => !files.has(id)).map(([, f]) => ({ path: f.path, content: f.content })), rows: now,
        starts: startedBy(project, changes, now, flow, start.now),
    };
}

/** Which flows a changed row would start: the trigger names the list, and its conditions hold for the row. */
export function startedBy(project: Project, changes: RowChange[], rows: Record<string, Row[]>, but: FlowInfo | null, now: string): FlowRun['starts'] {
    const out: FlowRun['starts'] = [];
    for (const flow of project.flows) if (flow !== but && flow.trigger.kind === 'row' && flow.trigger.list) for (const c of changes) {
        if (c.list !== flow.trigger.list || c.what === 'gone' || (flow.trigger.on === 'new' && c.what !== 'new')) continue;
        const row = rows[c.list]?.find(r => r.ID === c.id);
        if (row && wouldStart(flow, row, now)) out.push({ flow, id: c.id });
    }
    return out;
}
/** Whether the conditions of the trigger hold for a row. The flow's steps do not run. */
export function wouldStart(flow: FlowInfo, row: Row, now: string): boolean {
    try { return runFlow({ definition: { ...flow.flow.definition, actions: {} } }, { trigger: { body: flat(row, []) }, sharepoint: tenant([], () => []), now }).triggered; } catch { return true; }
}
