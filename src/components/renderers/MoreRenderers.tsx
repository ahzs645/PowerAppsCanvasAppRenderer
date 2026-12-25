import React from 'react';
import { Spinner } from '@fluentui/react-components';
import { useTextScale } from '../../context/TextScaleContext';
import { choicesOf, choiceText, defaultChoice, defaultChoices } from '../../utils/choices';
import { safeHtml } from '../../utils/html';
import { toDisplay, fontWeightOf, textAlignOf, vAlignOf, isOff } from './BasicRenderers';

type P = { props: any };
const px = (v: any) => (v ? `${v}px` : undefined);
const border = (p: any) => (p.BorderThickness > 0 && p.BorderColor ? `${p.BorderThickness}px solid ${p.BorderColor}` : undefined);
const act = (props: any, formula: any, live: any = {}) => { if (formula && props._onAction) props._onAction(formula, props._itemContext, { ...props, ...live }); };

/** The look every one of these shares: font, colours, border and padding. */
const useBox = (props: any): React.CSSProperties => {
    const scale = useTextScale();
    return {
        width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'hidden',
        background: props.Fill || 'transparent', color: props.Color || '#323338', border: border(props),
        fontFamily: props.Font || undefined, fontSize: (Number(props.FontSize ?? props.Size) || 14) * scale, fontWeight: fontWeightOf(props.FontWeight ?? props.Weight),
        padding: [props.PaddingTop, props.PaddingRight, props.PaddingBottom, props.PaddingLeft].map(v => `${Number(v) || 0}px`).join(' '),
    };
};

/** A value that starts from the control's Default, changes with the person, and goes back when Default or Reset() says so. */
function useChosen<T>(props: any, initial: T, same: string): [T, (v: T) => void] {
    const [value, setValue] = React.useState<T>(props._live && '_v' in props._live && props._live._from === same ? props._live._v : initial);
    const key = `${props._resets}\n${same}`;
    const last = React.useRef(key);
    React.useEffect(() => { if (last.current !== key) { last.current = key; setValue(initial); props._setLive?.(null); } /* eslint-disable-next-line */ }, [key]);
    return [value, setValue];
}
/** Tells the app about the new value, then runs the control's formula. */
const choose = (props: any, same: string, value: any, live: any, ...formulas: any[]) => {
    const wanted = formulas.filter(Boolean);
    props._setLive?.({ ...live, _v: value, _from: same }, wanted.length > 0);
    wanted.forEach(f => act(props, f, live));
};

export const HtmlRenderer: React.FC<P> = ({ props }) => {
    const box = useBox(props);
    const html = React.useMemo(() => safeHtml(props.HtmlText), [props.HtmlText]);
    return <div style={{ ...box, overflow: 'auto', cursor: props.OnSelect ? 'pointer' : undefined }} onClick={props.OnSelect ? () => act(props, props.OnSelect) : undefined} dangerouslySetInnerHTML={{ __html: html }} />;
};

