import React from 'react';
import { FluentProvider, webLightTheme, Switch } from '@fluentui/react-components';
import { PowerFxProvider } from './context/PowerFxContext';
import { startScreenOf, type PlayerUser } from './utils/run';
import { TextScaleContext, POINTS } from './context/TextScaleContext';
import { RunPanel, ProblemsPanel, type RunSettings } from './components/RunPanels';
import type { Store } from './utils/powerfx';
import { InspectContext } from './context/InspectContext';
import ControlMapper from './components/ControlMapper';
import { ErrorBoundary } from './components/ErrorBoundary';
import { parsePowerYAML, extractOnStart, declaredNames, namesOfControls, loadAppFromFiles, type LoadedApp } from './utils/parser';
import { parseConnectionsConfig, type ConnectionsConfig } from './utils/connections';
import defaultYaml from './default.yaml?raw';
import defaultConnections from './default-connections.json';
import { fetchRemoteApp, readLinkOptions } from './utils/remoteApp';
import { folderOf, unpackedApps } from './utils/unpacked';
import type { Zip } from './utils/zip';
import { openPackage } from './utils/msapp';

interface AppState extends LoadedApp { title: string; }

const CONN_RE = /(^|\/)connections\.json$/i; // a fake-connections config dropped with the app
const DEFAULT_CONN_TEXT = JSON.stringify(defaultConnections, null, 2);

interface Size { w: number; h: number; }
const SIZE_PRESETS: { label: string; w: number; h: number }[] = [
    { label: 'Tablet 16:9 — 1366×768', w: 1366, h: 768 },
    { label: 'Tablet 3:2 — 1366×910', w: 1366, h: 910 },
    { label: 'Tablet 4:3 — 1024×768', w: 1024, h: 768 },
    { label: 'Web — 1920×1080', w: 1920, h: 1080 },
    { label: 'Phone — 640×1136', w: 640, h: 1136 },
    { label: 'Phone small — 360×640', w: 360, h: 640 },
];
const ZOOM_OPTIONS: { label: string; value: 'fit' | number }[] = [
    { label: 'Fit', value: 'fit' },
    { label: '100%', value: 1 },
    { label: '75%', value: 0.75 },
    { label: '50%', value: 0.5 },
    { label: '33%', value: 0.33 },
];
const inputStyle: React.CSSProperties = { background: '#1c2030', color: '#e8eaed', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '4px 6px', fontSize: 12 };

const PA_RE = /\.pa\.ya?ml$/i;
/** A dropped or chosen folder that holds an app unpacked in the older format. */
const unpackedIn = (files: { path: string; file: File }[]): Zip | null => { const folder = folderOf(files); return unpackedApps(folder.names).length ? folder : null; };
const PACKAGE_RE = /\.(msapp|zip)$/i;

// Recursively collect *.pa.yaml + connections.json files from a drag-drop DataTransfer.
async function filesFromDataTransfer(dt: DataTransfer): Promise<{ files: { name: string; text: string }[]; packed: File | null; unpacked: Zip | null }> {
    const out: File[] = [], places = new Map<File, string>();
    const roots = Array.from(dt.items || [])
        .map(it => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null))
        .filter(Boolean) as any[];

    const readEntry = (entry: any): Promise<File[]> => new Promise(resolve => {
        if (entry.isFile) entry.file((f: File) => { places.set(f, entry.fullPath); resolve([f]); }, () => resolve([]));
        else if (entry.isDirectory) {
            const reader = entry.createReader();
            const acc: any[] = [];
            const readBatch = () => reader.readEntries(async (batch: any[]) => {
                if (!batch.length) { const nested = await Promise.all(acc.map(readEntry)); resolve(nested.flat()); }
                else { acc.push(...batch); readBatch(); }
            }, () => resolve([]));
            readBatch();
        } else resolve([]);
    });

    if (roots.length) { const nested = await Promise.all(roots.map(readEntry)); out.push(...nested.flat()); }
    else out.push(...Array.from(dt.files || []));

    const wanted = out.filter(f => (PA_RE.test(f.name) || CONN_RE.test(f.name)) && !f.name.startsWith('_'));
    const unpacked = unpackedIn(out.map(file => ({ path: places.get(file) ?? file.name, file })));
    return { unpacked, files: await Promise.all(wanted.map(async f => ({ name: f.name, text: await f.text() }))), packed: wanted.length ? null : out.find(f => PACKAGE_RE.test(f.name)) ?? null };
}

