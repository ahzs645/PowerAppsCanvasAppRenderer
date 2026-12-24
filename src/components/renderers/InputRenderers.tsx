/** Controls that take something in: people and tag pickers, the microphone. And the PDF viewer. */
import React from 'react';
import { Mic } from 'lucide-react';
import { toDisplay, isOff } from './BasicRenderers';
import { Face, field, tell, useFont, type P } from './KitRenderers';

const HINT = 'Search';
/**
 * The Creator Kit's people picker and tag picker. The people picker keeps who is chosen in SelectedPeople.
 * The tag picker keeps nothing: it says that a tag was added or removed, and the app changes its own table.
 */
export const PickRenderer: React.FC<P & { people?: boolean }> = ({ props, people }) => {
    const font = useFont(props), [text, setText] = React.useState(''), [open, setOpen] = React.useState(false);
    const list = (v: any): any[] => (Array.isArray(v) ? v.filter(Boolean) : []);
    // Which column holds what: named by the app, or the kit's own names.
    const read = (row: any, given: any, ...otherwise: string[]) => { for (const c of [given, ...otherwise]) if (typeof c === 'string' && c) { const v = field(row, c); if (v !== undefined && v !== null) return v; } return ''; };
    const person = (r: any) => ({ PersonaKey: toDisplay(read(r, props.PersonaKey, 'PersonaKey', 'SuggestionKey')), PersonaName: toDisplay(read(r, props.PersonaName, 'PersonaName', 'SuggestionName')), PersonaRole: toDisplay(read(r, props.PersonaRole, 'PersonaRole', 'SuggestionRole')), PersonaImgUrl: read(r, props.PersonaImgUrl, 'PersonaImgUrl', 'SuggestionImgUrl') });
    const offered = (r: any) => (people
        ? { PersonaKey: toDisplay(read(r, props.SuggestionKey, 'SuggestionKey')), PersonaName: toDisplay(read(r, props.SuggestionName, 'SuggestionName')), PersonaRole: toDisplay(read(r, props.SuggestionRole, 'SuggestionRole')), PersonaImgUrl: read(r, props.SuggestionImgUrl, 'SuggestionImgUrl') }
        : { PersonaKey: toDisplay(read(r, props.SuggestionsKey, 'SuggestionsKey')), PersonaName: toDisplay(read(r, props.SuggestionsDisplayName, 'SuggestionsDisplayName')), PersonaRole: toDisplay(read(r, props.SuggestionsSubDisplayName)), PersonaImgUrl: '' });
    const start = list(props.Items).map(r => (people ? person(r) : { PersonaKey: toDisplay(read(r, props.TagsKey, 'TagsKey')), PersonaName: toDisplay(read(r, props.TagsDisplayName, 'TagsDisplayName')), PersonaRole: '', PersonaImgUrl: '' }));
    const key = `${props._resets}\n${JSON.stringify(start)}`, last = React.useRef(key);
    const [mine, setMine] = React.useState<any[]>(start);
    React.useEffect(() => { if (last.current !== key) { last.current = key; setMine(start); if (people) props._setLive?.({ SelectedPeople: start }); } /* eslint-disable-next-line */ }, [key]);
    const chosen = people ? mine : start;
    const off = isOff(props) || /view/i.test(String(props.DisplayMode)), least = Number(props.MinimumSearchTermLength) || 0, full = people && chosen.length >= (Number(props.MaxPeople) || Infinity);
    const rows = open && text.length >= least ? list(props.Suggestions_Items).map(offered).filter(r => r.PersonaName && !chosen.some(c => c.PersonaKey === r.PersonaKey) && r.PersonaName.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8) : [];
    const search = (value: string) => { setText(value); setOpen(true); if (value.length >= least) tell(props, { SearchText: value, SearchTerm: value }, props.OnSearch, people ? null : props.OnSearchTermChange); };
    const add = (r: any) => {
        setText(''); setOpen(false);
        if (people) { const next = [...chosen, r]; setMine(next); tell(props, { SelectedPeople: next, SearchText: '' }, props.OnChange, props.OnSelect); }
        else tell(props, { TagEvent: 'Add', TagKey: r.PersonaKey, TagDisplayName: r.PersonaName, SearchTerm: '' }, props.OnChange);
    };
    const drop = (r: any) => {
        if (people) { const next = chosen.filter(c => c !== r); setMine(next); tell(props, { SelectedPeople: next }, props.OnChange); }
        else tell(props, { TagEvent: 'Remove', TagKey: r.PersonaKey, TagDisplayName: r.PersonaName }, props.OnChange);
    };
    const enter = () => { const exact = rows.find(r => r.PersonaName.toLowerCase() === text.trim().toLowerCase()) ?? rows[0]; if (props.AllowFreeText === true && !people && text.trim() && exact?.PersonaName.toLowerCase() !== text.trim().toLowerCase()) add({ PersonaKey: '', PersonaName: text.trim() }); else if (exact) add(exact); };
    return <div style={{ ...font, width: '100%', height: '100%', position: 'relative' }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) { setOpen(false); tell(props, {}, props.OnBlur); } }}>
        <div style={{ height: '100%', boxSizing: 'border-box', overflow: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, padding: 4, background: '#fff', border: `1px solid ${props.Error || props.TagsError ? '#a4262c' : '#605e5c'}`, borderRadius: Number(props.BorderRadius) || 2 }}>
            {chosen.map((r, i) => <span key={i} data-tag style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: people ? '0 6px 0 0' : '2px 8px', background: '#f3f2f1', borderRadius: people ? 16 : 2 }}>{people && <Face name={r.PersonaName} image={r.PersonaImgUrl} size={24} />}{r.PersonaName}{!off && <button type="button" aria-label={`Remove ${r.PersonaName}`} onClick={() => drop(r)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>×</button>}</span>)}
            {!off && !full && <input aria-label={toDisplay(props.AccessibilityLabel ?? props.AccessibleLabel) || toDisplay(props.HintText) || (people ? 'Search for people' : 'Search for tags')} placeholder={chosen.length ? '' : toDisplay(props.HintText) || HINT} value={text} onFocus={() => { setOpen(true); tell(props, {}, props.OnFocus); }} onChange={e => search(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); enter(); } else if (e.key === 'Escape') setOpen(false); else if (e.key === 'Backspace' && !text && chosen.length) drop(chosen[chosen.length - 1]); }} style={{ font: 'inherit', flex: '1 1 80px', minWidth: 60, border: 'none', outline: 'none', background: 'none' }} />}
        </div>
        {rows.length > 0 && <div role="listbox" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1000, background: '#fff', boxShadow: '0 4px 14px rgba(0,0,0,.25)', maxHeight: 260, overflow: 'auto' }}>
            {rows.map((r, i) => <button key={i} type="button" role="option" aria-selected={false} onMouseDown={e => e.preventDefault()} onClick={() => add(r)} style={{ font: 'inherit', display: 'flex', width: '100%', gap: 8, alignItems: 'center', textAlign: 'left', padding: '6px 10px', background: 'none', border: 'none', cursor: 'pointer' }}>{people && <Face name={r.PersonaName} image={r.PersonaImgUrl} size={28} />}<span>{r.PersonaName}{r.PersonaRole && <span style={{ display: 'block', fontSize: '0.86em', color: '#605e5c' }}>{r.PersonaRole}</span>}</span></button>)}
        </div>}
    </div>;
};

