import React from 'react';
import type { Go, PanelHost } from './ProjectPanel';
import { plain, type FlowInfo, type FlowStepInfo } from '../../project/flowRead';
import { runOnRows, wouldStart, type FlowRun, type Row } from '../../flows/run';
import { some, wayText } from '../../project/chain';
import { show } from '../../project/show';

export const FlowsTab: React.FC<{ host: PanelHost; go: Go; chosen: string | null; choose: (id: string | null) => void }> = ({ host, go, chosen, choose }) => {
    const { flows } = host.project, flow = flows.find(f => f.id === chosen);
    if (flow) return <FlowView key={flow.id} host={host} go={go} flow={flow} choose={choose} />;
    if (!flows.length) return <p className="dim">This project has no Power Automate flows. Export a flow, or keep its definition as a JSON file in the project folder, and it shows here.</p>;
    return (
        <ul className="items">{flows.map(f => {
            const wrote = [...new Set(f.writes.map(w => w.list))], read = [...f.reads.keys()].filter(l => !wrote.includes(l));
            return (
                <li key={f.id}><button className="pick" onClick={() => choose(f.id)}>
                    <b>{f.name}</b>{f.problems.length > 0 && <span className="flag small"> {f.problems.length} wrong</span>}
                    <span style={{ display: 'block' }}>{f.trigger.says}</span>
                    <span className="dim small" style={{ display: 'block' }}>{[read.length && `Reads ${some(read, 4)}`, wrote.length && `Writes ${some(wrote, 4)}`, f.sends.length && [...new Set(f.sends.map(s => s.says))].join(', ')].filter(Boolean).join('. ')}</span>
                </button></li>
            );
        })}</ul>
    );
};

const FlowView: React.FC<{ host: PanelHost; go: Go; flow: FlowInfo; choose: (id: string | null) => void }> = ({ host, go, flow, choose }) => {
    const [run, setRun] = React.useState<FlowRun | null>(null);
    return (
        <>
            <p><button className="link" onClick={() => choose(null)}>All flows</button></p>
            <h3>{flow.name}</h3>
            <p>{flow.trigger.says}{flow.trigger.conditions.length > 0 && <span className="dim">, and only if</span>}</p>
            {flow.trigger.conditions.map((c, i) => <p key={i}><code>{c.replace(/^@/, '')}</code></p>)}
            <p className="dim small">From <code>{flow.file}</code></p>
            <div className="row"><button className="btn" onClick={() => go({ kind: 'flow', flow: flow.id })}>What it affects</button></div>
            <RunBox host={host} flow={flow} done={setRun} />
            {run && <Outcome host={host} go={go} run={run} choose={choose} />}
            <h4>Steps</h4>
            <Steps steps={flow.steps} go={go} run={run} problems={flow.problems} />
        </>
    );
};

/** What starts the flow, and the button that runs it. */
const RunBox: React.FC<{ host: PanelHost; flow: FlowInfo; done: (r: FlowRun) => void }> = ({ host, flow, done }) => {
    const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const [when, setWhen] = React.useState(() => local(new Date()));
    const [file, setFile] = React.useState<{ name: string; text: string } | null>(null);
    const [inputs, setInputs] = React.useState<Record<string, string>>({});
    const [chosen, setChosen] = React.useState<string>('');
    const t = flow.trigger, now = Number.isNaN(Date.parse(when)) ? new Date().toISOString() : new Date(when).toISOString();
    const rows = t.kind === 'row' && t.list ? host.rows(t.list) : [];
    const fitting = rows.filter(r => wouldStart(flow, r, now));
    const others = rows.filter(r => !fitting.includes(r)), options = [...fitting, ...others].slice(0, 300);
    const row = options.find(r => String(r.ID) === chosen) ?? options[0];
    const ready = t.kind === 'row' ? Boolean(row) : t.kind === 'file' ? Boolean(file) : true;
    const start = () => {
        const result = runOnRows(host.project, flow, { now, ...(row ? { row } : {}), ...(file ? { file } : {}), inputs }, host.rows);
        if (Object.keys(result.rows).length) host.putRows(result.rows);
        done(result);
    };
    const name = (r: Row) => `${show(r.ID)}: ${show(r.Title ?? Object.values(r).find(v => typeof v === 'string'))}`.slice(0, 80);
    return (
        <div className="box" style={{ marginTop: 12 }}>
            <p>Runs here on the rows the app has now. No message is sent and nothing reaches Microsoft 365.</p>
            <div className="grid2">
                {t.kind === 'row' && (rows.length ? (
                    <label>Row that starts it<select aria-label="Row that starts it" className="field" value={row ? String(row.ID) : ''} onChange={e => setChosen(e.target.value)}>
                        {fitting.length > 0 && <optgroup label="Would start it">{fitting.slice(0, 150).map(r => <option key={String(r.ID)} value={String(r.ID)}>{name(r)}</option>)}</optgroup>}
                        {others.length > 0 && <optgroup label="Would not: a condition does not hold">{options.filter(r => others.includes(r)).map(r => <option key={String(r.ID)} value={String(r.ID)}>{name(r)}</option>)}</optgroup>}
                    </select></label>) : <p className="dim">{t.list} has no rows yet. Do something in the app that adds one.</p>)}
                {t.kind === 'file' && <label>File that arrives<input className="field" type="file" onChange={async e => { const f = e.target.files?.[0]; setFile(f ? { name: f.name, text: await f.text() } : null); }} /></label>}
                {(t.kind === 'app' || t.kind === 'button') && t.inputs.map(i => <label key={i}>{i}<input className="field" value={inputs[i] ?? ''} onChange={e => setInputs(all => ({ ...all, [i]: e.target.value }))} /></label>)}
                <label>Time it runs at<input className="field" type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>
            </div>
            <div className="row" style={{ marginTop: 10 }}><button className="btn main" disabled={!ready} onClick={start}>Run this flow</button></div>
        </div>
    );
};

