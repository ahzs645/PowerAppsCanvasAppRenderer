/**
 * Runs a code component from the package in a sealed frame. The frame has no network, no storage
 * and no way to the player or the app: only plain values go in and come out.
 */
import React from 'react';
import hostCode from '../../codehost/host.js?raw';
import { NUMBERS, rawValue, YES_NO, type CodeComponent } from '../../utils/codeComponents';
import { isOff } from './BasicRenderers';

// Nothing may be fetched, and the frame may not go to another address either: that is what `frame-src` on the outer frame is for.
const RULES = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; frame-src 'none'; form-action 'none'; base-uri 'none'";
const quote = (html: string) => html.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const head = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}">`;
const INNER = `${head}<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;font-family:"Segoe UI",Inter,system-ui,sans-serif;font-size:14px}</style><body><script>${hostCode}</script>`;
const OUTER = `${head}<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}iframe{border:0;width:100%;height:100%;display:block}</style><iframe sandbox="allow-scripts" title="Component" srcdoc="${quote(INNER)}"></iframe>`;

const library = new Map<string, Promise<string>>();
const fetched = (file: string) => { let text = library.get(file); if (!text) library.set(file, text = fetch(`${import.meta.env.BASE_URL}code-components/${file}`).then(r => { if (!r.ok) throw new Error(`${file} is missing`); return r.text(); })); return text; };
/** The libraries that Power Apps offers and this code asks for. */
async function librariesFor(code: string): Promise<{ names: string[]; scripts: string[]; lacks: string[] }> {
    const names = [...new Set(code.match(/\b(?:Reactv\d+|ReactDOMv\d+|FluentUIReactv\d+)\b/g) ?? [])];
    const lacks = names.filter(n => /^FluentUIReactv9/.test(n)), fluent = names.some(n => /^FluentUIReactv8/.test(n));
    const react = names.length > 0 || /=\s*React(?:DOM)?\s*[,;}]/.test(code);
    return { names, lacks, scripts: await Promise.all([...(react ? ['react-16.14.0.js', 'react-dom-16.14.0.js'] : []), ...(fluent ? ['fluentui-react-8.125.5.js'] : [])].map(fetched)) };
}

/** A copy with only what can be sent: no functions, no loops, and pictures of the app as data. */
const pictures = new Map<string, string | null>();
function plain(value: any, wanted: Set<string>, deep = 0): any {
    if (typeof value === 'string') { if (!value.startsWith('blob:')) return value; const known = pictures.get(value); if (known === undefined) wanted.add(value); return known ?? null; }
    if (value === undefined || typeof value === 'function' || deep > 6) return null;
    if (value === null || typeof value !== 'object' || value instanceof Date) return value;
    if (Array.isArray(value)) return value.slice(0, 2000).map(v => plain(v, wanted, deep + 1));
    return Object.fromEntries(Object.entries(value).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, plain(v, wanted, deep + 1)]));
}
const asData = async (address: string) => {
    try {
        const blob = await (await fetch(address)).blob();
        pictures.set(address, await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(blob); }));
    } catch { pictures.set(address, null); }
};

const KINDS: Record<number, string> = { 1: 'Enum', 5: 'Object', 7: 'SingleLine.URL', 12: 'Multiple' };

