import React from 'react';
import type { Go, PanelHost } from './ProjectPanel';
import { linksFor, TYPE_NAMES, usageOf, type ColumnInfo, type ListInfo } from '../../project/project';
import { addColumn, asNew, changeColumn, nameProblem, removeColumn, renameColumn, type Edit, type NewColumn } from '../../project/edit';
import { gridOf, sharedStart } from '../../project/layout';
import { show } from '../../project/show';

const WRITERS: Record<string, string> = { app: 'the app', flow: 'a flow', setup: 'people, in setup or in the list' };
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export const DataTab: React.FC<{ host: PanelHost; go: Go; wide: boolean; chosen: { list: string; column?: string } | null; choose: (l: { list: string; column?: string } | null) => void }> = ({ host, go, wide, chosen, choose }) => {
    const { project } = host, list = project.lists.find(l => l.name === chosen?.list);
    const [find, setFind] = React.useState('');
    if (list) return <ListView key={list.name} host={host} go={go} list={list} column={chosen?.column} back={() => choose(null)} open={name => choose({ list: name })} />;
    if (!project.lists.length) return <p className="dim">This app has no lists or tables. Put the list definitions next to the app, or open its sources and add some.</p>;
    const text = find.trim().toLowerCase();
    const hits = text ? project.lists.flatMap(l => [...(l.name.toLowerCase().includes(text) ? [{ list: l.name } as { list: string; column?: string }] : []), ...l.columns.filter(c => c.name.toLowerCase().includes(text)).map(c => ({ list: l.name, column: c.name }))]) : null;
    return (
        <>
            <ListMap host={host} wide={wide} open={name => choose({ list: name })} />
            <p className="dim small">A line joins lists that hold the same value, such as a page id. Dashed: only the names match.</p>
            <input className="field" type="search" aria-label="Find a list or column" placeholder="Find a list or column" value={find} onChange={e => setFind(e.target.value)} />
            <ul className="items">
                {hits ? hits.slice(0, 60).map((h, i) => <li key={i}><button className="pick" onClick={() => choose(h)}>{h.column ? <><span className="dim">{h.list}.</span><b>{h.column}</b></> : <b>{h.list}</b>}</button></li>)
                    : project.lists.map(l => (
                        <li key={l.name}><button className="pick" onClick={() => choose({ list: l.name })}><b>{l.name}</b> <span className="dim small">{count(l.columns.length, 'column')}, {count(host.rows(l.name).length, 'row')}</span>{l.description && <span className="dim small" style={{ display: 'block' }}>{l.description}</span>}</button></li>
                    ))}
                {hits && !hits.length && <li className="dim" style={{ padding: 8 }}>No list or column has {find.trim()} in its name.</li>}
            </ul>
        </>
    );
};

