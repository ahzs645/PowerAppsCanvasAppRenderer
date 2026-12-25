import React from 'react';
import type { PanelHost } from './ProjectPanel';
import { sourceNotes } from '../../project/edit';
import { around, canSaveToFolder, diffLines, download, makeZip, saveToFolder } from '../../project/save';

export const ChangesTab: React.FC<{ host: PanelHost }> = ({ host }) => {
    const { edits, opened, project } = host;
    const [said, setSaid] = React.useState<{ text: string; bad?: boolean } | null>(null);
    const changed = React.useMemo(() => new Map([...project.files].filter(([path, text]) => opened.get(path) !== text)), [project, opened]);
    const sources = React.useMemo(() => sourceNotes(project, changed.keys(), edits.flatMap(e => e.names)), [project, changed, edits]);
    const byHand = [...new Set(edits.flatMap(e => e.edit.byHand))];
    if (!changed.size) return <><p className="dim">{host.editable ? 'Nothing is changed. Add, change or remove a column under Data, and every file that follows from it shows here.' : 'This app came as a package or by itself, so there are no project files to change. Open the project folder to edit its lists.'}</p>{said && <p role="status" className={said.bad ? 'flag' : 'good'}>{said.text}</p>}</>;
    const save = async () => {
        try { const name = await saveToFolder(changed, opened); host.saved(); setSaid({ text: `Saved ${changed.size} files in ${name}.` }); }
        catch (e) { if ((e as Error)?.name !== 'AbortError') setSaid({ text: e instanceof Error ? e.message : String(e), bad: true }); }
    };
    return (
        <>
            <ul className="items">{edits.map((e, i) => <li key={i} style={{ padding: '6px 0' }}>{e.edit.says} <span className="dim small">in {e.edit.files.size} file{e.edit.files.size === 1 ? '' : 's'}</span></li>)}</ul>
            <div className="row" style={{ marginTop: 10 }}>
                {canSaveToFolder() && <button className="btn main" onClick={() => void save()}>Save into the folder…</button>}
                <button className={`btn ${canSaveToFolder() ? '' : 'main'}`} onClick={() => { download('changed-files.zip', makeZip(changed)); setSaid({ text: 'Unpack the zip over the project folder.' }); }}>Download the changed files</button>
                <button className="btn" onClick={() => { host.undo(); setSaid(null); }}>Undo the last change</button>
            </div>
            <p className="dim small" style={{ marginTop: 8 }}>The app runs with these changes already, from the sample rows. The files on your computer are as they were until you save.</p>
            {said && <p role={said.bad ? 'alert' : 'status'} className={said.bad ? 'flag' : 'good'} style={{ marginTop: 8 }}>{said.text}</p>}
            {byHand.length > 0 && <><h4>Left for you</h4><ul className="items">{byHand.map((t, i) => <li key={i} style={{ padding: '6px 0', overflowWrap: 'anywhere' }}>{t}</li>)}</ul></>}
            {sources.length > 0 && <>
                <h4>Files a script writes</h4>
                {sources.map((s, i) => (
                    <div key={i} style={{ marginBottom: 10 }}>
                        <p>{s.file} {s.file.includes(', ') || s.file.includes(' files ') ? 'are' : 'is'} written by <code>{s.command}</code>. {[...changed.keys()].some(c => s.source.split(',').some(x => c.startsWith(x.trim().replace(/\*.*$/, '')))) ? 'Its source is changed here as well, so running it gives the same.' : `Make the same change in ${s.source}, or the next run takes it back.`}</p>
                        {s.places.length > 0 && <details><summary>{s.places.length} line{s.places.length === 1 ? '' : 's'} there with the name</summary>{s.places.slice(0, 80).map((p, k) => <pre key={k} className="diff">{p.file}:{p.line}{'\n'}<span className="dim">{p.text}</span></pre>)}</details>}
                    </div>
                ))}
            </>}
            <h4>{changed.size} changed file{changed.size === 1 ? '' : 's'}</h4>
            {[...changed].map(([path, text]) => {
                const hunks = diffLines(opened.get(path) ?? '', text);
                return (
                    <details key={path}>
                        <summary><code>{path}</code> <span className="dim small">{hunks.length} place{hunks.length === 1 ? '' : 's'}</span></summary>
                        {hunks.slice(0, 40).map((h, i) => <pre key={i} className="diff"><span className="dim">line {h.line}</span>{'\n'}{h.before.slice(0, 6).map((l, k) => <span key={`b${k}`} className="was">- {around(l, h.after[k])}</span>)}{h.after.slice(0, 6).map((l, k) => <span key={`a${k}`} className="is">+ {around(l, h.before[k])}</span>)}</pre>)}
                        {hunks.length > 40 && <p className="dim small">and {hunks.length - 40} more places</p>}
                    </details>
                );
            })}
        </>
    );
};