const Preview: React.FC = () => {
    // ?app=, ?screen=, ?size= and ?embed= (see utils/remoteApp.ts). Read once: the page is the app's host.
    const link = React.useMemo(() => readLinkOptions(), []);
    const [remote, setRemote] = React.useState<{ url: string; origin: string; foreign: boolean } | null>(null);
    const [status, setStatus] = React.useState<'ready' | 'loading' | 'failed'>(link.app ? 'loading' : 'ready');

    const initialApp = React.useMemo<AppState>(() => {
        const screens = parsePowerYAML(defaultYaml) || {};
        const names = Object.keys(screens);
        return { screens, onStart: extractOnStart(defaultYaml), names, startScreen: names[0] || null, fileCount: 1, title: 'pt-plan-board (bundled)' };
    }, []);

    const [app, setApp] = React.useState<AppState>(initialApp);
    const [appKey, setAppKey] = React.useState(0);
    const [activeScreen, setActiveScreen] = React.useState<string>(initialApp.startScreen || '');
    const [inspect, setInspect] = React.useState(false);
    const [selectedControlName, setSelectedControlName] = React.useState<string | null>(null);
    const [dragOver, setDragOver] = React.useState(false);
    const [loadError, setLoadError] = React.useState<string | null>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    // The package the app came from, when it holds several apps.
    const [bundle, setBundle] = React.useState<{ buffer: ArrayBuffer | Zip; name: string; apps: string[]; at: number } | null>(null);
    const [note, setNote] = React.useState<string | null>(null);

    // Fake connections / data sources (editable JSON; bundled default to start).
    const [connText, setConnText] = React.useState<string>(DEFAULT_CONN_TEXT);
    const [showConn, setShowConn] = React.useState(false);
    const connConfig = React.useMemo<ConnectionsConfig | null>(() => parseConnectionsConfig(connText), [connText]);
    const connStats = React.useMemo(() => ({
        ds: connConfig?.dataSources ? Object.keys(connConfig.dataSources).length : 0,
        cn: connConfig?.connectorResponses ? Object.keys(connConfig.connectorResponses).length : 0,
    }), [connConfig]);

    // Who runs the app, with which link, and what goes wrong. See components/RunPanels.tsx.
    const [settings, setSettings] = React.useState<RunSettings>({ user: link.user, params: link.params, refuse: {}, points: link.points });
    const [panel, setPanel] = React.useState<'run' | 'problems' | null>(null);
    const [banners, setBanners] = React.useState<{ id: number; text: string; type: string }[]>([]);
    const bannerId = React.useRef(0);
    const storeRef = React.useRef<Store | null>(null);
    const [problems, setProblems] = React.useState<[string, number][]>([]);
    const [refused, setRefused] = React.useState<Store['refused']>([]);
    const trail = React.useRef<string[]>([]); // the screens Back() returns to
    // The data the app has now, when it starts again with it. Null: start from the fake connections.
    const [kept, setKept] = React.useState<Record<string, any[]> | null>(null);
    const running = React.useMemo<ConnectionsConfig | null>(() => {
        if (!connConfig?.dataSources) return connConfig;
        const dataSources = Object.fromEntries(Object.entries(connConfig.dataSources).map(([name, def]) => [name, {
            ...def, ...(kept?.[name] ? { rows: kept[name] } : {}), ...(settings.refuse[name]?.length ? { refuse: settings.refuse[name] } : {}),
        }]));
        return { ...connConfig, dataSources };
    }, [connConfig, kept, settings.refuse]);

    const sizeRef = React.useRef<Size | undefined>(undefined);
    const firstScreen = React.useCallback((loaded: LoadedApp, connections: ConnectionsConfig | null, user: PlayerUser | null, params: Record<string, string>) =>
        (loaded.startFormula && startScreenOf(loaded.startFormula, loaded.names, connections, user, params, sizeRef.current)) || loaded.startScreen || loaded.names[0], []);

    const notify = React.useCallback((text: string, type = 'NotificationType.Information', timeout = 10000) => {
        const id = ++bannerId.current;
        setBanners(all => [...all.slice(-3), { id, text, type: type.replace(/^NotificationType\./, '') }]);
        if (timeout > 0) window.setTimeout(() => setBanners(all => all.filter(b => b.id !== id)), timeout);
    }, []);

    /** Runs the app from the start, as another person or with another link, on the data it has now or on fresh data. */
    const restart = React.useCallback((next: RunSettings, keepData: boolean) => {
        const sources = storeRef.current?.dataSources;
        const rows = keepData && sources ? Object.fromEntries(Object.entries(sources).map(([name, ds]) => [name, JSON.parse(JSON.stringify(ds.rows))])) : null;
        const connections = connConfig && rows ? { ...connConfig, dataSources: Object.fromEntries(Object.entries(connConfig.dataSources ?? {}).map(([name, def]) => [name, { ...def, rows: rows[name] ?? def.rows }])) } : connConfig;
        setSettings(next);
        setKept(rows);
        setBanners([]);
        trail.current = [];
        setActiveScreen(firstScreen(app, connections, next.user, next.params));
        setSelectedControlName(null);
        setAppKey(k => k + 1);
    }, [app, connConfig, firstScreen]);

    const [chosen, setSize] = React.useState<Size>(link.size ?? { w: 1366, h: 768 });
    // The canvas is as large as the room it has, and changes with the window: Power Apps with Scale to fit turned off.
    const [follows, setFollows] = React.useState(link.fill);
    const [zoom, setZoom] = React.useState<'fit' | number>('fit');
    const [avail, setAvail] = React.useState({ w: 1200, h: 700 });
    const stageRef = React.useRef<HTMLDivElement>(null);

    React.useLayoutEffect(() => {
        const pad = link.embed ? 0 : 48;
        const measure = () => { const el = stageRef.current; if (el) setAvail({ w: el.clientWidth - pad, h: el.clientHeight - pad }); };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [link.embed, status]);

    const size: Size = follows ? { w: Math.max(120, Math.floor(avail.w)), h: Math.max(120, Math.floor(avail.h)) } : chosen;
    React.useLayoutEffect(() => { sizeRef.current = size; });
    const scale = follows ? 1 : zoom === 'fit' ? Math.min(1, avail.w / size.w, avail.h / size.h) : zoom;
    const presetMatch = SIZE_PRESETS.find(p => p.w === size.w && p.h === size.h);

    const loadFiles = React.useCallback((files: { name: string; text: string }[], title: string, screen?: string | null) => {
        // A connections.json dropped alongside the app becomes the active fake-connections config.
        const connFile = files.find(f => CONN_RE.test(f.name));
        if (connFile) setConnText(connFile.text);
        const paFiles = files.filter(f => PA_RE.test(f.name));
        if (!paFiles.length) { setLoadError('No .pa.yaml files found in that folder.'); return; }
        const loaded = loadAppFromFiles(paFiles);
        if (!loaded.names.length) { setLoadError('No screens found in those .pa.yaml files.'); return; }
        setLoadError(null);
        setBundle(null);
        setNote(null);
        setApp({ ...loaded, title });
        const connections = connFile ? parseConnectionsConfig(connFile.text) : connConfig;
        setActiveScreen(screen && loaded.names.includes(screen) ? screen : firstScreen(loaded, connections, settings.user, settings.params));
        setSelectedControlName(null);
        setKept(null);
        setBanners([]);
        trail.current = [];
        setAppKey(k => k + 1);
    }, [connConfig, firstScreen, settings.user, settings.params]);

    const loadPackage = React.useCallback(async (buffer: ArrayBuffer | Zip, name: string, which = 0, screen?: string | null) => {
        const { connections, madeUp, answered, others, size: canvas, ...loaded } = await openPackage(buffer, name, which);
        setLoadError(null);
        setApp(old => { for (const url of Object.values(old.media ?? {})) if (url.startsWith('blob:')) URL.revokeObjectURL(url); return loaded; });
        setConnText(JSON.stringify(connections, null, 2));
        if (canvas && !link.size) setSize(canvas);
        // Packaged apps say how large their text is in points.
        const next = { ...settings, points: true, refuse: {} };
        setSettings(next);
        setActiveScreen(screen && loaded.names.includes(screen) ? screen : firstScreen(loaded, connections, next.user, next.params));
        setBundle({ buffer, name, apps: others, at: which });
        const told = [
            madeUp.length ? `the data of ${madeUp.length === 1 ? madeUp[0] : `${madeUp.length} tables`}` : '',
            answered.length ? `what ${answered.length === 1 ? answered[0] : `${answered.length} connectors, flows or AI models`} would answer` : '',
        ].filter(Boolean).join(', or ');
        setNote(told ? `The package does not hold ${told}, so made-up ones stand in. Change them under the sources button.` : null);
        setSelectedControlName(null);
        setKept(null);
        setBanners([]);
        trail.current = [];
        setAppKey(k => k + 1);
    }, [firstScreen, link.size, settings]);
    const tryPackage = React.useCallback(async (read: () => Promise<ArrayBuffer | Zip>, name: string, which = 0) => {
        try { await loadPackage(await read(), name, which); setRemote(null); setStatus('ready'); }
        catch (err) { setLoadError(`Could not open ${name}: ${err instanceof Error ? err.message : String(err)}`); }
    }, [loadPackage]);

    // An app named in the link: fetch it once, on start.
    const loadRef = React.useRef({ loadFiles, loadPackage });
    React.useLayoutEffect(() => { loadRef.current = { loadFiles, loadPackage }; });
    React.useEffect(() => {
        if (!link.app) return;
        let cancelled = false;
        fetchRemoteApp(link.app).then(async found => {
            if (cancelled) return;
            if (found.connectionsText != null) setConnText(found.connectionsText);
            if (!link.size && found.size) setSize(found.size);
            const origin = new URL(found.url).origin;
            setRemote({ url: found.url, origin, foreign: found.foreign });
            if (found.packed) await loadRef.current.loadPackage(found.packed, found.title, 0, link.screen);
            else loadRef.current.loadFiles(found.files, found.title, link.screen ?? found.startScreen);
            document.title = `${found.title} · Canvas App Renderer`;
            setStatus('ready');
        }).catch((err: unknown) => {
            if (cancelled) return;
            setLoadError(`Could not load the app: ${err instanceof Error ? err.message : String(err)}`);
            setStatus('failed');
        });
        return () => { cancelled = true; };
    }, [link]);

    // Keep the open screen in the address, so a link can point at it.
    React.useEffect(() => {
        if (!remote || status !== 'ready' || !activeScreen) return;
        const url = new URL(window.location.href);
        if (url.searchParams.get('screen') === activeScreen) return;
        url.searchParams.set('screen', activeScreen);
        window.history.replaceState(null, '', url.href);
    }, [remote, status, activeScreen]);

    const onDrop = React.useCallback(async (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        try {
            const { files, packed, unpacked } = await filesFromDataTransfer(e.dataTransfer);
            if (unpacked) { await tryPackage(async () => unpacked, 'dropped folder'); return; }
            if (packed) { await tryPackage(() => packed.arrayBuffer(), packed.name); return; }
            setRemote(null);
            loadFiles(files, 'dropped folder');
        } catch (err: any) { setLoadError(String(err?.message || err)); }
    }, [loadFiles, tryPackage]);

    const onPick = React.useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const list = Array.from(e.target.files || []);
        const wanted = list.filter(f => (PA_RE.test(f.name) || CONN_RE.test(f.name)) && !f.name.startsWith('_'));
        const files = await Promise.all(wanted.map(async f => ({ name: f.name, text: await f.text() })));
        const root = (list[0] as any)?.webkitRelativePath?.split('/')[0];
        const unpacked = unpackedIn(list.map(file => ({ path: file.webkitRelativePath || file.name, file })));
        if (unpacked) { e.target.value = ''; await tryPackage(async () => unpacked, root || 'selected folder'); return; }
        setRemote(null);
        setStatus('ready');
        loadFiles(files, root || 'selected folder');
        e.target.value = '';
    }, [loadFiles, tryPackage]);

    const declared = React.useMemo(() => declaredNames(app), [app]);
    const controlNames = React.useMemo(() => namesOfControls(app.screens), [app.screens]);
    const active = app.screens?.[activeScreen] ?? (app.names[0] ? app.screens[app.names[0]] : null);

    return (
        <FluentProvider theme={webLightTheme} style={{ height: '100vh', background: '#1f2430' }}>
            <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
                {!link.embed && <header style={{ height: 48, flex: '0 0 auto', background: '#11141c', color: '#e8eaed', display: 'flex', alignItems: 'center', gap: 14, padding: '0 16px', overflowX: 'auto', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    <strong style={{ fontSize: 14, whiteSpace: 'nowrap' }}>Canvas App Renderer</strong>
                    <span style={{ fontSize: 12, color: '#9aa0ab' }}><span data-app-title>{app.title}</span>{remote && <span title={remote.url}> · from {remote.foreign ? remote.origin : 'this site'}</span>}</span>
                    {app.names.length > 1 && (
                        <select
                            aria-label="Screen"
                            value={activeScreen}
                            onChange={e => { setActiveScreen(e.target.value); setSelectedControlName(null); }}
                            style={{ background: '#1c2030', color: '#e8eaed', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '4px 8px', fontSize: 12 }}
                        >
                            {app.names.map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                    )}
                    {bundle && bundle.apps.length > 1 && (
                        <select aria-label="App in this package" value={bundle.at} onChange={e => void tryPackage(async () => bundle.buffer, bundle.name, Number(e.target.value))} style={{ ...inputStyle, maxWidth: 220 }}>
                            {bundle.apps.map((n, i) => <option key={i} value={i}>{n}</option>)}
                        </select>
                    )}
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
                        {/* Canvas size preset */}
                        <select
                            value={follows ? 'window' : presetMatch ? presetMatch.label : 'custom'}
                            onChange={e => { setFollows(e.target.value === 'window'); const p = SIZE_PRESETS.find(x => x.label === e.target.value); if (p) setSize({ w: p.w, h: p.h }); }}
                            title="Canvas size preset"
                            style={inputStyle}
                        >
                            {SIZE_PRESETS.map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
                            <option value="window">Follow the window</option>
                            <option value="custom" disabled>Custom…</option>
                        </select>
                        {/* Custom width × height */}
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#9aa0ab' }}>
                            <input type="number" min={120} max={4096} value={size.w} disabled={follows}
                                onChange={e => setSize(s => ({ ...s, w: Math.max(120, Number(e.target.value) || 0) }))}
                                style={{ ...inputStyle, width: 64 }} title="Width (px)" />
                            ×
                            <input type="number" min={120} max={4096} value={size.h} disabled={follows}
                                onChange={e => setSize(s => ({ ...s, h: Math.max(120, Number(e.target.value) || 0) }))}
                                style={{ ...inputStyle, width: 64 }} title="Height (px)" />
                        </span>
                        {/* Zoom */}
                        <select
                            value={String(zoom)}
                            onChange={e => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))}
                            title="Zoom"
                            style={inputStyle}
                        >
                            {ZOOM_OPTIONS.map(z => <option key={z.label} value={String(z.value)}>{z.label}{z.value === 'fit' ? ` (${Math.round(scale * 100)}%)` : ''}</option>)}
                        </select>
                        <button
                            onClick={() => setPanel(p => (p === 'run' ? null : 'run'))}
                            title="Who runs the app, the link that opened it, and which saves are refused"
                            style={{ background: panel === 'run' ? '#0f766e' : '#1c2030', color: '#cbd0d8', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '6px 10px', fontSize: 12, cursor: 'pointer', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >Run as {settings.user?.fullName || 'Mock User'}</button>
                        <button
                            onClick={() => setPanel(p => (p === 'problems' ? null : 'problems'))}
                            title="What this renderer could not do for the app"
                            style={{ background: panel === 'problems' ? '#0f766e' : '#1c2030', color: problems.length ? '#fde68a' : '#cbd0d8', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '6px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >{problems.length} problem{problems.length === 1 ? '' : 's'}</button>
                        <button
                            onClick={() => setShowConn(s => !s)}
                            title="Edit fake connections & data sources"
                            style={{ background: showConn ? '#0f766e' : '#1c2030', color: '#cbd0d8', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '6px 10px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >🔌 {connStats.ds} source{connStats.ds === 1 ? '' : 's'}</button>
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 12px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >Open app folder…</button>
                        <button
                            onClick={() => {
                                const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.msapp,.zip' });
                                input.onchange = () => { const f = input.files?.[0]; if (f) void tryPackage(() => f.arrayBuffer(), f.name); };
                                input.click();
                            }}
                            title="A packaged app (.msapp), or a solution .zip that holds one"
                            style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 12px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >Open package…</button>
                        <Switch
                            checked={inspect}
                            onChange={(_e, d) => { setInspect(d.checked); if (!d.checked) setSelectedControlName(null); }}
                            label={<span style={{ color: '#cbd0d8', fontSize: 12, whiteSpace: 'nowrap' }}>Editor focus</span>}
                        />
                    </div>
                    <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={onPick} {...({ webkitdirectory: '', directory: '' } as any)} />
                </header>}

                {remote?.foreign && (
                    <div role="note" style={{ background: '#3b2f0b', color: '#fde68a', fontSize: 12, padding: '6px 16px' }}>
                        Preview of an app from {remote.origin}, not from this site. Do not type anything into it that you would not post publicly.
                    </div>
                )}

                {note && !link.embed && (
                    <div role="note" style={{ background: '#1e293b', color: '#cbd5e1', fontSize: 12, padding: '6px 16px', display: 'flex', gap: 12 }}><span style={{ flex: 1 }}>{note}</span><button onClick={() => setNote(null)} aria-label="Close note" style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>×</button></div>
                )}

                {loadError && status !== 'failed' && (
                    <div style={{ background: '#7f1d1d', color: '#fecaca', fontSize: 12, padding: '6px 16px' }}>{loadError}</div>
                )}

                <div
                    ref={stageRef}
                    style={{ flex: 1, overflow: 'auto', display: 'flex', justifyContent: 'center', alignItems: link.embed ? 'center' : 'flex-start', padding: link.embed ? 0 : 24, position: 'relative' }}
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={e => { if (e.currentTarget === e.target) setDragOver(false); }}
                    onDrop={onDrop}
                >
                    {status === 'loading' && (
                        <div role="status" style={{ color: '#cbd0d8', fontSize: 14, marginTop: 80 }}>Loading the app…</div>
                    )}
                    {status === 'failed' && (
                        <div role="alert" style={{ color: '#fecaca', fontSize: 14, marginTop: 80, maxWidth: 640, lineHeight: 1.5 }}>{loadError}</div>
                    )}
                    {status === 'ready' && <InspectContext.Provider value={inspect}>
                        {/* Outer reserves the scaled footprint; inner renders at true size and is transform-scaled. */}
                        <div style={{ width: size.w * scale, height: size.h * scale, flex: '0 0 auto' }}>
                            <TextScaleContext.Provider value={settings.points ? POINTS : 1}><div data-app-stage style={{
                                width: size.w, height: size.h, position: 'relative', overflow: 'auto', // a screen larger than the app scrolls
                                background: '#fff', boxShadow: '0 8px 40px rgba(0,0,0,0.5)',
                                transform: `scale(${scale})`, transformOrigin: 'top left',
                            }}>
                                <PowerFxProvider key={appKey} 
                                    onNavigate={s => { if (s && app.screens?.[s] && s !== activeScreen) { trail.current.push(activeScreen); setActiveScreen(s); } }}
                                    onBack={() => { const s = trail.current.pop(); if (s) setActiveScreen(s); }}
                                    onNotify={notify}
                                    onLaunch={(url, target) => {
                                        let address: URL | null = null;
                                        try { address = new URL(url); } catch { /* not an address */ }
                                        if (!address || !/^(https?|mailto|tel|msteams):$/.test(address.protocol)) { notify(`Launch() was given "${url}", which is not a web address.`, 'Error'); return; }
                                        window.open(address.href, /replace/i.test(target ?? '') ? '_self' : '_blank', 'noopener,noreferrer');
                                    }}
                                    onCopy={text => { navigator.clipboard?.writeText(text).catch(() => notify('The browser did not allow the copy.', 'Error')); }}
                                    onStart={app.onStart} connections={running} currentUser={settings.user} params={settings.params} declared={declared}
                                    formulas={app.formulas} media={app.media} controlNames={controlNames} screens={app.names} activeScreen={activeScreen} size={size} title={app.title} wrapRecords={app.wrapRecords}
                                    onStore={store => { storeRef.current = store; }}
                                    onActivity={() => window.setTimeout(() => { if (storeRef.current) { setProblems([...storeRef.current.problems]); setRefused([...storeRef.current.refused]); } }, 0)}
                                >
                                    <ErrorBoundary resetKey={`${appKey}:${activeScreen}`}>
                                        {active && (
                                            <ControlMapper
                                                control={active}
                                                selectedControlName={selectedControlName}
                                                onSelectControl={setSelectedControlName}
                                            />
                                        )}
                                    </ErrorBoundary>
                                </PowerFxProvider>
                                {/* Notify() and errors nothing handled, over the top of the app as in Power Apps. */}
                                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2000 }}>
                                    {banners.map(b => (
                                        <div key={b.id} role={b.type === 'Error' ? 'alert' : 'status'} data-notification={b.type} style={{
                                            display: 'flex', alignItems: 'center', gap: 12, padding: '8px 14px', fontSize: 14, color: '#242424', borderBottom: '1px solid rgba(0,0,0,0.15)',
                                            background: { Error: '#fde7e9', Warning: '#fff4ce', Success: '#dff6dd' }[b.type] ?? '#f3f2f1',
                                        }}>
                                            <span style={{ flex: 1 }}>{b.text}</span>
                                            <button aria-label="Close message" onClick={() => setBanners(all => all.filter(x => x.id !== b.id))} style={{ background: 'transparent', border: 'none', fontSize: 16, cursor: 'pointer' }}>×</button>
                                        </div>
                                    ))}
                                </div>
                            </div></TextScaleContext.Provider>
                        </div>
                    </InspectContext.Provider>}

                    {dragOver && (
                        <div style={{
                            position: 'absolute', inset: 16, border: '2px dashed #2563eb', borderRadius: 12,
                            background: 'rgba(37,99,235,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: '#dbeafe', fontSize: 16, pointerEvents: 'none', zIndex: 10,
                        }}>
                            Drop a Canvas App folder (with <code style={{ margin: '0 6px' }}>*.pa.yaml</code> files) or a <code style={{ margin: '0 6px' }}>.msapp</code> package to run it
                        </div>
                    )}

                    {panel === 'run' && (
                        <RunPanel key={appKey} settings={settings} sources={Object.keys(connConfig?.dataSources ?? {})} onClose={() => setPanel(null)} onRun={restart} />
                    )}
                    {panel === 'problems' && <ProblemsPanel problems={problems} refused={refused} onClose={() => setPanel(null)} />}

                    {showConn && (
                        <ConnectionsPanel
                            text={connText}
                            valid={connConfig != null}
                            stats={connStats}
                            onClose={() => setShowConn(false)}
                            onApply={t => { setConnText(t); setKept(null); setAppKey(k => k + 1); }}
                            onReset={() => { setConnText(DEFAULT_CONN_TEXT); setKept(null); setAppKey(k => k + 1); }}
                        />
                    )}
                </div>
            </div>
        </FluentProvider>
    );
};

/**
 * Live editor for the fake-connections JSON. Lets you define data sources
 * (SharePoint/SQL/Dataverse-style tables) and canned connector responses, then
 * re-run the app against them without touching a backend.
 */
const ConnectionsPanel: React.FC<{
    text: string;
    valid: boolean;
    stats: { ds: number; cn: number };
    onClose: () => void;
    onApply: (text: string) => void;
    onReset: () => void;
}> = ({ text, valid, stats, onClose, onApply, onReset }) => {
    const [draft, setDraft] = React.useState(text);
    React.useEffect(() => { setDraft(text); }, [text]);
    let draftError: string | null = null;
    try { if (draft.trim()) JSON.parse(draft); } catch (e: any) { draftError = e.message; }
    return (
        <div style={{
            position: 'absolute', top: 16, right: 16, bottom: 16, width: 420, zIndex: 20,
            background: '#11141c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10,
            boxShadow: '0 12px 48px rgba(0,0,0,0.55)', display: 'flex', flexDirection: 'column', color: '#e8eaed',
        }}>
            <div style={{ padding: '10px 12px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>Fake connections</strong>
                <span style={{ fontSize: 11, color: '#9aa0ab' }}>{stats.ds} data source{stats.ds === 1 ? '' : 's'} · {stats.cn} connector override{stats.cn === 1 ? '' : 's'} {valid ? '· active' : '· invalid'}</span>
                <button onClick={onClose} style={{ marginLeft: 'auto', background: 'transparent', color: '#9aa0ab', border: 'none', fontSize: 16, cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ padding: '8px 12px', fontSize: 11, color: '#9aa0ab', lineHeight: 1.5 }}>
                <code>dataSources</code> act like SharePoint/SQL/Dataverse tables (Filter/LookUp/Patch/Collect work).
                <code> connectorResponses</code> are canned results. <code>Office365Users</code> &amp; <code>Office365Outlook</code> are built in.
            </div>
            <textarea
                value={draft}
                onChange={e => setDraft(e.target.value)}
                spellCheck={false}
                style={{
                    flex: 1, margin: '0 12px', background: '#0b0e14', color: '#cbd0d8', border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11, padding: 8, resize: 'none',
                }}
            />
            {draftError && <div style={{ color: '#fca5a5', fontSize: 11, padding: '6px 12px' }}>Invalid JSON: {draftError}</div>}
            <div style={{ padding: 12, display: 'flex', gap: 8 }}>
                <button
                    onClick={() => onApply(draft)}
                    disabled={!!draftError}
                    style={{ background: draftError ? '#374151' : '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 14px', fontSize: 12, cursor: draftError ? 'not-allowed' : 'pointer' }}
                >Apply &amp; run</button>
                <button
                    onClick={onReset}
                    style={{ background: '#1c2030', color: '#cbd0d8', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '6px 14px', fontSize: 12, cursor: 'pointer' }}
                >Reset to sample</button>
            </div>
        </div>
    );
};

export default Preview;