/** One second of silence, for a browser that has no microphone or may not use it. */
const silence = (): string => {
    const rate = 8000, bytes = new Uint8Array(44 + rate), view = new DataView(bytes.buffer);
    const word = (at: number, t: string) => [...t].forEach((c, i) => { bytes[at + i] = c.charCodeAt(0); });
    word(0, 'RIFF'); view.setUint32(4, 36 + rate, true); word(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true); word(36, 'data'); view.setUint32(40, rate, true);
    bytes.fill(128, 44);
    let text = ''; bytes.forEach(b => { text += String.fromCharCode(b); });
    return `data:audio/wav;base64,${btoa(text)}`;
};

/** Press to record, press again to stop. The recording stays in the browser. */
export const MicrophoneRenderer: React.FC<P> = ({ props }) => {
    const [on, setOn] = React.useState(false), recorder = React.useRef<MediaRecorder | null>(null), latest = React.useRef(props);
    React.useEffect(() => { latest.current = props; });
    React.useEffect(() => () => { recorder.current?.stream.getTracks().forEach(t => t.stop()); }, []);
    const done = (audio: string) => tell(latest.current, { Audio: audio }, latest.current.OnStop);
    const press = async () => {
        if (on) {
            setOn(false);
            const r = recorder.current; recorder.current = null;
            if (r) r.stop(); else done(silence());
            return;
        }
        setOn(true); tell(props, {}, props.OnSelect, props.OnStart);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(stream), parts: Blob[] = [];
            r.ondataavailable = e => parts.push(e.data);
            r.onstop = () => { stream.getTracks().forEach(t => t.stop()); const f = new FileReader(); f.onload = () => done(String(f.result)); f.readAsDataURL(new Blob(parts, { type: r.mimeType })); };
            recorder.current = r; r.start();
        } catch { recorder.current = null; }
    };
    const image = typeof props.Image === 'string' && /^(data:|https?:|blob:)/.test(props.Image) ? props.Image : '';
    return <button type="button" disabled={isOff(props)} aria-pressed={on} aria-label={toDisplay(props.AccessibleLabel) || (on ? 'Stop recording' : 'Record')} title={toDisplay(props.Tooltip) || undefined} onClick={() => void press()}
        style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: on ? '#a4262c' : props.Fill || '#f3f2f1', color: on ? '#fff' : props.Color || '#323130', border: props.BorderThickness > 0 ? `${props.BorderThickness}px solid ${props.BorderColor || '#8a8886'}` : 'none', cursor: 'pointer' }}>
        {image ? <img src={image} alt="" style={{ maxWidth: '100%', maxHeight: '100%' }} /> : <Mic size={Math.max(16, Math.min(Number(props.Width) || 40, Number(props.Height) || 40) * 0.5)} color={on ? '#fff' : props.Color || '#323130'} />}
    </button>;
};

/** Shows a PDF with the browser's own viewer. */
export const PdfRenderer: React.FC<P> = ({ props }) => {
    const file = typeof props.Document === 'string' ? props.Document : '', can = /^(blob:|https:\/\/|data:application\/pdf)/i.test(file);
    return <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', background: props.Fill || '#525659', border: props.BorderThickness > 0 ? `${props.BorderThickness}px solid ${props.BorderColor || '#8a8886'}` : undefined, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {can ? <embed key={file} src={file} type="application/pdf" title={toDisplay(props.AccessibleLabel) || 'PDF'} style={{ width: '100%', height: '100%' }} /> : <span style={{ background: '#323639', padding: '4px 10px' }}>{file ? 'This file cannot be shown here.' : 'No PDF to show'}</span>}
    </div>;
};