export const CodeComponentRenderer: React.FC<{ props: any; onProblem: (text: string) => void }> = ({ props, onProblem }) => {
    const code: CodeComponent = props._Code;
    const frame = React.useRef<HTMLIFrameElement>(null), space = React.useRef<HTMLDivElement>(null);
    const [ready, setReady] = React.useState(0);
    const [open, setOpen] = React.useState(false);
    const [why, setWhy] = React.useState('');
    const [, setPictures] = React.useState(0);
    const [stage, setStage] = React.useState<{ x: number; y: number; w: number; h: number } | null>(null);
    const latest = React.useRef(props);
    const live = React.useRef<Record<string, any>>({});
    React.useLayoutEffect(() => { latest.current = props; });
    const inside = () => frame.current?.contentWindow?.frames[0];
    const fail = React.useCallback((text: string) => { setWhy(text); onProblem(`The code of ${code.name} stopped: ${text}`); }, [code, onProblem]);

    // The frame is as large as the app, with the component at its place, so a menu that opens outside the component's box has room.
    React.useLayoutEffect(() => {
        const el = space.current, app = el?.closest<HTMLElement>('[data-app-stage]');
        if (!el) return;
        const place = () => {
            const mine = el.getBoundingClientRect(), all = app?.getBoundingClientRect(), scale = app && all && app.offsetWidth ? all.width / app.offsetWidth || 1 : 1;
            const next = { x: Math.round((mine.left - (all?.left ?? mine.left)) / scale), y: Math.round((mine.top - (all?.top ?? mine.top)) / scale), w: app?.offsetWidth ?? el.offsetWidth, h: app?.offsetHeight ?? el.offsetHeight };
            setStage(was => (was && was.x === next.x && was.y === next.y && was.w === next.w && was.h === next.h ? was : next));
        };
        place();
        const watch = new ResizeObserver(place); watch.observe(el); if (app) watch.observe(app);
        document.addEventListener('scroll', place, true);
        return () => { watch.disconnect(); document.removeEventListener('scroll', place, true); };
    }, []);

    React.useEffect(() => {
        const hear = async (e: MessageEvent) => {
            if (!e.data || e.data.player !== 'code' || !frame.current || e.source !== inside()) return;
            const m = e.data, now = latest.current;
            const keep = (values: Record<string, any>) => { live.current = { ...live.current, ...values }; now._setLive({ ...live.current }); };
            const act = (formula: any) => { if (formula && now._onAction && !isOff(now)) now._onAction(formula, now._itemContext, { ...now, ...live.current }); };
            const rowsOf = (set: string) => { const s = code.dataSets.find(d => d.name === set); return { s, rows: s && Array.isArray(now[s.property]) ? now[s.property] : [] }; };
            if (m.t === 'ready') {
                try {
                    const [{ code: text, css, strings }] = [await code.load()], { names, scripts, lacks } = await librariesFor(text);
                    if (lacks.length) fail(`it needs ${lacks.join(', ')}, which the player does not have.`);
                    inside()?.postMessage({ t: 'start', name: code.name, virtual: code.virtual, scripts, names, code: text, css, strings, events: code.events, properties: code.properties.map(p => ({ name: p.name, options: p.options, kind: NUMBERS.has(p.type) ? 'Decimal' : YES_NO.has(p.type) ? 'TwoOptions' : KINDS[p.type] ?? 'SingleLine.Text' })) }, '*');
                    setReady(n => n + 1);
                } catch (error) { fail(String((error as Error)?.message ?? error)); }
            } else if (m.t === 'out') {
                const told = Object.fromEntries(Object.entries(m.values ?? {}).filter(([k]) => code.properties.some(p => p.name === k)));
                if (Object.entries(told).every(([k, v]) => JSON.stringify(live.current[k]) === JSON.stringify(v))) return;
                keep(told); act(now.OnChange);
            } else if (m.t === 'pick') {
                const { s, rows } = rowsOf(m.set), picked = (Array.isArray(m.ids) ? m.ids : []).map((id: string) => rows[Number(id)]).filter(Boolean);
                if (s) { keep({ [s.selected]: picked[picked.length - 1] ?? null, [s.selectedItems]: picked }); act(now.OnChange); }
            } else if (m.t === 'open') {
                const { s, rows } = rowsOf(m.set);
                if (s && m.id != null && rows[Number(m.id)]) keep({ [s.selected]: rows[Number(m.id)] });
                act(now.OnSelect);
            } else if (m.t === 'event' && code.events.includes(m.name)) act(now[m.name]);
            else if (m.t === 'layer') setOpen(m.on === true);
            else if (m.t === 'launch' && navigator.userActivation?.isActive !== false) act(`Launch(${JSON.stringify(String(m.url)).replace(/\\"/g, '""')})`);
            else if (m.t === 'failed') fail(String(m.why));
        };
        window.addEventListener('message', hear);
        return () => window.removeEventListener('message', hear);
    }, [code, fail]);

    // Chromium keeps a frame that becomes fixed cut off at its old place until the box around it is laid out once more.
    React.useEffect(() => {
        const el = space.current;
        if (!open || !el) return;
        const id = requestAnimationFrame(() => { el.style.position = 'static'; });
        return () => { cancelAnimationFrame(id); el.style.position = 'relative'; };
    }, [open]);

    // Resetting the control starts the component again.
    const resets = props._resets;

    React.useEffect(() => {
        if (!ready || !stage || !space.current) return;
        const wanted = new Set<string>();
        const values = Object.fromEntries(code.properties.filter(p => !p.output).map(p => [p.name, plain(rawValue(p, p.bound && p.name in live.current && !(p.name in props) ? live.current[p.name] : props[p.name]), wanted)]));
        const sets = code.dataSets.map(s => ({ name: s.name, rows: plain(Array.isArray(props[s.property]) ? props[s.property] : [], wanted), aliases: Object.fromEntries(s.aliases.map(a => [a, typeof props[a] === 'string' ? props[a] : null])) }));
        try { inside()?.postMessage({ t: 'view', values, sets, size: { w: space.current.offsetWidth, h: space.current.offsetHeight }, place: { x: stage.x, y: stage.y }, off: isOff(props) }, '*'); } catch (error) { onProblem(`${code.name} could not be given its values: ${(error as Error).message}`); }
        if (wanted.size) void Promise.all([...wanted].slice(0, 200).map(asData)).then(() => setPictures(n => n + 1));
    });

    return <div ref={space} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'clip' }} data-code-component={code.name}>
        {stage && <iframe key={resets} ref={frame} sandbox="allow-scripts" referrerPolicy="no-referrer" title={code.name} srcDoc={OUTER}
            style={{ position: open ? 'fixed' : 'absolute', left: open ? 0 : -stage.x, top: open ? 0 : -stage.y, width: stage.w, height: stage.h, border: 0, background: 'transparent', zIndex: open ? 1000 : undefined }} />}
        {why && <span role="note" title={why} style={{ position: 'absolute', right: 2, bottom: 2, background: '#fff4ce', color: '#323130', border: '1px solid #c8a200', borderRadius: 3, font: '11px system-ui', padding: '1px 5px', maxWidth: '96%', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>Code stopped: {why}</span>}
    </div>;
};
