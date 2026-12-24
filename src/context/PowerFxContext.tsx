import React, { createContext, useContext, useRef, useState, useCallback, type ReactNode } from 'react';
import { Evaluator, createStore, noteProblem, parseFormula, type Store, type Host } from '../utils/powerfx';
import { applyConnectionsConfig, type ConnectionsConfig } from '../utils/connections';
import { userRecord, type PlayerUser } from '../utils/run';

interface PowerFxContextValue {
    evaluate: (expression: string, self?: any, parent?: any, itemContext?: any) => any;
    execute: (action: string, itemContext?: any, selfObj?: any, parent?: any) => void;
    registerControl: (name: string, props: any, onSelect?: string) => void;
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
    /** What Param() gives. */
    params?: Record<string, string>;
    /** Hands out the store, so the page around the app can read its data and its problems. */
    onStore?: (store: Store) => void;
    /** Runs after every formula that may have changed something. */
    onActivity?: () => void;
}

/** How many times in a row the screen is drawn again because a control that a formula reads has moved or changed. */
const MAX_SETTLE = 8;
/** Select() calls that one press may lead to. Two buttons that select each other would never end. */
const MAX_SELECTS = 1000;

const differs = (a: any, b: any) => {
    if (!a) return true;
    for (const key of Object.keys(b)) {
        const x = a[key], y = b[key];
        if (x === y || (key !== 'Selected' && typeof y === 'object' && y !== null) || typeof y === 'function') continue;
        if (!(Number.isNaN(x) && Number.isNaN(y))) return true;
    }
    return false;
};

export const PowerFxProvider: React.FC<PowerFxProviderProps> = ({ children, onNavigate, onNotify, onBack, onLaunch, onCopy, onStart, connections, currentUser, declared, params, onStore, onActivity }) => {
    const storeRef = useRef<Store>(createStore());
    const [version, setTick] = useState(0);
    const startedRef = useRef<string | null>(null);
    const seededRef = useRef(false);
    const user = userRecord(currentUser);

    // Seed fake connections / data sources BEFORE App.OnStart runs, so OnStart
    // (and first paint) can read data sources and connector responses.
    if (!seededRef.current) {
        seededRef.current = true;
        storeRef.current.params = params ?? {};
        storeRef.current.declared = new Set(declared);
        applyConnectionsConfig(storeRef.current, connections, user);
    }

    // Select() is queued, as in Power Apps: the other formula runs when the current one has finished.
    const queueRef = useRef<string[]>([]);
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

    const run = useCallback((formula: string, root: Record<string, any>, what: string) => {
        const store = storeRef.current;
        const step = (source: string, scope: Record<string, any>, label: string) => {
            try { new Evaluator(store, hostRef.current!, scope).eval(parseFormula(source)); }
            catch (e) { console.warn(`${label} failed`, e); noteProblem(store, `${label} stopped: ${e instanceof Error ? e.message : String(e)}`); }
        };
        step(formula, root, what);
        for (let n = 0; queueRef.current.length; n++) {
            const name = queueRef.current.shift()!;
            if (n >= MAX_SELECTS) { queueRef.current = []; noteProblem(store, `Select() went on for more than ${MAX_SELECTS} steps and was stopped at ${name}.`); break; }
            const next = store.onSelects[name];
            if (next) step(next, { User: root.User, Self: store.controls[name] }, `${name}.OnSelect`);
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
    const evaluate = useCallback((expression: string, self?: any, parent?: any, itemContext?: any) => {
        if (typeof expression !== 'string') return expression;
        const ev = new Evaluator(storeRef.current, hostRef.current!, { Self: self, Parent: parent, ThisItem: itemContext, User: user });
        try { return ev.eval(parseFormula(expression)); }
        catch { return expression.startsWith('=') ? expression.slice(1) : expression; }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.FullName, user.Email]);

    const execute = useCallback((action: string, itemContext?: any, selfObj?: any, parent?: any) => {
        if (!action) return;
        run(action, { Self: selfObj, Parent: parent, ThisItem: itemContext, User: user }, `${selfObj?.ControlName ?? 'A control'}'s formula`);
        settleRef.current = 0;
        setTick(t => t + 1);
        outside.current.onActivity?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.FullName, user.Email, run]);

    const registerControl = useCallback((name: string, props: any, onSelect?: string) => {
        const store = storeRef.current;
        const before = store.controls[name];
        store.controls[name] = props;
        if (onSelect) store.onSelects[name] = onSelect; else delete store.onSelects[name];
        // Another control's formula reads this one, and it has changed: draw again.
        if (store.wanted.has(name) && differs(before, props) && settleRef.current < MAX_SETTLE) { settleRef.current++; setTick(t => t + 1); }
    }, []);

    const setLive = useCallback((name: string, values: any, quiet?: boolean) => {
        if (values == null) { if (!(name in storeRef.current.live)) return; delete storeRef.current.live[name]; }
        else storeRef.current.live[name] = values;
        if (!quiet) { settleRef.current = 0; setTick(t => t + 1); }
    }, []);

    const value: PowerFxContextValue = { evaluate, execute, registerControl, setLive, store: storeRef.current, version };

    return <PowerFxContext.Provider value={value}>{children}</PowerFxContext.Provider>;
};

export const usePowerFx = () => {
    const context = useContext(PowerFxContext);
    if (!context) throw new Error('usePowerFx must be used within a PowerFxProvider');
    return context;
};
