import React, { createContext, useContext, useRef, useLayoutEffect, useState, useCallback, type ReactNode } from 'react';
import { startingValues } from '../utils/starting';
import { Evaluator, createStore, noteProblem, parseFormula, parseFormulas, type Store, type Host, type Scope } from '../utils/powerfx';
import { applyConnectionsConfig, type ConnectionsConfig } from '../utils/connections';
import { userRecord, type PlayerUser } from '../utils/run';

interface PowerFxContextValue {
    evaluate: (expression: string, self?: any, parent?: any, itemContext?: any, scope?: Scope) => any;
    execute: (action: string, itemContext?: any, selfObj?: any, parent?: any, scope?: Scope) => void;
    registerControl: (name: string, props: any, onSelect?: string, place?: { scope?: Scope; parent?: any; item?: any; quiet?: boolean }) => void;
    /** Records what the person typed or chose in a control. null forgets it. `quiet` draws nothing again. */
    setLive: (name: string, values: any, quiet?: boolean) => void;
    store: Store;
    version: number;
}

const PowerFxContext = createContext<PowerFxContextValue | undefined>(undefined);

interface PowerFxProviderProps {
    children: ReactNode;
    onNavigate?: (screenName?: string) => void;
    onNotify?: (message: string, type?: string, timeout?: number) => void;
    onBack?: () => void;
    onLaunch?: (url: string, target?: string) => void;
    onCopy?: (text: string) => void;
    onStart?: string | null;
    connections?: ConnectionsConfig | null;
    currentUser?: PlayerUser | null;
    /** The names the app's formulas set (declaredNames). */
    declared?: string[];
    formulas?: string | null;
    media?: Record<string, string>;
    /** The names of the app's controls. */
    controlNames?: Record<string, any>;
    /** The app's screens, the one that is open, and the size of the canvas. */
    screens?: string[];
    activeScreen?: string;
    size?: { w: number; h: number };
    title?: string;
    wrapRecords?: boolean;
    /** What Param() gives. */
    params?: Record<string, string>;
    /** Hands out the store, so the page around the app can read its data and its problems. */
    onStore?: (store: Store) => void;
    /** Runs after every formula that may have changed something. */
    onActivity?: () => void;
}

/** How many times in a row the screen is drawn again because a control that a formula reads has moved or changed. */
const MAX_SETTLE = 60;
/** Select() calls that one press may lead to. Two buttons that select each other would never end. */
const MAX_SELECTS = 1000;

const differs = (a: any, b: any) => {
    if (!a) return true;
    for (const key of Object.keys(b)) {
        const x = a[key], y = b[key];
        if (x === y || (key !== 'Selected' && typeof y === 'object' && y !== null) || typeof y === 'function') continue;
        // A table written in a formula is made anew each time: the same row is still the same row.
        if (key === 'Selected' && x && y && typeof x === 'object' && typeof y === 'object' && !(x instanceof Date) && !differs(x, y) && !differs(y, x)) continue;
        if (!(Number.isNaN(x) && Number.isNaN(y))) return true;
    }
    return false;
};