const Outcome: React.FC<{ host: PanelHost; go: Go; run: FlowRun; choose: (id: string) => void }> = ({ host, go, run, choose }) => {
    const [most, setMost] = React.useState(12);
    const again = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => { again.current?.focus(); }, [run]);
    const ok = run.status === 'Succeeded';
    const what = { new: 'New row', changed: 'Changed row', gone: 'Deleted row' };
    return (
        <div ref={again} tabIndex={-1} role="status" aria-label="What the flow did" style={{ marginTop: 14 }}>
            <p className={!run.started ? 'warn' : ok ? 'good' : 'flag'} style={{ fontWeight: 600 }}>{!run.started ? 'The flow did not start: a condition of its trigger does not hold.' : ok ? 'The flow ran to the end.' : `The flow ended as ${run.status.toLowerCase()}.`}</p>
            {run.started && run.message && <p>{run.message}</p>}
            {run.started && !run.changes.length && !run.emails.length && !run.files.length && ok && <p className="dim">It changed no rows and would send nothing.</p>}
            {run.emails.length > 0 && <h4>{run.emails.length === 1 ? 'The message it would send' : `The ${run.emails.length} messages it would send`}</h4>}
            {run.emails.slice(0, 20).map((m, i) => (
                <details key={i} className="box" style={{ marginBottom: 8 }} open={i === 0}>
                    <summary><b>{m.subject}</b><br /><span className="dim">To {String(m.to).split(/;\s*/).join(', ')}</span></summary>
                    <iframe title={`Message: ${m.subject}`} sandbox="" srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><body style="font:14px Segoe UI,sans-serif;margin:12px">${m.body}`} />
                </details>
            ))}
            {run.files.map(f => <details key={f.path}><summary>File <code>{f.path}</code></summary><pre className="diff">{f.content.slice(0, 4000)}</pre></details>)}
            {run.changes.length > 0 && <>
                <h4>{run.changes.length} row{run.changes.length === 1 ? '' : 's'} changed in the lists</h4>
                <ul className="items">{run.changes.slice(0, most).map((c, i) => (
                    <li key={i} style={{ padding: '6px 0' }}>{what[c.what]} in <button className="link" onClick={() => go({ kind: 'list', list: c.list }, 'data')}>{c.list}</button> <span className="dim">{show(c.id)}: {c.title}</span>
                        {c.what === 'changed' ? c.columns.map(x => <div key={x.name} className="small"><code>{x.name}</code> <span className="dim">{show(x.before).slice(0, 80) || 'empty'}</span> became {show(x.after).slice(0, 80) || 'empty'}</div>)
                            : c.columns.length > 0 && <details className="small"><summary>{c.columns.length} columns filled in</summary>{c.columns.map(x => <div key={x.name}><code>{x.name}</code> {show(x.after).slice(0, 200)}</div>)}</details>}
                    </li>
                ))}</ul>
                {run.changes.length > most && <p><button className="btn" onClick={() => setMost(m => m + 100)}>Show more</button></p>}
                <p>The app has these rows now. It shows them when it loads its data again.</p>
                <button className="btn" onClick={host.runAgain}>Start the app again on this data</button>
            </>}
            {run.starts.length > 0 && <p style={{ marginTop: 10 }}>These rows would also start {[...new Map(run.starts.map(s => [s.flow.id, s.flow])).values()].map(f => <button key={f.id} className="link" onClick={() => choose(f.id)}>{f.name}</button>)}.</p>}
        </div>
    );
};

const Steps: React.FC<{ steps: FlowStepInfo[]; go: Go; run: FlowRun | null; problems: FlowInfo['problems'] }> = ({ steps, go, run, problems }) => (
    <ul className="steps">{steps.map(s => {
        const r = run?.steps.get(s.name), wrong = problems.filter(p => p.step === s.name);
        return (
            <li key={s.name}>
                <b>{plain(s.name)}</b>{r && <span className={`small ${r.failed ? 'flag' : r.ran ? 'good' : 'dim'}`}> {r.failed ? `failed${r.failed > 1 ? ` ${r.failed} times` : ''}` : r.ran ? (r.ran > 1 ? `ran ${r.ran} times` : 'ran') : 'skipped'}</span>}
                {run?.started && !r && <span className="small dim"> not reached</span>}
                <div className="dim">
                    {s.list && s.way ? <>{s.way === 'reads' ? 'Reads' : wayText(s.way)[0].toUpperCase() + wayText(s.way).slice(1)} <button className="link" onClick={() => go({ kind: 'list', list: s.list! }, 'data')}>{s.list}</button></> : s.sends ?? s.says}
                    {s.after && `, ${s.after}`}
                </div>
                {s.columns.length > 0 && <div className="dim small">{some(s.columns, 12)}</div>}
                {s.note && <details className="small"><summary>Note</summary>{s.note}</details>}
                {wrong.map((p, i) => <div key={i} className="flag small">It {p.text}.</div>)}
                {r?.message && <div className="flag small">{r.message}</div>}
                {s.branches.map(b => <div key={b.name}><div className="branch small">{b.name}</div><Steps steps={b.steps} go={go} run={run} problems={problems} /></div>)}
            </li>
        );
    })}</ul>
);
