/**
 * Controls that come with the Power CAT Creator Kit and the newer modern controls:
 * menus, tabs, command bars, detail lists, people, cards. Each one draws its Items and
 * keeps the row that was pressed in Selected, which is how apps read them.
 */
import React from 'react';
import { toDisplay, fontWeightOf, isOff, NamedIcon } from './BasicRenderers';
import { useTextScale } from '../../context/TextScaleContext';

export type P = { props: any };
const act = (props: any, formula: any, live: any = {}) => { if (formula && props._onAction) props._onAction(formula, props._itemContext, { ...props, ...live }); };
/** Keeps the new values, then runs the formulas that wait for them. */
export const tell = (props: any, live: any, ...formulas: any[]) => {
    const wanted = formulas.filter(Boolean);
    props._setLive?.(live, wanted.length > 0);
    wanted.forEach(f => act(props, f, live));
};
/** The theme is JSON text with a palette in it. */
export const primaryOf = (props: any): string => {
    if (typeof props.BasePaletteColor === 'string' && props.BasePaletteColor) return props.BasePaletteColor;
    if (typeof props.Theme === 'string' && props.Theme.includes('themePrimary')) { try { return JSON.parse(props.Theme).palette.themePrimary || '#0f6cbd'; } catch { /* not a theme */ } }
    return '#0f6cbd';
};
const nameOf = (row: any): string => toDisplay(row?.ItemDisplayName ?? row?.ItemLabel ?? row?.ItemText ?? row?.Value ?? '');
const keyOf = (row: any): string => toDisplay(row?.ItemKey ?? nameOf(row));
const rowsOf = (items: any): any[] => (Array.isArray(items) ? items.filter(r => r != null && r.ItemVisible !== false) : []);
export const useFont = (props: any): React.CSSProperties => ({ fontFamily: props.Font || undefined, fontSize: (Number(props.FontSize) || 14) * (props.FontSizeUnits && /px/i.test(String(props.FontSizeUnits)) ? 1 : useTextScale()), color: props.FontColor || props.Color || '#323130' });

/** Text that says how wide it came out, for the controls placed next to it. */
export const AutoWidthLabelRenderer: React.FC<P> = ({ props }) => {
    const font = useFont(props), text = React.useRef<HTMLSpanElement>(null), said = React.useRef(0);
    React.useLayoutEffect(() => {
        const wide = Math.ceil(text.current?.offsetWidth ?? 0);
        if (wide && said.current !== wide) { said.current = wide; props._setLive?.({ AutoWidth: wide }); }
    });
    return <div style={{ ...font, width: '100%', height: '100%', display: 'flex', alignItems: 'center', background: props.FillColor || undefined, overflow: 'hidden' }}><span ref={text} style={{ whiteSpace: 'nowrap', fontWeight: Number(props.FontWeight) || fontWeightOf(props.FontWeight), padding: '0 2px' }}>{toDisplay(props.Text)}</span></div>;
};

export const ElevationRenderer: React.FC<P> = ({ props }) => {
    const deep = Number(/\d+/.exec(String(props.Depth ?? ''))?.[0]) || 8;
    return <div onClick={props.OnSelect ? () => act(props, props.OnSelect) : undefined} style={{ width: '100%', height: '100%', borderRadius: 2, background: props.FillColor || '#fff', boxShadow: `0 ${deep * 0.4}px ${deep * 0.9}px rgba(0,0,0,.13), 0 ${deep * 0.08}px ${deep * 0.22}px rgba(0,0,0,.11)`, cursor: props.OnSelect ? 'pointer' : undefined }} />;
};

