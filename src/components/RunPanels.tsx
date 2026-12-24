import React from 'react';
import type { WriteKind } from '../utils/powerfx';
import type { PlayerUser } from '../utils/run';
import { parseUser } from '../utils/remoteApp';

/** What the person testing chooses for a run of the app. */
export interface RunSettings {
    /** Null: the mock user. */
    user: PlayerUser | null;
    /** What Param() gives. */
    params: Record<string, string>;
    /** Data source -> the writes it turns down. */
    refuse: Record<string, WriteKind[]>;
    /** Text as large as Power Apps draws it. */
    points: boolean;
}

const panelStyle: React.CSSProperties = {
    position: 'absolute', top: 16, right: 16, maxHeight: 'calc(100% - 32px)', width: 420, zIndex: 20, boxSizing: 'border-box', overflow: 'auto',
    background: '#11141c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: 14,
    boxShadow: '0 12px 48px rgba(0,0,0,0.55)', display: 'flex', flexDirection: 'column', gap: 10, color: '#e8eaed', fontSize: 12, lineHeight: 1.5,
};
const fieldStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', background: '#0b0e14', color: '#e8eaed', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '6px 8px', fontSize: 12, fontFamily: 'inherit' };
const muted: React.CSSProperties = { color: '#9aa0ab', fontSize: 11 };
const action = (main: boolean): React.CSSProperties => ({ background: main ? '#2563eb' : '#1c2030', color: '#fff', border: main ? 'none' : '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '6px 12px', fontSize: 12, cursor: 'pointer' });

const Heading: React.FC<{ text: string; onClose: () => void }> = ({ text, onClose }) => (
    <div style={{ display: 'flex', alignItems: 'center' }}>
        <strong style={{ fontSize: 13 }}>{text}</strong>
        <button aria-label="Close" onClick={onClose} style={{ marginLeft: 'auto', background: 'transparent', color: '#9aa0ab', border: 'none', fontSize: 16, cursor: 'pointer' }}>×</button>
    </div>
);

const paramsText = (params: Record<string, string>) => Object.entries(params).map(([name, value]) => `${name}=${value}`).join('\n');
const readParams = (text: string) => Object.fromEntries(text.split(/\n/).map(line => line.trim()).filter(Boolean).map(line => { const at = line.indexOf('='); return at < 0 ? [line, ''] : [line.slice(0, at).trim(), line.slice(at + 1).trim()]; }));

export const RunPanel: React.FC<{ settings: RunSettings; sources: string[]; onClose: () => void; onRun: (next: RunSettings, keepData: boolean) => void }> = ({ settings, sources, onClose, onRun }) => {
    const [who, setWho] = React.useState(settings.user ? (settings.user.emailAddress ? `${settings.user.fullName} <${settings.user.emailAddress}>` : settings.user.fullName ?? '') : '');
    const [params, setParams] = React.useState(paramsText(settings.params));
    const [refuse, setRefuse] = React.useState(settings.refuse);
    const [points, setPoints] = React.useState(settings.points);
    const next = (): RunSettings => ({ user: parseUser(who), params: readParams(params), refuse, points });
    return (
        <div style={panelStyle} role="dialog" aria-label="Run settings">
            <Heading text="Run settings" onClose={onClose} />
            <label>Who runs the app
                <input style={fieldStyle} value={who} onChange={e => setWho(e.target.value)} placeholder="Mock User <mock@example.com>" />
                <span style={muted}>A name and an address, as User() gives them. Change it and keep the data to go on as another person.</span>
            </label>
            <label>Link parameters, one name=value on a line
                <textarea style={{ ...fieldStyle, resize: 'vertical' }} rows={2} value={params} onChange={e => setParams(e.target.value)} placeholder="pageId=1001" />
                <span style={muted}>What Param("pageId") gives.</span>
            </label>
            <div>Refuse saves to
                <div style={{ maxHeight: 170, overflow: 'auto', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '4px 8px' }}>
                    {sources.length === 0 && <span style={muted}>This app has no data sources.</span>}
                    {sources.map(name => (
                        <label key={name} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <input type="checkbox" checked={Boolean(refuse[name]?.length)} onChange={e => setRefuse(all => { const { [name]: _gone, ...rest } = all; void _gone; return e.target.checked ? { ...rest, [name]: ['create', 'update', 'delete'] } : rest; })} />
                            {name}
                        </label>
                    ))}
                </div>
                <span style={muted}>As a list does for someone without the right to change it.</span>
            </div>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={points} onChange={e => setPoints(e.target.checked)} />
                Text as large as Power Apps draws it (points, not pixels)
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
                <button style={action(true)} onClick={() => onRun(next(), true)}>Run again, keep the data</button>
                <button style={action(false)} onClick={() => onRun(next(), false)}>Run on fresh data</button>
            </div>
        </div>
    );
};

export const ProblemsPanel: React.FC<{ problems: [string, number][]; refused: { source: string; write: string; at: string }[]; onClose: () => void }> = ({ problems, refused, onClose }) => (
    <div style={panelStyle} role="dialog" aria-label="Problems">
        <Heading text="What this renderer could not do" onClose={onClose} />
        {problems.length === 0
            ? <div>Nothing so far. Screens that have not been opened have not been looked at.</div>
            : <ul style={{ margin: 0, paddingLeft: 18 }}>{problems.map(([text, times]) => <li key={text}>{text}{times > 1 ? ` (${times} times)` : ''}</li>)}</ul>}
        {refused.length > 0 && <><strong>Saves refused in this run</strong><ul style={{ margin: 0, paddingLeft: 18 }}>{refused.slice(-20).map((r, i) => <li key={i}>{r.source}: {r.write}</li>)}</ul></>}
    </div>
);