export const PowerFxProvider: React.FC<PowerFxProviderProps> = ({ children, onNavigate, onNotify, onBack, onLaunch, onCopy, onStart, connections, currentUser, declared, formulas, media, controlNames, screens, activeScreen, size, title, wrapRecords, params, onStore, onActivity }) => {
    const storeRef = useRef<Store>(createStore());
    const [version, setTick] = useState(0);
    const startedRef = useRef<string | null>(null);
    const seededRef = useRef(false);
    const settleAgain = useRef(false), sizes = useRef(0);
    const user = userRecord(currentUser);

    // Seed fake connections / data sources BEFORE App.OnStart runs, so OnStart
    // (and first paint) can read data sources and connector responses.
    if (!seededRef.current) {
        seededRef.current = true;
        storeRef.current.params = params ?? {};
        storeRef.current.declared = new Set(declared);
        applyConnectionsConfig(storeRef.current, connections, user);
        storeRef.current.media = media ?? {};
        storeRef.current.wrapRecords = wrapRecords;
        storeRef.current.names = new Set([...Object.keys(controlNames ?? {}), ...Object.keys(connections?.dataSources ?? {})]);
        // A control of another screen, or in a container that is hidden: worked out from its formulas when one asks.
        const asked = new Set<string>();
        storeRef.current.undrawn = name => {
            const node = controlNames && Object.prototype.hasOwnProperty.call(controlNames, name) ? controlNames[name] : null;
            if (!node?.As || node.As === 'screen' || asked.has(name)) return null;
            const self: any = { ControlName: name };
            const read = (key: string) => { try { return new Evaluator(storeRef.current!, hostRef.current!, { Self: self, User: user }).eval(parseFormula(String(node[key]))); } catch { return null; } };
            for (const key of Object.keys(node)) if (!key.startsWith('_') && !(key in self) && !/^(As|Variant|On[A-Z].*)$/.test(key)) {
                let done = typeof node[key] !== 'string', value = node[key];
                Object.defineProperty(self, key, { enumerable: true, configurable: true, get: () => { if (!done) { done = true; value = null; value = read(key); } return value; } });
            }
            asked.add(name);
            try {
                for (const [key, value] of Object.entries(startingValues(node.As, self))) Object.defineProperty(self, key, { enumerable: true, configurable: true, value });
            } catch { /* the plain properties will do */ } finally { asked.delete(name); }
            return self;
        };
        storeRef.current.saved = `canvas-player:${title ?? ''}:`;
        try { Object.assign(storeRef.current, parseFormulas(formulas ?? '')); } catch (e) { noteProblem(storeRef.current, `App.Formulas could not be read: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // App and the screens, as formulas see them.
    const w = size?.w ?? 1366, h = size?.h ?? 768;
    // A screen can be larger than the app, with a Width such as Max(App.Width, 1024); the person then scrolls.
    const sized = useRef({ w, h });
    if (sized.current.w !== w || sized.current.h !== h) { sized.current = { w, h }; settleAgain.current = true; sizes.current++; }
    const sideOf = (name: string, side: 'Width' | 'Height', otherwise: number) => {
        const formula = controlNames && Object.prototype.hasOwnProperty.call(controlNames, name) && controlNames[name]?.As === 'screen' ? controlNames[name][side] : undefined;
        if (typeof formula === 'number') return formula;
        if (typeof formula !== 'string') return otherwise;
        try { const value = Number(new Evaluator(storeRef.current, hostRef.current ?? {}, { User: user }).eval(parseFormula(formula))); return value > 0 ? value : otherwise; } catch { return otherwise; }
    };
    storeRef.current.screens = Object.fromEntries((screens ?? []).map(name => {
        const screen: any = { ControlName: name, Name: name };
        const once = (key: string, read: () => unknown) => { let done = false, value: unknown; Object.defineProperty(screen, key, { enumerable: true, configurable: true, get: () => { if (!done) { done = true; value = read(); } return value; } }); };
        once('Width', () => sideOf(name, 'Width', w));
        once('Height', () => sideOf(name, 'Height', h));
        once('Size', () => (screen.Width < 600 ? 1 : screen.Width < 900 ? 2 : screen.Width < 1200 ? 3 : 4));
        once('Orientation', () => (screen.Width > screen.Height ? 'Layout.Horizontal' : 'Layout.Vertical'));
        return [name, screen];
    }));
    storeRef.current.controls.App = { ControlName: 'App', Width: w, Height: h, DesignWidth: w, DesignHeight: h, MinScreenWidth: 320, MinScreenHeight: 320, SizeBreakpoints: [{ Value: 600 }, { Value: 900 }, { Value: 1200 }], ActiveScreen: storeRef.current.screens[activeScreen ?? ''] ?? null, StudioVersion: '3.0.0' };

    // Select() is queued, as in Power Apps: the other formula runs when the current one has finished.
    const queueRef = useRef<string[]>([]);
    const controlsRef = useRef(controlNames);
    React.useLayoutEffect(() => { controlsRef.current = controlNames; });
    // What App.OnStart asks of the page around the app waits until the first drawing is done.
    const waitingRef = useRef<(() => void)[] | null>(null);
    const outside = useRef({ onNavigate, onNotify, onBack, onLaunch, onCopy, onActivity });
    React.useLayoutEffect(() => { outside.current = { onNavigate, onNotify, onBack, onLaunch, onCopy, onActivity }; });

    const hostRef = useRef<Host | null>(null);
    if (!hostRef.current) {
        const soon = (run: () => void) => { if (waitingRef.current) waitingRef.current.push(run); else run(); };
        hostRef.current = {
            navigate: screen => soon(() => outside.current.onNavigate?.(screen)),
            notify: (message, type, timeout) => soon(() => outside.current.onNotify?.(message, type, timeout)),
            back: () => soon(() => outside.current.onBack?.()),
            launch: (url, target) => soon(() => outside.current.onLaunch?.(url, target)),
            copy: text => soon(() => outside.current.onCopy?.(text)),
            setFocus: name => soon(() => {
                const root = document.querySelector(`[data-control-name="${CSS.escape(name)}"]`);
                (root?.querySelector<HTMLElement>('input, textarea, button, [tabindex]') ?? (root as HTMLElement | null))?.focus();
            }),
            selectControl: name => { queueRef.current.push(name); },
        };
    }

    const run = useCallback((formula: string, root: Record<string, any>, what: string, scope?: Scope) => {
        const store = storeRef.current;
        const step = (source: string, names: Record<string, any>, label: string, at?: Scope) => {
            try { new Evaluator(store, hostRef.current!, names, at).eval(parseFormula(source)); }
            catch (e) { console.warn(`${label} failed`, e); noteProblem(store, `${label} stopped: ${e instanceof Error ? e.message : String(e)}`); }
        };
        step(formula, root, what, scope);
        for (let n = 0; queueRef.current.length; n++) {
            const name = queueRef.current.shift()!;
            if (n >= MAX_SELECTS) { queueRef.current = []; noteProblem(store, `Select() went on for more than ${MAX_SELECTS} steps and was stopped at ${name}.`); break; }
            // A button in a hidden container is not drawn, and can still be selected.
            const next = store.onSelects[name] ?? controlsRef.current?.[name]?.OnSelect;
            const place = store.places[name] ?? {};
            // A gallery's formula works on the row that was pressed.
            const item = store.controls[name]?.AllItems !== undefined ? store.live[name]?.Selected ?? store.controls[name].Selected : place.item;
            if (next) step(next, { User: root.User, Self: store.controls[name], Parent: place.parent, ThisItem: item }, `${name}.OnSelect`, place.scope);
            else if (!store.controls[name]) noteProblem(store, `Select(${name}) reached no control: it is on another screen or is not drawn.`);
        }
        // An error nothing looked at is shown to the person, and the rest of the formula still ran.
        const errors = store.unhandled.splice(0);
        if (errors.length) hostRef.current!.notify?.(errors[0].message + (errors.length > 1 ? ` (and ${errors.length - 1} more)` : ''), 'NotificationType.Error');
    }, []);

    // Run App.OnStart once, synchronously during render, BEFORE children evaluate,
    // so collections/variables exist on first paint.
    if (onStart && startedRef.current !== onStart) {
        startedRef.current = onStart;
        waitingRef.current = [];
        run(onStart, { User: user }, 'App.OnStart');
    }
    React.useEffect(() => {
        const waiting = waitingRef.current;
        waitingRef.current = null;
        onStore?.(storeRef.current);
        waiting?.forEach(go => go());
        outside.current.onActivity?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const settleRef = useRef(0);
    // The window has another size: what reads another control's place may need a few drawings again.
    if (settleAgain.current) { settleAgain.current = false; settleRef.current = 0; }
    // Many controls may change in one drawing: together they ask for one more, and count as one.
    const askedRef = useRef(false);
    useLayoutEffect(() => { askedRef.current = false; }, [version]);
    const evaluate = useCallback((expression: string, self?: any, parent?: any, itemContext?: any, scope?: Scope) => {
        if (typeof expression !== 'string') return expression;
        const ev = new Evaluator(storeRef.current, hostRef.current!, { Self: self, Parent: parent, ThisItem: itemContext, User: user }, scope);
        try { return ev.eval(parseFormula(expression)); }
        catch { return expression.startsWith('=') ? expression.slice(1) : expression; }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.FullName, user.Email]);

    const execute = useCallback((action: string, itemContext?: any, selfObj?: any, parent?: any, scope?: Scope) => {
        if (!action) return;
        run(action, { Self: selfObj, Parent: parent, ThisItem: itemContext, User: user }, `${selfObj?.ControlName ?? 'A control'}'s formula`, scope);
        settleRef.current = 0;
        setTick(t => t + 1);
        outside.current.onActivity?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.FullName, user.Email, run]);

    const registerControl = useCallback((name: string, props: any, onSelect?: string, place?: { scope?: Scope; parent?: any; item?: any; quiet?: boolean }) => {
        const store = storeRef.current;
        store.places[name] = place ?? {};
        const before = store.controls[name];
        store.controls[name] = props;
        if (onSelect) store.onSelects[name] = onSelect; else delete store.onSelects[name];
        // Another control's formula reads this one, and it has changed: draw again.
        if (!place?.quiet && store.wanted.has(name) && differs(before, props) && settleRef.current < MAX_SETTLE) {
            if (askedRef.current) return;
            askedRef.current = true;
            settleRef.current++;
            // React stops a long run of updates inside one another, so every so often the run starts afresh.
            if (settleRef.current % 15) setTick(t => t + 1); else setTimeout(() => setTick(t => t + 1), 0);
        }
    }, []);

    const setLive = useCallback((name: string, values: any, quiet?: boolean) => {
        if (values == null) { if (!(name in storeRef.current.live)) return; delete storeRef.current.live[name]; }
        else storeRef.current.live[name] = values;
        if (!quiet) { settleRef.current = 0; setTick(t => t + 1); }
    }, []);

    const value: PowerFxContextValue = { evaluate, execute, registerControl, setLive, store: storeRef.current, version: version + sizes.current * 1e6 }; // another size makes every formula run again, as a change of data does

    return <PowerFxContext.Provider value={value}>{children}</PowerFxContext.Provider>;
};

export const usePowerFx = () => {
    const context = useContext(PowerFxContext);
    if (!context) throw new Error('usePowerFx must be used within a PowerFxProvider');
    return context;
};