export const KitIconRenderer: React.FC<P> = ({ props }) => {
    const font = useFont(props), presses = props.OnSelect || props.OnChange;
    const inside = <><NamedIcon name={props.IconName ?? props.Icon} size={Number(props.IconSize) || Math.min(24, Number(props.Height) || 24)} color={props.IconColor || (/action/i.test(String(props.IconType)) ? primaryOf(props) : undefined)} />{props.Text ? <span>{toDisplay(props.Text)}</span> : null}</>;
    const style: React.CSSProperties = { ...font, width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px', justifyContent: /center/i.test(String(props.TextAlignment)) || !props.Text ? 'center' : /right/i.test(String(props.TextAlignment)) ? 'flex-end' : 'flex-start', background: props.FillColor || 'none', border: 'none' };
    return presses ? <button aria-label={toDisplay(props.AccessibilityLabel ?? props.AccessibleLabel ?? props.Text) || undefined} disabled={isOff(props)} style={{ ...style, cursor: 'pointer' }} onClick={() => { act(props, props.OnSelect); act(props, props.OnChange); }}>{inside}</button> : <div style={style}>{inside}</div>;
};

/** A row of Items that can be pressed, in the shape the control has. */
export const KeyedRenderer: React.FC<P & { as: 'tabs' | 'nav' | 'bar' | 'menu' | 'steps' | 'path' | 'tags' }> = ({ props, as }) => {
    const font = useFont(props), rows = rowsOf(props.Items), main = primaryOf(props);
    const [open, setOpen] = React.useState(false);
    const [at, setAt] = React.useState<string | null>(null);
    // SelectedKey may read the control's own choice back, so a press only gives way when the key itself changes.
    const given = props.SelectedKey == null ? '' : toDisplay(props.SelectedKey);
    React.useEffect(() => { if (given) setAt(given); }, [given]);
    const here = at ?? (given || (as === 'tabs' || as === 'nav' ? keyOf(rows[0] ?? {}) : ''));
    const press = (row: any) => { setAt(keyOf(row)); setOpen(false); tell(props, { Selected: row, SelectedKey: keyOf(row), EventName: 'Select' }, props.OnSelect, props.OnChange); };
    const off = isOff(props);
    const button = (row: any, i: number, style: React.CSSProperties, inside?: React.ReactNode) => (
        <button key={i} type="button" title={nameOf(row) || keyOf(row)} aria-label={nameOf(row) || keyOf(row)} disabled={off || row.ItemEnabled === false || row.ItemDisabled === true} onClick={e => { e.stopPropagation(); press(row); }}
            style={{ font: 'inherit', color: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', padding: '6px 10px', cursor: 'pointer', whiteSpace: 'nowrap', flex: '0 0 auto', ...style, background: style.background ?? 'none' }}>
            {inside ?? <>{row.ItemIconName ? <NamedIcon name={row.ItemIconName} size={16} color={row.ItemIconColor || (as === 'bar' ? main : undefined)} /> : null}{row.ItemIconOnly === true ? null : nameOf(row)}</>}
        </button>
    );
    const line: React.CSSProperties = { ...font, width: '100%', height: '100%', display: 'flex', alignItems: 'center', overflow: 'hidden', background: props.FillColor || undefined };
    if (as === 'tabs') return <div role="tablist" style={{ ...line, overflowX: 'auto' }}>{rows.map((r, i) => button(r, i, { borderBottom: `2px solid ${keyOf(r) === here ? main : 'transparent'}`, fontWeight: keyOf(r) === here ? 600 : undefined }))}</div>;
    if (as === 'path') return <nav style={line}>{rows.map((r, i) => <React.Fragment key={i}>{i > 0 && <span aria-hidden>›</span>}{r.ItemClickable === false ? <span style={{ padding: '6px 10px' }}>{nameOf(r)}</span> : button(r, i, { fontWeight: i === rows.length - 1 ? 600 : undefined })}</React.Fragment>)}</nav>;
    if (as === 'tags') return <div style={{ ...line, flexWrap: 'wrap', gap: 6, alignContent: 'flex-start' }}>{rows.map((r, i) => button(r, i, { padding: '2px 8px', borderRadius: 4, background: r.ItemBackgroundColor || props.ItemBackgroundColor?.startsWith?.('#') && props.ItemBackgroundColor || '#edebe9', color: r.ItemTextColor || undefined }))}</div>;
    if (as === 'steps') return <ol style={{ ...line, flexDirection: 'column', alignItems: 'stretch', margin: 0, padding: 0, listStyle: 'none', overflow: 'auto' }}>{rows.map((r, i) => {
        const done = /complete/i.test(String(r.ItemState)) && !/not/i.test(String(r.ItemState)), bad = /error/i.test(String(r.ItemState));
        return <li key={i}>{button(r, i, { fontWeight: /current/i.test(String(r.ItemState)) ? 600 : undefined }, <><span aria-hidden style={{ width: 16, height: 16, borderRadius: 8, boxSizing: 'border-box', border: `2px solid ${bad ? '#a80000' : main}`, background: done ? main : bad ? '#a80000' : '#fff' }} />{nameOf(r)}</>)}</li>;
    })}</ol>;
    if (as === 'nav') {
        const under = (key: string | null) => rows.filter(r => (r.ItemParentKey ? toDisplay(r.ItemParentKey) : null) === key);
        const branch = (key: string | null, deep: number): React.ReactNode => under(key).map((r, i) => <React.Fragment key={`${deep}-${i}`}>
            {button(r, i, { width: '100%', height: 40, padding: `0 10px 0 ${10 + deep * 16}px`, borderLeft: `3px solid ${keyOf(r) === here ? main : 'transparent'}`, background: keyOf(r) === here ? 'rgba(0,0,0,.06)' : undefined, fontWeight: keyOf(r) === here ? 600 : undefined })}
            {deep < 5 && keyOf(r) ? branch(keyOf(r), deep + 1) : null}
        </React.Fragment>);
        return <nav style={{ ...line, flexDirection: 'column', alignItems: 'stretch', overflowY: 'auto' }}>{branch(null, 0)}</nav>;
    }
    const later = as === 'menu' ? rows.slice(1) : rows.filter(r => r.ItemOverflow === true), first = as === 'menu' ? rows.slice(0, 1) : rows.filter(r => r.ItemOverflow !== true && !r.ItemParentKey);
    return <div role="toolbar" style={{ ...line, overflow: 'visible' }}>
        {first.map((r, i) => (as === 'menu' && later.length ? <button key={i} type="button" aria-haspopup="menu" aria-expanded={open} disabled={off} onClick={() => setOpen(o => !o)} style={{ font: 'inherit', color: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', padding: '6px 10px', cursor: 'pointer', width: '100%' }}>{r.ItemIconName ? <NamedIcon name={r.ItemIconName} size={16} color={props.IconColor || undefined} /> : null}{nameOf(r)} <span aria-hidden>⌄</span></button> : button(r, i, {})))}
        {as === 'bar' && later.length > 0 && <button type="button" aria-label="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ font: 'inherit', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 10px' }}>…</button>}
        {open && later.length > 0 && <div role="menu" style={{ position: 'absolute', top: '100%', left: as === 'menu' ? 0 : undefined, right: as === 'menu' ? undefined : 0, zIndex: 50, background: '#fff', boxShadow: '0 4px 12px rgba(0,0,0,.25)', display: 'flex', flexDirection: 'column', alignItems: 'stretch', minWidth: 140 }}>{later.map((r, i) => button(r, i, {}))}</div>}
    </div>;
};

export const SearchBoxRenderer: React.FC<P> = ({ props }) => {
    const font = useFont(props), start = toDisplay(props.SearchText);
    const [text, setText] = React.useState<string>(props._live?.SearchText ?? start);
    const key = `${props._resets}\n${start}`, last = React.useRef(key);
    React.useEffect(() => { if (last.current !== key) { last.current = key; setText(start); props._setLive?.(null); } /* eslint-disable-next-line */ }, [key]);
    const say = (value: string) => { setText(value); tell(props, { SearchText: value }, props.OnChange); };
    return <div style={{ ...font, width: '100%', height: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', background: props.FillColor || '#fff', border: props.Underlined === true ? 'none' : '1px solid #605e5c', borderBottom: '1px solid #605e5c', borderRadius: props.Underlined === true ? 0 : 2 }}>
        <NamedIcon name={props.IconName || 'Search'} size={16} color={primaryOf(props)} />
        <input type="search" aria-label={toDisplay(props.AccessibilityLabel) || 'Search'} value={text} disabled={isOff(props)} placeholder={toDisplay(props.PlaceHolderText).replace(/^"|"$/g, '')} onChange={e => say(e.target.value)} style={{ font: 'inherit', color: 'inherit', flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'none' }} />
    </div>;
};

/** Dataverse columns are named here as the table keeps them (cat_unitprice), while made-up rows have the shown name (Unit Price). */
export const field = (row: any, name: string): any => {
    if (!row || name in row) return row?.[name];
    const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), wanted = plain(name.replace(/^[a-z0-9]+_/, ''));
    const key = Object.keys(row).find(k => plain(k) === wanted || plain(k) === plain(name));
    return key ? row[key] : undefined;
};

/** The kit's grid: its columns are a table of their own, and a press on a heading tells the app to sort. */
export const DetailsListRenderer: React.FC<P> = ({ props }) => {
    const font = useFont(props), rows = Array.isArray(props.Items) ? props.Items.slice(0, 500) : [];
    const wanted: any[] = Array.isArray(props.columns_Items) ? props.columns_Items.filter((c: any) => c && !c.ColShowAsSubTextOf) : [];
    const columns = wanted.length ? wanted : [...new Set(rows.slice(0, 5).flatMap((r: any) => Object.keys(r ?? {})))].slice(0, 8).map(ColName => ({ ColName }));
    const below = (name: string) => (Array.isArray(props.columns_Items) ? props.columns_Items : []).filter((c: any) => c?.ColShowAsSubTextOf === name);
    const many = /multi/i.test(String(props.SelectionType ?? '')), none = /none/i.test(String(props.SelectionType ?? ''));
    const [chosen, setChosen] = React.useState<any[]>([]);
    const kept = chosen.filter(r => rows.includes(r));
    const pick = (row: any) => {
        if (none) return;
        const next = many ? (kept.includes(row) ? kept.filter(r => r !== row) : [...kept, row]) : [row];
        setChosen(next);
        tell(props, { Selected: next[next.length - 1] ?? null, SelectedItems: next, EventName: 'Select' }, props.OnSelect, props.OnChange);
    };
    const sort = (c: any) => tell(props, { EventName: 'Sort', SortEventColumn: c.ColName, SortEventDirection: props._live?.SortEventColumn === c.ColName && props._live?.SortEventDirection === 'SortOrder.Ascending' ? 'SortOrder.Descending' : 'SortOrder.Ascending' }, props.OnChange);
    const cell: React.CSSProperties = { padding: props.Compact === true ? '4px 10px' : '9px 10px', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis' };
    const shown = (row: any, c: any) => { const v = field(row, String(c.ColName ?? '')); return /image/i.test(String(c.ColCellType)) && typeof v === 'string' && v ? <img src={v} alt="" style={{ maxHeight: 32, maxWidth: 80 }} /> : toDisplay(v !== null && typeof v === 'object' && !(v instanceof Date) ? v.Value ?? v.DisplayName ?? v : v); };
    return <div style={{ ...font, width: '100%', height: '100%', overflow: 'auto', background: '#fff' }}><table style={{ borderCollapse: 'collapse', width: '100%', font: 'inherit' }}>
        {props.HeaderVisible !== false && <thead><tr>{columns.map((c: any, i: number) => <th key={i} onClick={c.ColSortable === true ? () => sort(c) : undefined} style={{ ...cell, width: Number(c.ColWidth) || undefined, position: 'sticky', top: 0, background: '#fff', borderBottom: '1px solid #edebe9', fontWeight: 600, cursor: c.ColSortable === true ? 'pointer' : undefined }}>{toDisplay(c.ColDisplayName ?? c.ColName)}</th>)}</tr></thead>}
        <tbody>{rows.map((row: any, n: number) => <tr key={n} aria-selected={kept.includes(row)} onClick={() => pick(row)} style={{ borderBottom: '1px solid #f3f2f1', cursor: 'pointer', background: kept.includes(row) ? '#edebe9' : undefined }}>
            {columns.map((c: any, i: number) => <td key={i} style={{ ...cell, fontWeight: c.ColIsBold === true ? 600 : undefined }}>{shown(row, c)}{below(c.ColName).map((s: any, k: number) => <div key={k} style={{ fontSize: '0.86em', color: '#605e5c' }}>{shown(row, s)}</div>)}</td>)}</tr>)}</tbody>
    </table></div>;
};

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
export const Face: React.FC<{ name: string; image?: any; size: number }> = ({ name, image, size }) => (typeof image === 'string' && /^(data:|https?:|blob:)/.test(image)
    ? <img src={image} alt="" style={{ width: size, height: size, borderRadius: size, objectFit: 'cover', flex: '0 0 auto' }} />
    : <span aria-hidden style={{ width: size, height: size, borderRadius: size, flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#8764b8', color: '#fff', fontSize: size * 0.4, fontWeight: 600 }}>{initialsOf(name)}</span>);

export const PersonaRenderer: React.FC<P & { many?: boolean }> = ({ props, many }) => {
    const font = useFont(props);
    if (many) {
        const rows = rowsOf(props.Items), most = Number(props.MaxDisplayablePersonas) || 5;
        return <div style={{ ...font, width: '100%', height: '100%', display: 'flex', alignItems: 'center' }}>{rows.slice(0, most).map((r, i) => { const n = toDisplay(r.ItemPersonaName ?? nameOf(r)); return <button key={i} title={n} aria-label={n} onClick={() => tell(props, { Selected: r, EventName: 'PersonaEvent' }, props.OnSelect, props.OnChange)} style={{ background: 'none', border: 'none', padding: 0, marginLeft: i ? -6 : 0, cursor: 'pointer' }}><Face name={n} image={r.ItemPersonaImageInfo ?? r.ItemPersonaImage} size={Math.min(40, Number(props.Height) || 32)} /></button>; })}{rows.length > most && <span style={{ marginLeft: 6 }}>+{rows.length - most}</span>}</div>;
    }
    const name = toDisplay(props.Text), size = Math.min(Number(/\d+/.exec(String(props.PersonaSize ?? ''))?.[0]) || 48, Number(props.Height) || 48);
    return <div style={{ ...font, width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}><Face name={name} image={props.ImageUrl} size={size} />{props.HidePersonaDetails !== true && <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{name}</div>{props.SecondaryText ? <div style={{ fontSize: '0.86em', color: '#605e5c' }}>{toDisplay(props.SecondaryText)}</div> : null}</div>}</div>;
};

/** The modern header: logo, title and the person. */
export const HeaderRenderer: React.FC<P> = ({ props }) => {
    const font = useFont(props), scale = useTextScale();
    return <header style={{ ...font, width: '100%', height: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', background: props.BasePaletteColor || props.Fill || '#fff', color: props.FontColor || (props.BasePaletteColor ? '#fff' : '#242424'), boxShadow: '0 2px 4px rgba(0,0,0,.14)' }}>
        {typeof props.Logo === 'string' && props.IsLogoVisible !== false && /^(data:|https?:|blob:)/.test(props.Logo) && <img src={props.Logo} alt="" style={{ height: '70%', maxWidth: 160, objectFit: 'contain', cursor: props.OnSelectLogo ? 'pointer' : undefined }} onClick={() => act(props, props.OnSelectLogo)} />}
        <div style={{ flex: 1, minWidth: 0, fontSize: (Number(props.TitleFontSize) || 18) * scale, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{props.IsTitleVisible === false ? '' : toDisplay(props.Title)}</div>
        {props.IsProfilePictureVisible !== false && props.UserName != null && <Face name={toDisplay(props.UserName)} image={props.UserImage} size={32} />}
    </header>;
};

export const CardRenderer: React.FC<P> = ({ props }) => {
    const font = useFont(props), image = props.Image || props.HeaderImage;
    return <article onClick={props.OnSelect ? () => act(props, props.OnSelect) : undefined} style={{ ...font, width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'hidden', background: '#fff', borderRadius: 6, boxShadow: '0 2px 6px rgba(0,0,0,.18)', padding: 12, display: 'flex', flexDirection: 'column', gap: 8, cursor: props.OnSelect ? 'pointer' : undefined }}>
        <div><div style={{ fontWeight: 600 }}>{toDisplay(props.Title)}</div><div style={{ fontSize: '0.86em', color: '#605e5c' }}>{toDisplay(props.Subtitle)}</div></div>
        {typeof image === 'string' && /^(data:|https?:|blob:)/.test(image) && <img src={image} alt="" style={{ width: '100%', flex: 1, minHeight: 0, objectFit: 'cover' }} />}
        <div>{toDisplay(props.Description)}</div>
        {rowsOf(props.Items).length > 0 && <div onClick={e => e.stopPropagation()}><KeyedRenderer props={{ ...props, FillColor: undefined }} as="bar" /></div>}
    </article>;
};

export const InfoButtonRenderer: React.FC<P> = ({ props }) => {
    const [open, setOpen] = React.useState(false);
    return <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <button type="button" aria-label={toDisplay(props.AccessibleLabel).trim() || 'Information'} aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ background: 'none', border: 'none', padding: 2, cursor: 'pointer', display: 'flex' }}><NamedIcon name="Information" size={20} color={props.FontColor || primaryOf(props)} /></button>
        {open && <div role="note" style={{ position: 'absolute', top: '100%', left: 0, zIndex: 50, width: 'max-content', maxWidth: 280, padding: 12, background: '#fff', color: '#323130', fontSize: 14, borderRadius: 4, boxShadow: '0 4px 14px rgba(0,0,0,.25)' }}>{toDisplay(props.Content)}</div>}
    </div>;
};

/** Grey bars where content will be. */
export const ShimmerRenderer: React.FC<P> = ({ props }) => <div aria-busy="true" style={{ width: '100%', height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 14 }}>{Array.from({ length: Math.min(50, Number(props.RowCount) || 3) }, (_, i) => <div key={i} style={{ height: 16, flex: '0 0 auto', borderRadius: 2, background: '#edebe9' }} />)}</div>;

/** Files the person adds. They stay in the browser. */
export const FilesRenderer: React.FC<P & { picture?: boolean }> = ({ props, picture }) => {
    const font = useFont(props), input = React.useRef<HTMLInputElement>(null);
    const start: any[] = !picture && Array.isArray(props.Items) ? props.Items : [];
    const [files, setFiles] = React.useState<any[]>(start);
    const resets = React.useRef(props._resets);
    React.useEffect(() => { if (resets.current !== props._resets) { resets.current = props._resets; setFiles(start); props._setLive?.(null); } /* eslint-disable-next-line */ }, [props._resets]);
    const off = isOff(props) || /view/i.test(String(props.DisplayMode)), full = files.length >= (Number(props.MaxAttachments) || Infinity);
    const keep = (next: any[], ...formulas: any[]) => { setFiles(next); const last = next[next.length - 1]; tell(props, picture ? { Media: last?.Value ?? null, FileName: last?.Name ?? '' } : { Attachments: next }, ...formulas); };
    const add = (list: FileList | null) => { const next = [...list ?? []].map(f => ({ Name: f.name, Value: URL.createObjectURL(f), Id: f.name })); if (next.length) keep(picture ? next.slice(0, 1) : [...files, ...next].slice(0, Number(props.MaxAttachments) || undefined), props.OnAddFile, props.OnChange, picture ? props.OnSelect : null); };
    const picker = <input ref={input} type="file" hidden multiple={!picture} accept={picture ? 'image/*' : undefined} onChange={e => { add(e.target.files); e.target.value = ''; }} />;
    if (picture) return <>{picker}<button type="button" disabled={off} onClick={() => input.current?.click()} style={{ ...font, width: '100%', height: '100%', background: props.Fill || '#f3f2f1', color: props.Color || '#323130', border: props.BorderThickness > 0 ? `${props.BorderThickness}px solid ${props.BorderColor || 'transparent'}` : 'none', cursor: 'pointer' }}>{toDisplay(props.Text)}</button></>;
    return <div style={{ ...font, width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'auto', border: '1px solid #c8c6c4', background: props.Fill || '#fff', padding: 8 }}>{picker}
        {files.length ? files.map((f, i) => <div key={i} style={{ display: 'flex', gap: 8, padding: '4px 6px', marginBottom: 4, background: props.AddedItemFill || '#f3f2f1' }}><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{toDisplay(f.Name ?? f.DisplayName)}</span>{!off && <button type="button" aria-label={`Remove ${toDisplay(f.Name)}`} onClick={() => keep(files.filter(x => x !== f), props.OnRemoveFile, props.OnChange)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>×</button>}</div>) : <div style={{ color: '#605e5c' }}>{toDisplay(props.NoAttachmentsText) || 'There is nothing attached.'}</div>}
        {!off && !full && <button type="button" onClick={() => input.current?.click()} style={{ font: 'inherit', color: '#0f6cbd', background: 'none', border: 'none', cursor: 'pointer', padding: 6 }}>{toDisplay(props.AddAttachmentText) || 'Attach file'}</button>}
    </div>;
};

/** Pen input: what is drawn, as a picture in Image. */
export const PenRenderer: React.FC<P> = ({ props }) => {
    const board = React.useRef<HTMLCanvasElement>(null), from = React.useRef<[number, number] | null>(null), resets = React.useRef(props._resets);
    const [empty, setEmpty] = React.useState(true);
    const off = isOff(props) || /view/i.test(String(props.DisplayMode));
    const clear = () => { const c = board.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); setEmpty(true); };
    React.useEffect(() => { if (resets.current !== props._resets) { resets.current = props._resets; clear(); props._setLive?.(null); } }); // Reset() empties it
    const at = (e: React.PointerEvent): [number, number] => { const c = board.current!, r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    const draw = (e: React.PointerEvent) => {
        const pen = board.current?.getContext('2d');
        if (!from.current || !pen) return;
        const to = at(e);
        pen.globalCompositeOperation = /erase/i.test(String(props.Mode)) ? 'destination-out' : 'source-over';
        pen.strokeStyle = props.Color || '#000'; pen.lineWidth = Math.max(1, Number(props.Size) || 2); pen.lineCap = 'round';
        pen.beginPath(); pen.moveTo(...from.current); pen.lineTo(...to); pen.stroke();
        from.current = to;
        if (empty) setEmpty(false);
    };
    const lift = () => { if (!from.current) return; from.current = null; if (!empty) tell(props, { Image: board.current!.toDataURL('image/png') }, props.OnSelect); };
    return <div style={{ position: 'relative', width: '100%', height: '100%', boxSizing: 'border-box', background: props.Fill || 'transparent', border: props.BorderThickness > 0 ? `${props.BorderThickness}px solid ${props.BorderColor || '#8a8886'}` : undefined }}>
        <canvas ref={board} role="img" aria-label={toDisplay(props.AccessibleLabel) || 'Pen input'} width={Math.max(1, Math.round(Number(props.Width) || 300))} height={Math.max(1, Math.round(Number(props.Height) || 150))}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: off ? 'default' : 'crosshair' }}
            onPointerDown={e => { if (off) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); }} onPointerMove={draw} onPointerUp={lift} onPointerCancel={lift} />
        {props.ShowControls !== false && !off && !empty && <button type="button" onClick={() => { clear(); tell(props, { Image: null }, props.OnSelect); }} style={{ position: 'absolute', right: 4, bottom: 4, border: '1px solid #c8c6c4', background: '#fff', borderRadius: 2, cursor: 'pointer', fontSize: 12 }}>Clear</button>}
    </div>;
};
