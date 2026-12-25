/** Who runs the app, and the screen it opens on. */
import { Evaluator, createStore, parseFormula } from './powerfx';
import { applyConnectionsConfig, type ConnectionsConfig } from './connections';

export interface PlayerUser { emailAddress?: string; fullName?: string; imageUrl?: string; }

const MOCK_USER = { Email: 'mock@example.com', FullName: 'Mock User', Image: '' };
/** User() as a formula sees it. */
export const userRecord = (user?: PlayerUser | null) => (user ? { Email: user.emailAddress || '', FullName: user.fullName || '', Image: user.imageUrl || '' } : MOCK_USER);
/**
 * The screen an App.StartScreen formula names. As in Power Apps it is worked out
 * before App.OnStart, so it can read the data sources, User() and Param(), but
 * no variable or collection. Null when it names no screen of the app.
 */
export function startScreenOf(formula: string, names: string[], connections: ConnectionsConfig | null, user: PlayerUser | null, params: Record<string, string>, size?: { w: number; h: number }): string | null {
    const store = createStore();
    store.params = params;
    if (size) store.controls.App = { ControlName: 'App', Width: size.w, Height: size.h };
    applyConnectionsConfig(store, connections, userRecord(user));
    // A screen's name stands for the screen.
    for (const name of names) store.vars[name] = name;
    try {
        const found = new Evaluator(store, {}, { User: userRecord(user) }).eval(parseFormula(formula));
        return typeof found === 'string' && names.includes(found) ? found : null;
    } catch { return null; }
}