/** The lists as boxes, with a line between two that hold the same value. */
const ListMap: React.FC<{ host: PanelHost; wide: boolean; open: (list: string) => void }> = ({ host, wide, open }) => {
    const { project } = host;
    const [over, setOver] = React.useState<string | null>(null);
    const { spots, pairs, cut } = React.useMemo(() => {
        const pairs = new Map<string, { a: string; b: string; key: boolean }>();
        for (const l of project.links) if (l.a.list !== l.b.list) { const id = [l.a.list, l.b.list].sort().join('\t'), had = pairs.get(id); pairs.set(id, { a: l.a.list, b: l.b.list, key: (had?.key ?? true) && Boolean(l.byKey) }); }
        const names = project.lists.map(l => l.name).slice(0, 48);
        return { spots: gridOf(names, [...pairs.values()].map(p => [p.a, p.b]), wide ? (names.length > 8 ? 5 : 4) : 3), pairs: [...pairs.values()], cut: sharedStart(names) };
    }, [project, wide]);
    const W = 136, H = 40, GX = 24, GY = 38, cols = Math.max(...spots.map(s => s.col)) + 1, rows = Math.max(...spots.map(s => s.row)) + 1;
    const place = new Map(spots.map(s => [s.name, { x: s.col * (W + GX) + W / 2 + 2, y: s.row * (H + GY) + H / 2 + 2 }]));
    const near = over ? new Set([over, ...pairs.filter(p => p.a === over || p.b === over).flatMap(p => [p.a, p.b])]) : null;
    return (
        <svg className="map" viewBox={`0 0 ${cols * (W + GX) - GX + 4} ${rows * (H + GY) - GY + 4}`} role="group" aria-label="How the lists are joined" onMouseLeave={() => setOver(null)}>
            {pairs.map(p => { const a = place.get(p.a), b = place.get(p.b), on = over === p.a || over === p.b; return a && b ? <line key={`${p.a} ${p.b}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`${p.key ? 'key' : ''} ${on ? 'on' : near ? 'away' : ''}`} /> : null; })}
            {spots.map(s => {
                const at = place.get(s.name)!, bare = cut && s.name.startsWith(cut) ? s.name.slice(cut.length) : s.name;
                return (
                    <g key={s.name} className={`node ${over === s.name ? 'on' : near && !near.has(s.name) ? 'away' : ''}`} role="button" tabIndex={0} aria-label={`${s.name}, open`} onMouseEnter={() => setOver(s.name)} onFocus={() => setOver(s.name)} onBlur={() => setOver(null)} onClick={() => open(s.name)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(s.name); } }}>
                        <title>{s.name}</title>
                        <rect x={at.x - W / 2} y={at.y - H / 2} width={W} height={H} rx={4} />
                        <text x={at.x} y={at.y - 2}>{bare.length > 20 ? `${bare.slice(0, 19)}…` : bare}</text>
                        <text className="count" x={at.x} y={at.y + 13}>{count(host.rows(s.name).length, 'row')}</text>
                    </g>
                );
            })}
        </svg>
    );
};

type Draft = { mode: 'add' } | { mode: 'change'; column: ColumnInfo } | { mode: 'remove'; column: ColumnInfo } | null;

const ListView: React.FC<{ host: PanelHost; go: Go; list: ListInfo; column?: string; back: () => void; open: (list: string) => void }> = ({ host, go, list, column, back, open }) => {
    const { project } = host, rows = host.rows(list.name), links = linksFor(project, list.name);
    const [draft, setDraft] = React.useState<Draft>(null);
    const [most, setMost] = React.useState(20);
    const editable = host.editable && Boolean(list.file);
    const marked = React.useRef<HTMLTableRowElement>(null);
    React.useEffect(() => { marked.current?.scrollIntoView({ block: 'center' }); }, [column]);
    const written = (c: ColumnInfo) => WRITERS[c.writtenBy] ?? c.writtenBy;
    return (
        <>
            <p><button className="link" onClick={back}>All lists</button></p>
            <h3>{list.name}</h3>
            {list.description && <p className="dim">{list.description}</p>}
            <p className="dim small">{list.file ? <>Defined in <code>{list.file}</code></> : 'Known from the sample data only; no file of the project defines it.'}</p>
            <div className="row">
                <button className="btn" onClick={() => go({ kind: 'list', list: list.name })}>What uses this list</button>
                {editable && <button className="btn" onClick={() => setDraft({ mode: 'add' })}>Add a column</button>}
            </div>
            {draft && draft.mode !== 'remove' && <ColumnForm host={host} list={list} had={draft.mode === 'change' ? draft.column : null} close={() => setDraft(null)} />}
            {draft?.mode === 'remove' && <Removing host={host} list={list} column={draft.column} close={() => setDraft(null)} />}
            <h4>Columns</h4>
            <div className="table">
                <table>
                    <thead><tr><th>Column</th><th>Type</th><th>Filled in by</th><th>Used by</th>{editable && <th><span className="small">Change</span></th>}</tr></thead>
                    <tbody>{list.columns.map(c => {
                        const u = usageOf(project, list.name, c.name);
                        return (
                            <tr key={c.name} ref={c.name === column ? marked : undefined} style={c.name === column ? { background: '#0f3f3b' } : undefined}>
                                <td style={{ minWidth: 170 }}><button className="link" onClick={() => go({ kind: 'column', list: list.name, column: c.name })}>{c.name}</button>{c.display && c.display !== c.name && <div>{c.display}</div>}{c.notes && <div className="dim">{c.notes}</div>}</td>
                                <td>{TYPE_NAMES[c.type] ?? (c.type || c.fxType || 'not known')}{(c.required || c.indexed || c.builtIn) && <div className="dim">{[c.required && 'required', c.indexed && 'indexed', c.builtIn && 'in every list'].filter(Boolean).join(', ')}</div>}</td>
                                <td>{written(c)}</td>
                                <td>{u.apps.length || u.flows.length ? [u.apps.length && count(u.apps.length, 'formula'), u.flows.length && count(u.flows.length, 'flow')].filter(Boolean).join(', ') : <span className="dim">nothing</span>}</td>
                                {editable && <td><button className="link" aria-label={`Change ${c.name}`} onClick={() => { setDraft({ mode: 'change', column: c }); }}>Change</button>{!c.builtIn && <>{' '}<button className="link" aria-label={`Remove ${c.name}`} onClick={() => setDraft({ mode: 'remove', column: c })}>Remove</button></>}</td>}
                            </tr>
                        );
                    })}</tbody>
                </table>
            </div>
            {links.length > 0 && <>
                <h4>Joined with</h4>
                <ul className="items">{links.map((l, i) => {
                    const mine = l.a.list === list.name ? l.a : l.b, other = mine === l.a ? l.b : l.a;
                    return <li key={i} style={{ padding: '5px 0' }}><code>{mine.column}</code> is the same as <button className="link" onClick={() => open(other.list)}>{other.list}.{other.column}</button> <span className="dim small">{l.byKey ? 'by name only' : [l.places.length && count(l.places.length, 'formula'), l.flows.length && count(l.flows.length, 'flow')].filter(Boolean).join(', ')}</span></li>;
                })}</ul>
            </>}
            <h4>Rows the app has now <span className="dim small">{rows.length > most ? `${most} of ${rows.length}` : rows.length}</span></h4>
            {rows.length === 0 ? <p className="dim">None.</p> : (
                <div className="table">
                    <table>
                        <thead><tr>{['ID', ...list.columns.map(c => c.name).filter(n => n !== 'ID')].map(n => <th key={n}>{n}</th>)}</tr></thead>
                        <tbody>{rows.slice(0, most).map((r, i) => <tr key={i}>{['ID', ...list.columns.map(c => c.name).filter(n => n !== 'ID')].map(n => <td key={n} className="clip" title={show(r[n]).slice(0, 600)}>{show(r[n]).slice(0, 120)}</td>)}</tr>)}</tbody>
                    </table>
                </div>
            )}
            {rows.length > most && <p style={{ marginTop: 8 }}><button className="btn" onClick={() => setMost(m => m + 100)}>Show more rows</button></p>}
        </>
    );
};

const TYPES = ['Text', 'Note', 'Number', 'DateTime', 'Boolean'];

const ColumnForm: React.FC<{ host: PanelHost; list: ListInfo; had: ColumnInfo | null; close: () => void }> = ({ host, list, had, close }) => {
    const [c, setC] = React.useState<NewColumn>(had ? asNew(had) : { name: '', type: 'Text', required: false, indexed: false, writtenBy: 'app', notes: '' });
    const [error, setError] = React.useState<string | null>(null);
    const box = React.useRef<HTMLFormElement>(null);
    React.useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); box.current?.querySelector<HTMLElement>('input,select')?.focus(); }, [had]);
    const [lastHad, setLastHad] = React.useState(had);
    if (had !== lastHad) { setLastHad(had); if (had) setC(asNew(had)); }
    const set = (part: Partial<NewColumn>) => { setC(old => ({ ...old, ...part })); setError(null); };
    const renamed = had !== null && c.name !== had.name;
    const wrong = (!had || renamed) && c.name ? nameProblem(list, c.name) : null;
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const edits: Edit[] = [];
            if (!had) edits.push(addColumn(host.project, list.name, c));
            else {
                const was = asNew(had);
                const to = Object.fromEntries((['type', 'required', 'indexed', 'writtenBy', 'notes'] as const).filter(k => c[k] !== was[k]).map(k => [k, c[k]]));
                if (renamed && Object.keys(to).length) { setError('Change the name or the rest, one after the other.'); return; }
                if (renamed) edits.push(renameColumn(host.project, list.name, had.name, c.name)); else if (Object.keys(to).length) edits.push(changeColumn(host.project, list.name, had.name, to));
            }
            if (edits[0]) host.apply(edits[0], had ? [had.name] : [c.name]);
            close();
        } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    };
    return (
        <form ref={box} className="box" style={{ marginTop: 12 }} onSubmit={submit} aria-label={had ? `Change ${had.name}` : 'Add a column'}>
            <div className="grid2">
                <label>Name<input className="field" value={c.name} disabled={had?.builtIn} onChange={e => set({ name: e.target.value })} spellCheck={false} /></label>
                <label>Type<select aria-label="Type" className="field" value={c.type} disabled={had?.builtIn} onChange={e => set({ type: e.target.value, ...(e.target.value === 'Note' ? { indexed: false } : {}) })}>{TYPES.map(t => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}</select></label>
                <label>Filled in by<select aria-label="Filled in by" className="field" value={c.writtenBy} onChange={e => set({ writtenBy: e.target.value })}>{Object.entries(WRITERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
            <label style={{ marginTop: 10 }}>What it is for<input className="field" value={c.notes} onChange={e => set({ notes: e.target.value })} /></label>
            <div className="row" style={{ margin: '10px 0' }}>
                <label className="check"><input type="checkbox" checked={c.required} onChange={e => set({ required: e.target.checked })} />Required</label>
                <label className="check"><input type="checkbox" checked={c.indexed} disabled={c.type === 'Note'} onChange={e => set({ indexed: e.target.checked })} />Indexed</label>
            </div>
            {renamed && !wrong && <p className="small dim">The new name goes into the definition, the sample rows, the flows and the formulas.</p>}
            {(error ?? wrong) && <p role="alert" className="flag">{error ?? wrong}</p>}
            <div className="row"><button className="btn main" type="submit" disabled={!c.name || Boolean(wrong)}>{had ? (renamed ? 'Rename column' : 'Change column') : 'Add column'}</button><button className="btn" type="button" onClick={close}>Cancel</button></div>
        </form>
    );
};

const Removing: React.FC<{ host: PanelHost; list: ListInfo; column: ColumnInfo; close: () => void }> = ({ host, list, column, close }) => {
    const u = usageOf(host.project, list.name, column.name), uses = [...u.apps.map(a => a.facts.place.id), ...u.flows.map(f => `the flow ${f.flow.name}`)];
    const [error, setError] = React.useState<string | null>(null);
    return (
        <div className="box" style={{ marginTop: 12 }} role="group" aria-label={`Remove ${column.name}`}>
            <p>{uses.length ? <>{column.name} is used in {uses.length === 1 ? 'one place' : `${uses.length} places`}, which will stop working: {uses.slice(0, 5).join(', ')}{uses.length > 5 ? ' and more' : ''}.</> : <>Nothing in the app or the flows uses {column.name}.</>}</p>
            {error && <p role="alert" className="flag">{error}</p>}
            <div className="row"><button className="btn main" onClick={() => { try { host.apply(removeColumn(host.project, list.name, column.name), [column.name]); close(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } }}>Remove column</button><button className="btn" onClick={close}>Keep it</button></div>
        </div>
    );
};
