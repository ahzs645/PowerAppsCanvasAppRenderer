/**
 * Microsoft's own controls that need something behind them: a bot, an AI model, a headset.
 * The package holds no code for these. They are drawn here and can be used, and they say what
 * is not there, so nobody takes an answer of the player for one of the service.
 */
import React from 'react';
import { toDisplay, fontWeightOf, isOff } from './BasicRenderers';
import type { TableColumn } from './MoreRenderers';

type P = { props: any };
const act = (props: any, formula: any, live: any = {}) => { if (formula && props._onAction) props._onAction(formula, props._itemContext, { ...props, ...live }); };
const full: React.CSSProperties = { width: '100%', height: '100%', boxSizing: 'border-box' };
const yes = (v: any, usual: boolean) => (v === undefined || v === null || v === '' ? usual : !/(^|\.)(no|false)$/i.test(String(v)));

/** The modern table: titles that sort, a row to choose or several, and a count below. */
export const GridRenderer: React.FC<P & { columns: TableColumn[] }> = ({ props, columns }) => {
    const rows: any[] = React.useMemo(() => (Array.isArray(props.Items) ? props.Items : []), [props.Items]);
    const shown: TableColumn[] = columns.length ? columns : [...new Set(rows.slice(0, 5).flatMap(r => Object.keys(r ?? {})))].filter(c => !c.startsWith('_')).slice(0, 8).map(c => ({ name: c, title: c, width: 150, cell: (r: any) => toDisplay(r?.[c]) }));
    const [sort, setSort] = React.useState<{ by: string; down: boolean } | null>(null);
    const [picked, setPicked] = React.useState<any[]>([]);
    const many = yes(props.EnableMultipleSelection, false), sorts = yes(props.EnableSorting, true);
    const order = React.useMemo(() => {
        const column = sort && shown.find(c => c.name === sort.by);
        if (!column) return rows;
        const value = (r: any) => { const v = r?.[column.name]; return typeof v === 'number' || v instanceof Date ? Number(v) : column.cell(r).toLowerCase(); };
        return [...rows].sort((a, b) => { const x = value(a), y = value(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.down ? -1 : 1); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rows, sort]);
    const choose = (row: any) => {
        const next = !many ? [row] : picked.includes(row) ? picked.filter(r => r !== row) : [...picked, row], live = { Selected: next[next.length - 1] ?? null, SelectedItems: next };
        setPicked(next); props._setLive?.(live, Boolean(props.OnSelect)); act(props, props.OnSelect, live);
    };
    const size = Number(props.FontSize) || 14, main = props.BasePaletteColor || '#0f6cbd', line = '1px solid #e0e0e0';
    const cell: React.CSSProperties = { padding: '0 10px', height: 42, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' };
    return <div style={{ ...full, display: 'flex', flexDirection: 'column', background: '#fff', border: line, color: props.FontColor || '#242424', fontFamily: props.Font || undefined, fontSize: size, fontWeight: fontWeightOf(props.FontWeight) }}>
        <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
            <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%', minWidth: shown.reduce((n, c) => n + c.width, many ? 44 : 0), font: 'inherit' }}>
                {yes(props.ShowColumnHeaders, true) && <thead><tr>
                    {many && <th style={{ ...cell, width: 44 }}><input type="checkbox" aria-label="All rows" checked={rows.length > 0 && picked.length === rows.length} onChange={e => { const next = e.target.checked ? [...rows] : []; setPicked(next); props._setLive?.({ Selected: next[0] ?? null, SelectedItems: next }); }} /></th>}
                    {shown.map(c => <th key={c.name} aria-sort={sort?.by === c.name ? (sort.down ? 'descending' : 'ascending') : undefined} style={{ ...cell, padding: 0, width: c.width, position: 'sticky', top: 0, background: '#fff', borderBottom: line, color: props.HeaderFontColor || undefined, fontWeight: fontWeightOf(props.HeaderFontWeight ?? 'Semibold') }}>
                        <button type="button" disabled={!sorts} onClick={() => setSort(s => (s?.by !== c.name ? { by: c.name, down: false } : s.down ? null : { by: c.name, down: true }))} style={{ ...cell, width: '100%', border: 'none', background: 'none', font: 'inherit', fontSize: Number(props.HeaderFontSize) || size, color: 'inherit', cursor: sorts ? 'pointer' : 'default' }}>{c.title}{sort?.by === c.name ? (sort.down ? ' ↓' : ' ↑') : ''}</button></th>)}
                </tr></thead>}
                <tbody>{order.slice(0, 500).map((row, i) => <tr key={i} aria-selected={picked.includes(row)} onClick={() => choose(row)} style={{ borderBottom: line, cursor: 'pointer', background: picked.includes(row) ? '#ebf3fc' : undefined, boxShadow: picked.includes(row) ? `inset 3px 0 ${main}` : undefined }}>
                    {many && <td style={cell}><input type="checkbox" aria-label={`Row ${i + 1}`} readOnly tabIndex={-1} checked={picked.includes(row)} /></td>}
                    {shown.map(c => <td key={c.name} style={cell}>{c.cell(row)}</td>)}</tr>)}</tbody>
            </table>
            {!rows.length && <p style={{ textAlign: 'center', color: '#616161', margin: 24 }}>{toDisplay(props.NoDataText) || 'We didn’t find anything to show here'}</p>}
        </div>
        {yes(props.ShowFooter, true) && <div style={{ borderTop: line, padding: '6px 10px', fontSize: 12, color: '#616161' }}>Rows: {rows.length}{picked.length ? ` · ${picked.length} chosen` : ''}</div>}
    </div>;
};

/** A Copilot Studio bot. There is no bot here: what is typed stays on the screen, with a note in place of an answer. */
export const ChatbotRenderer: React.FC<P> = ({ props }) => {
    const [said, setSaid] = React.useState<string[]>([]);
    const [text, setText] = React.useState('');
    const end = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => { if (said.length) end.current?.scrollIntoView({ block: 'nearest' }); }, [said]);
    const bot = toDisplay(props.SchemaName) || 'the bot', bubble: React.CSSProperties = { padding: '8px 12px', borderRadius: 8, maxWidth: '80%', margin: '0 0 8px', overflowWrap: 'anywhere' };
    return <div style={{ ...full, display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #d1d1d1', borderRadius: 4, color: '#242424', fontSize: 14, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', background: '#0f548c', color: '#fff', fontWeight: 600 }}>{toDisplay(props.HeaderLabel) || 'Chat'}</div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 14, display: 'flex', flexDirection: 'column' }}>
            <p style={{ ...bubble, background: '#f0f0f0', alignSelf: 'flex-start' }}>In Power Apps, {bot} answers here. The player has no connection to it.</p>
            {said.map((s, i) => <React.Fragment key={i}><p style={{ ...bubble, background: '#cfe4fa', alignSelf: 'flex-end' }}>{s}</p><p style={{ ...bubble, background: '#f0f0f0', alignSelf: 'flex-start', color: '#616161' }}>(no bot, no answer)</p></React.Fragment>)}
            <div ref={end} />
        </div>
        <form onSubmit={e => { e.preventDefault(); if (text.trim()) { setSaid(s => [...s, text.trim()]); setText(''); } }} style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #e0e0e0' }}>
            <input value={text} disabled={isOff(props)} onChange={e => setText(e.target.value)} aria-label="Message" placeholder="Type your message" style={{ flex: 1, minWidth: 0, font: 'inherit', padding: '6px 10px', border: '1px solid #616161', borderRadius: 4 }} />
            <button type="submit" disabled={isOff(props)} style={{ font: 'inherit', padding: '6px 14px', border: 'none', borderRadius: 4, background: '#0f548c', color: '#fff', cursor: 'pointer' }}>Send</button>
        </form>
    </div>;
};

/** AI Builder's object detector. There is no model here, so whoever tries the app says what the model would find. */
export const ObjectDetectorRenderer: React.FC<P> = ({ props }) => {
    const [image, setImage] = React.useState<string | null>(null);
    const [names, setNames] = React.useState('');
    const [found, setFound] = React.useState<any[]>([]);
    const pick = React.useRef<HTMLInputElement>(null);
    const resets = React.useRef(props._resets);
    React.useEffect(() => { if (resets.current !== props._resets) { resets.current = props._resets; setImage(null); setFound([]); setNames(''); props._setLive?.(null); } });
    const detect = () => {
        const tags = names.split(',').map(n => n.trim()).filter(Boolean);
        const results = tags.map((TagName, i) => ({ TagId: String(tags.indexOf(TagName) + 1), TagName, Confidence: 0.9, BoundingBox: { Left: 0.08 + 0.84 * i / tags.length, Top: 0.2, Width: 0.7 / tags.length, Height: 0.6 } }));
        const live = { OriginalImage: image, Results: results, GroupedResults: [...new Set(tags)].map((TagName, i) => ({ TagId: String(i + 1), TagName, ObjectCount: tags.filter(t => t === TagName).length })) };
        setFound(results); props._setLive?.(live, Boolean(props.OnChange)); act(props, props.OnChange, live);
    };
    const button: React.CSSProperties = { height: Number(props.ButtonHeight) || 40, border: 'none', background: isOff(props) ? props.DisabledFill || '#f4f4f4' : props.FillColor || '#3d5fae', color: isOff(props) ? props.DisabledColor || '#a6a6a6' : props.FontColor || '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer', padding: '0 14px' };
    return <div style={{ ...full, display: 'flex', flexDirection: 'column', border: `${Number(props.BorderThickness ?? 1) || 0}px solid ${props.BorderColor || '#d2d0ce'}`, background: '#faf9f8', color: '#323130', fontSize: 14, overflow: 'hidden' }}>
        <input ref={pick} type="file" accept="image/*" hidden aria-label="Picture to look at" onChange={e => { const file = e.target.files?.[0]; if (file) { setImage(URL.createObjectURL(file)); setFound([]); } e.target.value = ''; }} />
        {!image ? <button type="button" disabled={isOff(props)} onClick={() => pick.current?.click()} style={{ ...button, width: '100%', flex: '0 0 auto' }}>{toDisplay(props.Text) || 'Detect'}</button> : <>
            <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
                <img src={image} alt="" style={{ width: '100%', height: '100%', objectFit: 'fill' }} />
                {props.ShowBoundingBoxes !== false && found.map((f, i) => <span key={i} style={{ position: 'absolute', left: `${f.BoundingBox.Left * 100}%`, top: `${f.BoundingBox.Top * 100}%`, width: `${f.BoundingBox.Width * 100}%`, height: `${f.BoundingBox.Height * 100}%`, border: '2px solid #fff', outline: '1px solid #3d5fae', boxSizing: 'border-box' }}><b style={{ background: '#3d5fae', color: '#fff', padding: '1px 6px', fontSize: Number(props.LabelFontSize) || 12 }}>{f.TagName}</b></span>)}
            </div>
            <form onSubmit={e => { e.preventDefault(); detect(); }} style={{ display: 'flex', gap: 8, padding: 8, alignItems: 'center' }}>
                <input value={names} onChange={e => setNames(e.target.value)} aria-label="What the model would find" placeholder="No AI model here: type what it would find, with commas" style={{ flex: 1, minWidth: 0, font: 'inherit', padding: '6px 8px', border: '1px solid #8a8886' }} />
                <button type="submit" style={{ ...button, height: 32 }}>Find</button>
                <button type="button" onClick={() => pick.current?.click()} style={{ ...button, height: 32, background: '#edebe9', color: '#323130' }}>Other picture</button>
            </form></>}
    </div>;
};

/** A 3D model that can be turned around. Drawn by three.js, which is fetched when an app has one. */
export const ModelRenderer: React.FC<P & { onCanvas?: (canvas: HTMLCanvasElement | null) => void }> = ({ props, onCanvas }) => {
    const box = React.useRef<HTMLDivElement>(null);
    const [note, setNote] = React.useState('Loading the model…');
    const source = toDisplay(props.Source), sides = [props.ObjectWidth, props.ObjectHeight, props.ObjectDepth].map(v => Number(v) || 0).join(' '), back = toDisplay(props.BackgroundFill) || 'rgb(230,235,240)';
    const props_ = React.useRef(props); React.useLayoutEffect(() => { props_.current = props; });
    React.useEffect(() => {
        let over = false, stop = () => {};
        void (async () => {
            const { showModel } = await import('../../utils/model3d');
            if (over || !box.current) return;
            try {
                stop = showModel(box.current, source, sides.split(' ').map(Number) as [number, number, number], (text, real) => { if (over) return; setNote(text); if (real) act(props_.current, props_.current.OnModelLoad); });
                onCanvas?.(box.current.querySelector('canvas'));
            } catch { setNote('This browser cannot draw in 3D.'); }
        })();
        return () => { over = true; stop(); onCanvas?.(null); };
    }, [source, sides, onCanvas]);
    return <div style={{ ...full, position: 'relative', background: back, overflow: 'hidden' }} role="img" aria-label={toDisplay(props.AltText) || '3D model'}>
        <div ref={box} style={{ position: 'absolute', inset: 0, touchAction: 'none' }} />
        {note && <span style={{ position: 'absolute', left: 8, bottom: 8, right: 8, fontSize: 12, color: '#323130', pointerEvents: 'none' }}>{note}</span>}
    </div>;
};

/** The button that opens a model in the room, on a phone. Here it opens the model over the app; pictures taken of it go to Photos. */
export const MixedRealityRenderer: React.FC<P> = ({ props }) => {
    const [open, setOpen] = React.useState(false);
    const [photos, setPhotos] = React.useState<any[]>([]);
    const canvas = React.useRef<HTMLCanvasElement | null>(null);
    const hold = React.useCallback((c: HTMLCanvasElement | null) => { canvas.current = c; }, []);
    const off = isOff(props) || props.Disabled === true;
    const done = () => { setOpen(false); const live = { Photos: photos }; props._setLive?.(live, Boolean(props.OnChange || props.OnMixedRealitySelect)); act(props, props.OnMixedRealitySelect, live); act(props, props.OnChange, live); };
    const take = () => { const uri = canvas.current?.toDataURL('image/png'); if (uri) setPhotos(p => [...p, { ImageURI: uri, MimeType: 'image/png', FileSize: Math.round(uri.length * 0.75) }]); };
    const small: React.CSSProperties = { font: '600 14px system-ui', padding: '10px 18px', borderRadius: 4, border: '1px solid #fff', background: 'rgba(0,0,0,.6)', color: '#fff', cursor: 'pointer' };
    return <>
        <button type="button" disabled={off} onClick={() => { setPhotos([]); setOpen(true); act(props, props.OnSelect); }} style={{ ...full, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', borderRadius: Number(props.BorderRadius ?? 10) || 0,
            border: /none/i.test(String(props.BorderStyle)) ? 'none' : `${Number(props.BorderThickness ?? 2) || 0}px solid ${props.BorderFillColor || '#2f5197'}`, background: off ? props.DisabledFillColor || '#f4f4f4' : props.FillColor || '#3860b2', color: off ? props.DisabledContentColor || '#a6a6a6' : props.TextColor || '#fff', fontFamily: props.Font || undefined, fontSize: Number(props.FontSize) || 20, fontWeight: fontWeightOf(props.FontWeight ?? 600) }}>
            {/icon|^$/i.test(String(props.DisplayType ?? '')) && <svg aria-hidden viewBox="0 0 24 24" width="1.2em" height="1.2em" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" /></svg>}
            {/^icon$/i.test(String(props.DisplayType ?? '')) ? null : toDisplay(props.Text) || 'View in MR'}
        </button>
        {open && <div role="dialog" aria-label="Mixed reality" style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#444' }}>
            <ModelRenderer props={{ Source: props.Source, ObjectWidth: props.ObjectWidth, ObjectHeight: props.ObjectHeight, ObjectDepth: props.ObjectDepth, AltText: props.AltText, BackgroundFill: '#8d8d8d' }} onCanvas={hold} />
            <span style={{ position: 'absolute', top: 12, left: 12, color: '#fff', background: 'rgba(0,0,0,.6)', padding: '6px 10px', borderRadius: 4, fontSize: 13 }}>On a phone, the model stands in the room. There is no camera here.</span>
            <div style={{ position: 'absolute', bottom: 40, left: 0, right: 0, display: 'flex', gap: 12, justifyContent: 'center' }}>
                <button type="button" style={small} onClick={take}>Take picture{photos.length ? ` (${photos.length})` : ''}</button>
                <button type="button" style={small} onClick={done}>Done</button>
            </div>
        </div>}
    </>;
};