export const CheckboxRenderer: React.FC<P> = ({ props }) => {
    const box = useBox(props);
    const initial = Boolean(props.Checked ?? props.Default), same = String(initial);
    const [on, setOn] = useChosen(props, initial, same);
    return (
        <label style={{ ...box, display: 'flex', alignItems: vAlignOf(props.VerticalAlign), gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={on} disabled={isOff(props)} aria-label={props.AccessibleLabel || undefined}
                style={{ width: Number(props.CheckboxSize) || 20, height: Number(props.CheckboxSize) || 20, flex: '0 0 auto', margin: 0, accentColor: props.CheckmarkFill && !/^(white|#fff)/i.test(props.CheckmarkFill) ? props.CheckmarkFill : undefined }}
                onChange={e => { const next = e.target.checked; setOn(next); choose(props, same, next, { Value: next, Checked: next }, next ? props.OnCheck : props.OnUncheck, props.OnChange, props.OnSelect); }} />
            <span>{toDisplay(props.Text ?? props.Label)}</span>
        </label>
    );
};

export const SliderRenderer: React.FC<P> = ({ props }) => {
    const initial = Number(props.Default ?? props.Value ?? props.Min) || 0, same = String(initial);
    const [value, setValue] = useChosen(props, initial, same);
    const upright = /vertical/i.test(String(props.Layout ?? ''));
    return (
        <input type="range" min={Number(props.Min) || 0} max={props.Max == null ? 100 : Number(props.Max)} step={Number(props.Step) || 1} value={value} disabled={isOff(props)} aria-label={props.AccessibleLabel || undefined} title={String(value)}
            style={{ width: '100%', height: '100%', margin: 0, accentColor: props.ValueFill || undefined, ...(upright ? { writingMode: 'vertical-lr', direction: 'rtl' } as React.CSSProperties : {}) }}
            onChange={e => { const next = Number(e.target.value); setValue(next); choose(props, same, next, { Value: next }, props.OnChange); }}
            onClick={() => act(props, props.OnSelect, { Value: value })} />
    );
};

export const RatingRenderer: React.FC<P> = ({ props }) => {
    const initial = Number(props.Default) || 0, same = String(initial);
    const [value, setValue] = useChosen(props, initial, same);
    const max = Math.min(50, Number(props.Max) || 5);
    return (
        <div role="radiogroup" aria-label={props.AccessibleLabel || undefined} style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', background: props.Fill || undefined }}>
            {Array.from({ length: max }, (_, i) => (
                <button key={i} role="radio" aria-checked={value === i + 1} aria-label={String(i + 1)} disabled={isOff(props)}
                    onClick={() => { const next = value === i + 1 ? 0 : i + 1; setValue(next); choose(props, same, next, { Value: next }, props.OnChange, props.OnSelect); }}
                    style={{ flex: 1, minWidth: 0, height: '100%', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: Math.min(Number(props.Height) || 30, (Number(props.Width) || 200) / max) * 0.9, lineHeight: 1, color: i < value ? props.RatingFill || '#f2c811' : '#c8c8c8' }}>★</button>
            ))}
        </div>
    );
};

/** Radio buttons, a tab list and a list box: every choice is on the screen. */
export const ChoicesRenderer: React.FC<P & { as: 'radio' | 'tabs' | 'list' }> = ({ props, as }) => {
    const box = useBox(props);
    const rows = choicesOf(props);
    const many = as === 'list' && props.SelectMultiple !== false;
    const start = props.DefaultSelectedItems != null ? defaultChoices(props) : props.Default != null && props.Default !== '' || as === 'tabs' ? [defaultChoice(props)].filter(r => r != null) : [];
    const same = start.map(r => choiceText(r, props)).join('\n');
    const [chosen, setChosen] = useChosen<string[]>(props, same ? same.split('\n') : [], same);
    const pick = (row: any) => {
        const text = choiceText(row, props);
        const next = many ? (chosen.includes(text) ? chosen.filter(t => t !== text) : [...chosen, text]) : [text];
        setChosen(next);
        const items = rows.filter(r => next.includes(choiceText(r, props)));
        const last = items[items.length - 1] ?? null;
        choose(props, same, next, { Selected: last, SelectedItems: items, SelectedText: { Value: choiceText(last, props) } }, props.OnChange, props.OnSelect);
    };
    const across = as === 'tabs' || /horizontal/i.test(String(props.Layout ?? ''));
    return (
        <div role={as === 'radio' ? 'radiogroup' : as === 'tabs' ? 'tablist' : 'listbox'} aria-label={props.AccessibleLabel || undefined} style={{ ...box, overflow: 'auto', display: 'flex', flexDirection: across ? 'row' : 'column', flexWrap: across && as === 'radio' ? 'wrap' : undefined, gap: as === 'list' ? 0 : 8 }}>
            {rows.map((row, i) => {
                const text = choiceText(row, props), on = chosen.includes(text);
                if (as === 'radio') return <label key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}><input type="radio" checked={on} disabled={isOff(props)} onChange={() => pick(row)} style={{ margin: 0, width: Number(props.RadioSize) || 18, height: Number(props.RadioSize) || 18, flex: '0 0 auto' }} />{text}</label>;
                return <div key={i} role={as === 'tabs' ? 'tab' : 'option'} aria-selected={on} onClick={isOff(props) ? undefined : () => pick(row)} style={{ padding: '6px 10px', cursor: 'pointer', whiteSpace: 'nowrap', ...(as === 'tabs' ? { borderBottom: on ? '3px solid #0f6cbd' : '3px solid transparent', fontWeight: on ? 600 : undefined } : on ? { background: props.SelectionFill || '#0078d4', color: props.SelectionColor || '#fff' } : {}) }}>{text}</div>;
            })}
        </div>
    );
};

/** Counts from 0 to Duration in milliseconds and runs OnTimerEnd. */
export const TimerRenderer: React.FC<P> = ({ props }) => {
    const box = useBox(props);
    const duration = Math.max(50, props.Duration == null ? 60000 : Number(props.Duration) || 0);
    const [running, setRunning] = React.useState(false);
    const elapsed = React.useRef(0);
    const now = React.useRef(props);
    React.useLayoutEffect(() => { now.current = props; });
    const asked = props.Start === true;
    const before = React.useRef<boolean | null>(null), itself = props.AutoStart === true, was = React.useRef<boolean | null>(null);
    React.useEffect(() => {
        if (before.current === asked) return;
        const auto = before.current === null && itself;
        before.current = asked;
        setRunning(asked || auto);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [asked]);
    // Many apps let AutoStart turn true when a screen is ready, to start the timer then.
    React.useEffect(() => {
        const late = was.current === false && itself;
        was.current = itself;
        if (late) setRunning(true);
    }, [itself]);
    const again = `${props.Reset === true}:${props._resets}`;
    React.useEffect(() => { elapsed.current = 0; now.current._setLive?.({ Value: 0 }, true); }, [again]);
    React.useEffect(() => {
        if (!running) return;
        act(now.current, now.current.OnTimerStart);
        let from = Date.now() - elapsed.current;
        let shown = 0;
        const id = window.setInterval(() => {
            const p = now.current;
            elapsed.current = Math.min(duration, Date.now() - from);
            const done = elapsed.current >= duration;
            if (done || (p._watched && Date.now() - shown > 200)) { shown = Date.now(); p._setLive?.({ Value: elapsed.current }, done && Boolean(p.OnTimerEnd)); }
            if (!done) return;
            if (p.Repeat === true) { from = Date.now(); elapsed.current = 0; }
            else { window.clearInterval(id); setRunning(false); elapsed.current = 0; }
            act(p, p.OnTimerEnd);
        }, Math.min(100, duration));
        return () => window.clearInterval(id);
    }, [running, duration]);
    return <button onClick={() => { setRunning(r => !r); act(props, props.OnSelect); }} disabled={isOff(props)} style={{ ...box, cursor: 'pointer', border: border(props) ?? 'none', textAlign: textAlignOf(props.Align ?? 'center'), borderRadius: px(props.RadiusTopLeft) }}>{toDisplay(props.Text)}</button>;
};

export const ProgressRenderer: React.FC<P> = ({ props }) => {
    const max = Number(props.Max) || 100, value = props.Value == null ? null : Number(props.Value);
    return <div role="progressbar" aria-valuemax={max} aria-valuenow={value ?? undefined} style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center' }}>
        <div style={{ width: '100%', height: Math.min(Number(props.Height) || 4, 8), background: '#e1e1e1', borderRadius: 4, overflow: 'hidden' }}><div style={{ height: '100%', width: `${value == null || props.Indeterminate ? 40 : Math.max(0, Math.min(100, value / max * 100))}%`, background: props.ProgressColor || props.BarColor || '#0f6cbd' }} /></div>
    </div>;
};
export const SpinnerRenderer: React.FC<P> = ({ props }) => <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spinner label={toDisplay(props.Label) || undefined} /></div>;

export const LinkRenderer: React.FC<P> = ({ props }) => {
    const box = useBox(props);
    return <button style={{ ...box, background: 'none', border: 'none', padding: 0, textAlign: textAlignOf(props.Align ?? props.Alignment), color: props.Color || '#0f6cbd', textDecoration: 'underline', cursor: 'pointer' }}
        onClick={() => (props.OnSelect ? act(props, props.OnSelect) : props.URL ? act(props, `=Launch(${JSON.stringify(String(props.URL))})`) : undefined)}>{toDisplay(props.Text)}</button>;
};
export const BadgeRenderer: React.FC<P> = ({ props }) => {
    const box = useBox(props);
    return <div style={{ ...box, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999, background: props.Fill || props.BackgroundColor || '#0f6cbd', color: props.Color || props.FontColor || '#fff' }}>{toDisplay(props.Text ?? props.Content)}</div>;
};

const POINTS_OF: Record<string, string> = {
    triangle: '0,100 100,100 0,0', pentagon: '50,0 100,38 81,100 19,100 0,38', hexagon: '25,0 75,0 100,50 75,100 25,100 0,50', octagon: '30,0 70,0 100,30 100,70 70,100 30,100 0,70 0,30',
    star: '50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35', arrow: '0,35 60,35 60,0 100,50 60,100 60,65 0,65', nextarrow: '0,35 60,35 60,0 100,50 60,100 60,65 0,65', backarrow: '100,35 40,35 40,0 0,50 40,100 40,65 100,65',
};
export const ShapeRenderer: React.FC<P & { kind: string }> = ({ props, kind }) => {
    const points = POINTS_OF[Object.keys(POINTS_OF).find(k => kind.toLowerCase().includes(k)) ?? 'triangle'];
    return <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: '100%', height: '100%', transform: props.Rotation ? `rotate(${props.Rotation}deg)` : undefined, cursor: props.OnSelect ? 'pointer' : undefined }} onClick={() => act(props, props.OnSelect)}><polygon points={points} fill={props.Fill || 'transparent'} /></svg>;
};

/** The colours Power Apps gives a chart that names none. */
const SERIES = ['#3860b2', '#4982cb', '#36afd2', '#f67c10', '#a7348b', '#28a745', '#e0a800', '#6c757d'];
interface Series { labels: string[]; series: { name: string; values: number[] }[]; }
/** Which columns a chart draws: the first text column names the points, the number columns are the series. */
function chartData(items: any, wanted: number): Series {
    const rows: any[] = Array.isArray(items) ? items.slice(0, 200) : [];
    const columns = [...new Set(rows.slice(0, 20).flatMap(r => Object.keys(r ?? {})))].filter(c => !/^(id|_|\{)/i.test(c));
    const isNumber = (c: string) => rows.some(r => typeof r?.[c] === 'number') || rows.every(r => r?.[c] == null || (r[c] !== '' && typeof r[c] === 'string' && !isNaN(Number(r[c]))));
    const label = columns.find(c => !isNumber(c)) ?? columns[0];
    return { labels: rows.map(r => toDisplay(r?.[label])), series: columns.filter(c => c !== label && isNumber(c)).slice(0, Math.max(1, wanted)).map(name => ({ name, values: rows.map(r => Number(r[name]) || 0) })) };
}
const colorsOf = (props: any): string[] => { const own = (Array.isArray(props.ItemColorSet) ? props.ItemColorSet : []).map((c: any) => (typeof c === 'string' ? c : c?.Value)).filter((c: any) => typeof c === 'string'); return own.length ? own : SERIES; };

export const ChartRenderer: React.FC<P & { kind: 'pie' | 'bar' | 'line' }> = ({ props, kind }) => {
    const { labels, series } = React.useMemo(() => chartData(props.Items, Number(props.NumberOfSeries) || 1), [props.Items, props.NumberOfSeries]);
    const colors = colorsOf(props), w = Number(props.Width) || 300, h = Number(props.Height) || 200;
    const text = { fill: props.Color || '#323338', fontSize: Number(props.Size) || 11, fontFamily: props.Font || undefined };
    if (!series.length || !labels.length) return <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#767676', fontSize: 12 }}>No data</div>;
    if (kind === 'pie') {
        const values = series[0].values.map(v => Math.max(0, v)), total = values.reduce((a, b) => a + b, 0) || 1, r = Math.min(w, h) / 2 - 4;
        let at = -Math.PI / 2;
        return <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={props.AccessibleLabel || labels.map((l, i) => `${l} ${values[i]}`).join(', ')}>
            {values.map((v, i) => {
                const from = at, to = (at += v / total * 2 * Math.PI), mid = (from + to) / 2;
                const p = (a: number, q = r) => `${w / 2 + Math.cos(a) * q},${h / 2 + Math.sin(a) * q}`;
                const [x, y] = p(mid, r * 0.65).split(',');
                return <g key={i}>{v === total ? <circle cx={w / 2} cy={h / 2} r={r} fill={colors[i % colors.length]} /> : <path d={`M${w / 2},${h / 2} L${p(from)} A${r},${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${p(to)} Z`} fill={colors[i % colors.length]}><title>{labels[i]}: {v}</title></path>}
                    {props.ShowLabels !== false && v / total > 0.04 && <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" {...text}>{v}</text>}</g>;
            })}
        </svg>;
    }
    const top = Math.max(1, ...series.flatMap(s => s.values)), low = Math.min(0, ...series.flatMap(s => s.values));
    const left = 34, foot = 22, inner = { w: Math.max(10, w - left - 6), h: Math.max(10, h - foot - 8) };
    const y = (v: number) => 8 + inner.h * (1 - (v - low) / (top - low)), step = inner.w / labels.length;
    return <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={props.AccessibleLabel || undefined}>
        {[low, (top + low) / 2, top].map((v, i) => <g key={i}><line x1={left} x2={w - 6} y1={y(v)} y2={y(v)} stroke="#d0d0d0" strokeWidth={1} /><text x={left - 4} y={y(v)} textAnchor="end" dominantBaseline="middle" {...text}>{Math.round(v * 10) / 10}</text></g>)}
        {kind === 'bar' ? series.map((s, k) => s.values.map((v, i) => <rect key={`${k}-${i}`} x={left + i * step + step * 0.1 + k * step * 0.8 / series.length} width={Math.max(1, step * 0.8 / series.length - 1)} y={Math.min(y(v), y(0))} height={Math.abs(y(v) - y(0))} fill={colors[(series.length > 1 ? k : i) % colors.length]}><title>{labels[i]}: {v}</title></rect>))
            : series.map((s, k) => <polyline key={k} fill="none" stroke={colors[k % colors.length]} strokeWidth={2} points={s.values.map((v, i) => `${left + (i + 0.5) * step},${y(v)}`).join(' ')} />)}
        {labels.map((l, i) => (labels.length <= 14 || i % Math.ceil(labels.length / 14) === 0) && <text key={i} x={left + (i + 0.5) * step} y={h - 6} textAnchor="middle" {...text}>{l.length > step / 6 ? `${l.slice(0, Math.max(1, Math.floor(step / 7)))}…` : l}</text>)}
    </svg>;
};
export const LegendRenderer: React.FC<P> = ({ props }) => {
    const box = useBox(props), colors = colorsOf(props);
    const names: string[] = Array.isArray(props.Items) ? props.Items.map((r: any) => choiceText(r, {})) : [];
    return <div style={{ ...box, overflow: 'auto' }}>{names.map((n, i) => <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, flex: '0 0 auto', background: colors[i % colors.length] }} />{n}</div>)}</div>;
};

export interface TableColumn { name: string; title: string; width: number; cell: (row: any) => string; }
export const DataTableRenderer: React.FC<P & { columns: TableColumn[] }> = ({ props, columns }) => {
    const box = useBox(props);
    const rows: any[] = Array.isArray(props.Items) ? props.Items : [];
    const shown = columns.length ? columns : [...new Set(rows.slice(0, 5).flatMap(r => Object.keys(r ?? {})))].slice(0, 8).map(c => ({ name: c, title: c, width: 150, cell: (r: any) => toDisplay(r?.[c]) }));
    const [at, setAt] = React.useState<any>(null);
    return <div style={{ ...box, overflow: 'auto' }}><table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: shown.reduce((n, c) => n + c.width, 0), font: 'inherit' }}>
        <thead><tr>{shown.map(c => <th key={c.name} style={{ width: c.width, textAlign: 'left', padding: '8px 10px', background: props.HeadingFill || '#f3f2f1', color: props.HeadingColor || undefined, position: 'sticky', top: 0, fontWeight: fontWeightOf(props.HeadingFontWeight ?? 'Semibold') }}>{c.title}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 500).map((row, i) => <tr key={i} onClick={() => { setAt(row); props._setLive?.({ Selected: row }, Boolean(props.OnSelect)); act(props, props.OnSelect, { Selected: row }); }} style={{ borderTop: '1px solid #e1dfdd', cursor: 'pointer', ...(at === row ? { background: props.SelectedFill || '#deecf9', color: props.SelectedColor || undefined } : {}) }}>
            {shown.map(c => <td key={c.name} style={{ padding: '8px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.cell(row)}</td>)}</tr>)}</tbody>
    </table></div>;
};

export const RichTextRenderer: React.FC<P> = ({ props }) => {
    const initial = safeHtml(props.Default);
    const box = React.useRef<HTMLDivElement>(null);
    const key = `${props._resets}\n${initial}`;
    React.useEffect(() => { if (box.current) box.current.innerHTML = initial; props._setLive?.({ HtmlText: initial }, true); /* eslint-disable-next-line */ }, [key]);
    return <div ref={box} role="textbox" aria-multiline contentEditable={!isOff(props)} suppressContentEditableWarning onBlur={() => { const live = { HtmlText: safeHtml(box.current?.innerHTML) }; props._setLive?.(live, Boolean(props.OnChange)); act(props, props.OnChange, live); }}
        style={{ width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'auto', background: '#fff', border: '1px solid #c8c6c4', padding: 8, fontSize: 14 }} />;
};

export const MediaRenderer: React.FC<P & { video?: boolean }> = ({ props, video }) => {
    const given = props.Media ?? props.StreamURL ?? props.StreamUrl;
    const src = typeof given === 'string' && /^(https?:|blob:|data:(audio|video)\/)/i.test(given) ? given : undefined;
    // YouTube and Stream give a page, not a film. YouTube has a player for other sites; Stream asks people to sign in there.
    const tube = video && src ? /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i.exec(src)?.[1] : undefined, page = video && src && !tube && /microsoftstream\.com|\.sharepoint\.com|stream\.office\.com/i.test(src) ? src : undefined;
    const ref = React.useRef<HTMLMediaElement>(null);
    React.useEffect(() => { const m = ref.current; if (!m) return; if (props.Start === true) m.play().catch(() => { /* the browser wants a press first */ }); else m.pause(); }, [props.Start, src]);
    const shared = { src, controls: props.ShowControls !== false, loop: props.Loop === true, style: { width: '100%', height: '100%' } as React.CSSProperties, onEnded: () => act(props, props.OnEnd) };
    if (tube) return <iframe src={`https://www.youtube-nocookie.com/embed/${tube}`} title={toDisplay(props.AccessibleLabel) || 'Video'} allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen style={{ width: '100%', height: '100%', border: 0 }} />;
    if (page) return <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1b1a19', color: '#fff', fontSize: 14 }}><a href={page} target="_blank" rel="noopener noreferrer" style={{ color: '#a9d3f2' }}>▶ Open the video in Microsoft Stream</a></div>;
    return video ? <video ref={ref as React.RefObject<HTMLVideoElement>} {...shared} /> : <audio ref={ref as React.RefObject<HTMLAudioElement>} {...shared} />;
};
