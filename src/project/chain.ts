/**
 * What follows from something: press this button and which other formulas run, which lists it writes, which flows pick
 * that up, and what they send. And the other way round: where what it shows comes from.
 */
import type { FormulaFacts, WriteWay } from './formulas';
import { plain, type FlowInfo } from './flowRead';
import { usageOf, type Project, type Ref } from './project';
import { isBehavior } from '../utils/behavior';

export interface Chain { text: string; detail?: string; ref?: Ref; kind: 'formula' | 'list' | 'flow' | 'send' | 'more'; next: Chain[] }

const WAYS: Record<WriteWay, string> = { creates: 'adds rows to', updates: 'changes rows in', saves: 'saves to', deletes: 'deletes rows from' };
export const wayText = (way: WriteWay) => WAYS[way];
export const some = (columns: Iterable<string>, most = 8) => { const all = [...columns]; return all.length > most ? `${all.slice(0, most).join(', ')} and ${all.length - most} more` : all.join(', '); };
const controlRef = (f: FormulaFacts): Ref => ({ kind: 'control', screen: f.place.screen, control: f.place.control });
const isEvent = (f: FormulaFacts) => isBehavior(f.place.property);

/** The flow a formula calls with Name.Run(). */
export const calledFlow = (p: Project, name: string): FlowInfo | undefined => { const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ''); return p.flows.find(f => bare(f.name) === bare(name)); };

/** What a flow does with lists and messages, and which flows go on from there. */
export function flowEffects(p: Project, flow: FlowInfo, seen = new Set<string>()): Chain[] {
    seen.add(flow.id);
    const out: Chain[] = [];
    for (const [list, writes] of group(flow.writes, w => w.list)) out.push(listEffect(p, list, group(writes, w => w.way).map(([way, w]) => [way as WriteWay, new Set(w.flatMap(x => [...x.columns]))]), seen));
    for (const s of flow.sends) out.push({ kind: 'send', text: s.says, detail: `step ${plain(s.step)}`, next: [] });
    return out;
}
const group = <T,>(items: T[], by: (item: T) => string): [string, T[]][] => { const all = new Map<string, T[]>(); for (const i of items) all.set(by(i), [...(all.get(by(i)) ?? []), i]); return [...all]; };

/** A list that is written: the flows that its rows start, and those that read them later. */
function listEffect(p: Project, list: string, ways: [WriteWay, Set<string>][], seen: Set<string>): Chain {
    const next: Chain[] = [];
    for (const flow of p.flows) {
        const starts = flow.trigger.list === list && ways.some(([way]) => way !== 'deletes'), reads = flow.reads.has(list);
        if ((!starts && !reads) || seen.has(flow.id)) continue;
        const chain: Chain = { kind: 'flow', text: `${starts ? 'starts the flow' : 'is read by the flow'} ${flow.name}`, detail: starts ? flow.trigger.conditions.length ? 'if its conditions hold' : undefined : flow.trigger.says, ref: { kind: 'flow', flow: flow.id }, next: [] };
        if (seen.size < 6) chain.next = flowEffects(p, flow, new Set([...seen, flow.id]));
        next.push(chain);
    }
    return { kind: 'list', text: `${ways.map(([way]) => WAYS[way]).join(' and ')} ${list}`, detail: some(new Set(ways.flatMap(([, c]) => [...c]))), ref: { kind: 'list', list }, next };
}

/** What a formula does, with the formulas it starts by Select() counted as its own. */
export function formulaEffects(p: Project, first: FormulaFacts): Chain[] {
    const all = [first], out: Chain[] = [];
    for (const f of all) for (const name of f.selects) for (const g of p.app.formulas) if (g.place.control === name && g.place.property === 'OnSelect' && !all.includes(g)) all.push(g);
    if (all.length > 1) out.push({ kind: 'more', text: `also runs ${all.slice(1).map(f => f.place.control).join(', ')}`, next: [] });
    const writes = all.flatMap(f => f.writes);
    for (const [list, own] of group(writes, w => w.list)) out.push(listEffect(p, list, group(own, w => w.way).map(([way, w]) => [way as WriteWay, new Set(w.flatMap(x => [...x.columns]))]), new Set()));
    for (const f of all) for (const c of f.calls) {
        const flow = c.operation === 'Run' ? calledFlow(p, c.name) : undefined;
        if (flow) out.push({ kind: 'flow', text: `runs the flow ${flow.name}`, ref: { kind: 'flow', flow: flow.id }, next: flowEffects(p, flow) });
        else if (/send|post|create/i.test(c.operation)) out.push({ kind: 'send', text: `calls ${c.name}.${c.operation}`, next: [] });
    }
    const to = new Set(all.flatMap(f => [...f.navigates]));
    if (to.size) out.push({ kind: 'more', text: `opens ${[...to].join(' or ')}`, next: [] });
    // It changes nothing itself but gets something ready: what can be pressed next.
    const sets = new Set(all.flatMap(f => [...f.sets]));
    if (sets.size && !writes.length) {
        const later = p.app.formulas.filter(g => isEvent(g) && !all.includes(g) && [...g.uses].some(u => sets.has(u)) && (g.writes.length || [...g.selects].some(n => p.app.formulas.some(h => h.place.control === n && h.writes.length))));
        const near = later.filter(g => g.place.screen === first.place.screen);
        if (near.length) out.push({ kind: 'more', text: `sets ${some(sets, 4)}, which ${near.length === 1 ? 'this button uses' : 'these use'} when it saves`, next: near.slice(0, 8).map(g => ({ kind: 'formula', text: g.place.id, ref: controlRef(g), next: [] })) });
    }
    if (sets.size) {
        const shown = p.app.formulas.filter(g => !isEvent(g) && [...g.uses].some(u => sets.has(u)));
        if (shown.length) out.push({ kind: 'more', text: `changes what ${shown.length} formula${shown.length === 1 ? '' : 's'} on ${some(new Set(shown.map(g => g.place.screen)), 4)} give${shown.length === 1 ? 's' : ''}`, next: [] });
    }
    return out;
}

