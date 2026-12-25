import React from 'react';
import type { Go, PanelHost } from './ProjectPanel';
import { affects, type Chain } from '../../project/chain';
import type { Problem, Ref } from '../../project/project';

export const ConnectionsTab: React.FC<{ host: PanelHost; go: Go; shown: Ref | null; back?: () => void; picking: boolean; setPicking: (on: boolean) => void }> = ({ host, go, shown, back, picking, setPicking }) => {
    const { project } = host;
    const [find, setFind] = React.useState('');
    const all = React.useMemo(() => {
        const out: { text: string; kind: string; ref: Ref }[] = [], seen = new Set<string>();
        for (const f of project.flows) out.push({ text: f.name, kind: 'flow', ref: { kind: 'flow', flow: f.id } });
        for (const l of project.lists) { out.push({ text: l.name, kind: 'list', ref: { kind: 'list', list: l.name } }); for (const c of l.columns) out.push({ text: `${l.name}.${c.name}`, kind: 'column', ref: { kind: 'column', list: l.name, column: c.name } }); }
        for (const f of project.app.formulas) { const id = `${f.place.screen}/${f.place.control}`; if (f.place.screen !== 'App' && !seen.has(id)) { seen.add(id); out.push({ text: f.place.control, kind: f.place.screen, ref: { kind: 'control', screen: f.place.screen, control: f.place.control } }); } }
        for (const n of new Set(project.app.formulas.flatMap(f => [...f.sets]))) out.push({ text: n, kind: 'variable or collection', ref: { kind: 'store', name: n } });
        return out;
    }, [project]);
    const what = React.useMemo(() => (shown ? affects(project, shown) : null), [project, shown]);
    const text = find.trim().toLowerCase(), hits = text ? all.filter(a => a.text.toLowerCase().includes(text)).sort((a, b) => a.text.length - b.text.length).slice(0, 30) : [];
    return (
        <>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="field" type="search" aria-label="Find a button, list, column or flow" placeholder="Find a button, list, column or flow" value={find} onChange={e => setFind(e.target.value)} />
                <button className={`btn ${picking ? 'main' : ''}`} aria-pressed={picking} onClick={() => setPicking(!picking)}>{picking ? 'Click it in the app' : 'Pick in the app'}</button>
            </div>
            {text ? (
                <ul className="items">{hits.map((h, i) => <li key={i}><button className="pick" onClick={() => { go(h.ref); setFind(''); }}><b>{h.text}</b> <span className="dim small">{h.kind}</span></button></li>)}{!hits.length && <li className="dim" style={{ padding: 8 }}>Nothing has {find.trim()} in its name.</li>}</ul>
            ) : what && shown ? (
                <div style={{ marginTop: 14 }}>
                    {back && <p><button className="link" onClick={back}>Back</button></p>}
                    <h3>{what.title}</h3>
                    <div className="row small">
                        {shown.kind === 'control' && <button className="link" onClick={() => host.showControl(shown.screen, shown.control)}>Show it in the app</button>}
                        {(shown.kind === 'list' || shown.kind === 'column') && <button className="link" onClick={() => go(shown, 'data')}>Open its columns and rows</button>}
                        {shown.kind === 'flow' && <button className="link" onClick={() => go(shown, 'flows')}>Open its steps</button>}
                    </div>
                    {!what.groups.length && <p className="dim" style={{ marginTop: 10 }}>It reads and writes no list, and starts no flow.</p>}
                    {what.groups.map(g => <section key={g.title}><h4>{g.title}</h4><Chains chains={g.chains} go={go} top /></section>)}
                </div>
            ) : (
                <p className="dim" style={{ marginTop: 14 }}>Choose a button, a list, a column or a flow to see what follows from it: what a button saves, which flow picks that up, and what it sends.</p>
            )}
        </>
    );
};

const Chains: React.FC<{ chains: Chain[]; go: Go; top?: boolean }> = ({ chains, go, top }) => {
    const [most, setMost] = React.useState(12);
    return (
        <ul className={top ? 'chain' : undefined}>
            {chains.slice(0, most).map((c, i) => {
                const long = c.next.length > 0 && c.kind === 'more';
                const head = <>{c.ref ? <button className="link" onClick={() => go(c.ref!)}>{c.text}</button> : <span className={c.kind === 'send' ? 'warn' : undefined}>{c.text}</span>}{c.detail && <span className="dim small"> {c.kind === 'list' ? c.detail : `(${c.detail})`}</span>}</>;
                return <li key={i}>{long ? <details open={c.next.length < 6}><summary>{head}</summary><Chains chains={c.next} go={go} /></details> : <>{head}{c.next.length > 0 && <Chains chains={c.next} go={go} />}</>}</li>;
            })}
            {chains.length > most && <li><button className="link" onClick={() => setMost(m => m + 100)}>{chains.length - most} more</button></li>}
        </ul>
    );
};

const KINDS: Record<string, string> = { unused: 'Used by nothing', unread: 'Filled in but not read', unwritten: 'Read but filled in by nothing', outside: 'Not in the package', file: 'Files' };
export const ProblemsTab: React.FC<{ host: PanelHost; go: Go }> = ({ host, go }) => {
    const { problems } = host.project, wrong = problems.filter(p => p.level === 'wrong'), notes = problems.filter(p => p.level === 'note');
    const one = (p: Problem, i: number) => <li key={i} style={{ padding: '7px 0', overflowWrap: 'anywhere' }}>{p.text} {p.where && <button className="link small" onClick={() => go(p.where!)}>Look</button>}</li>;
    return (
        <>
            {wrong.length ? <><h3 className="flag">{wrong.length} thing{wrong.length === 1 ? ' does' : 's do'} not fit together</h3><ul className="items">{wrong.map(one)}</ul></> : <h3 className="good">The app, the lists and the flows fit together</h3>}
            <p className="dim small" style={{ marginTop: 8 }}>Checked: every column a formula or a flow names is in its list, every list a flow names is in the project, new rows have what is required, and the sample data has the same columns as the lists.</p>
            {Object.entries(KINDS).map(([kind, title]) => { const own = notes.filter(n => n.kind === kind); return own.length ? <details key={kind} open={own.length < 8}><summary>{title} <span className="dim">{own.length}</span></summary><ul className="items">{own.map(one)}</ul></details> : null; })}
        </>
    );
};