export interface Affects { title: string; groups: { title: string; chains: Chain[] }[] }

export function affects(p: Project, ref: Ref): Affects {
    if (ref.kind === 'control') {
        const own = p.app.formulas.filter(f => f.place.control === ref.control && f.place.screen === ref.screen);
        const groups = own.filter(isEvent).map(f => ({ title: f.place.property, chains: formulaEffects(p, f) })).filter(g => g.chains.length);
        const reads = new Map<string, Set<string>>();
        for (const f of own) for (const [list, columns] of f.reads) reads.set(list, new Set([...(reads.get(list) ?? []), ...columns]));
        if (reads.size) groups.push({ title: 'Reads', chains: [...reads].map(([list, columns]) => ({ kind: 'list', text: list, detail: some(columns, 14), ref: { kind: 'list', list }, next: [] })) });
        return { title: `${ref.control} on ${ref.screen}`, groups };
    }
    if (ref.kind === 'flow') {
        const flow = p.flows.find(f => f.id === ref.flow);
        if (!flow) return { title: ref.flow, groups: [] };
        const callers = p.app.formulas.filter(f => f.calls.some(c => c.operation === 'Run' && calledFlow(p, c.name) === flow));
        const sources: Chain[] = [...flow.reads].map(([list, columns]) => {
            const u = usageOf(p, list);
            const fill = [...u.apps.filter(a => a.writes.length).map(a => ({ kind: 'formula' as const, text: `filled by ${a.facts.place.id}`, ref: controlRef(a.facts), next: [] })), ...u.flows.filter(f => f.writes.length && f.flow !== flow).map(f => ({ kind: 'flow' as const, text: `filled by the flow ${f.flow.name}`, ref: { kind: 'flow' as const, flow: f.flow.id }, next: [] }))];
            return { kind: 'list', text: list, detail: some(columns, 14), ref: { kind: 'list', list }, next: fill };
        });
        return { title: `the flow ${flow.name}`, groups: [
            { title: 'Starts', chains: [{ kind: 'more', text: flow.trigger.says, next: callers.map(f => ({ kind: 'formula', text: f.place.id, ref: controlRef(f), next: [] })) }] },
            { title: 'Reads', chains: sources }, { title: 'Does', chains: flowEffects(p, flow) },
        ].filter(g => g.chains.length) as Affects['groups'] };
    }
    if (ref.kind === 'list' || ref.kind === 'column') {
        const column = ref.kind === 'column' ? ref.column : undefined, u = usageOf(p, ref.list, column);
        const own = (f: FormulaFacts, ways: WriteWay[]): Chain => ({ kind: 'formula', text: f.place.id, detail: ways.map(w => WAYS[w].split(' ')[0]).join(', ') || undefined, ref: controlRef(f), next: [] });
        const byScreen = group(u.apps.filter(a => a.reads).map(a => a.facts), f => f.place.screen);
        const same = p.links.filter(l => (l.a.list === ref.list && (!column || l.a.column === column)) || (l.b.list === ref.list && (!column || l.b.column === column)));
        return { title: column ? `${ref.list}.${column}` : ref.list, groups: [
            { title: 'Filled in by', chains: [...u.apps.filter(a => a.writes.length).map(a => own(a.facts, a.writes)), ...u.flows.filter(f => f.writes.length).map(f => ({ kind: 'flow', text: `the flow ${f.flow.name}`, detail: f.flow.trigger.says, ref: { kind: 'flow', flow: f.flow.id }, next: [] }))] },
            { title: 'Read by', chains: [...u.flows.filter(f => f.reads || f.starts).map(f => ({ kind: 'flow', text: `the flow ${f.flow.name}`, detail: f.flow.trigger.says, ref: { kind: 'flow', flow: f.flow.id }, next: column ? [] : flowEffects(p, f.flow) })), ...byScreen.map(([screen, all]) => ({ kind: 'more', text: `${screen}: ${all.length} formula${all.length === 1 ? '' : 's'}`, next: all.map(f => own(f, [])) }))] },
            { title: 'Holds the same as', chains: same.map(l => { const other = l.a.list === ref.list && (!column || l.a.column === column) ? l.b : l.a, mine = other === l.b ? l.a : l.b; return { kind: 'list', text: `${other.list}.${other.column}`, detail: column ? undefined : `from ${mine.column}`, ref: { kind: 'column', list: other.list, column: other.column }, next: [] }; }) },
        ].filter(g => g.chains.length) as Affects['groups'] };
    }
    const all = p.app.formulas;
    return { title: ref.name, groups: [
        { title: 'Set by', chains: all.filter(f => f.sets.has(ref.name)).map(f => ({ kind: 'formula' as const, text: f.place.id, ref: controlRef(f), next: [] })) },
        { title: 'Used by', chains: all.filter(f => f.uses.has(ref.name)).map(f => ({ kind: 'formula' as const, text: f.place.id, ref: controlRef(f), next: [] })) },
    ].filter(g => g.chains.length) };
}
