/**
 * Loading an app from a link, so a static site can host a preview of it.
 *
 *   https://example.com/renderer/?app=app/app.json
 *   https://example.com/renderer/?app=app/app.json&screen=RegisterScreen&embed=1
 *
 * `app` is the address of one `.pa.yaml` file, a packaged app (`.msapp`, or a
 * solution `.zip` that holds one), or a manifest:
 *
 *   {
 *     "format": "canvas-app-manifest-v1",
 *     "title": "My app",                        // optional, shown in the toolbar
 *     "startScreen": "HomeScreen",              // optional, else the app's own
 *     "size": { "w": 1366, "h": 768 },          // optional canvas size
 *     "files": ["Src/App.pa.yaml", "Src/HomeScreen.pa.yaml"],
 *     "connections": "connections.json"         // optional fake data, a path or the object itself
 *   }
 *
 * Paths are read relative to the manifest. A file can also be given inline as
 * `{ "name": "Src/App.pa.yaml", "text": "..." }`, which makes one manifest a
 * complete bundle.
 *
 * Where an app may come from: the site's own origin always; another origin
 * only if it is listed, at build time, in VITE_ALLOWED_APP_ORIGINS
 * (comma-separated, e.g. "https://raw.githubusercontent.com"). An app decides
 * what the page shows and can put what a person types into an image address,
 * so a renderer on a public site must not draw any app a link points at.
 */

export const MANIFEST_FORMAT = 'canvas-app-manifest-v1';

export interface AppFile { name: string; text: string; }
export interface RemoteApp {
    title: string;
    /** The address the app was loaded from, after resolving it against the page. */
    url: string;
    /** True when the app comes from another origin than the page. */
    foreign: boolean;
    files: AppFile[];
    /** The bytes of a packaged app: a .msapp file or a solution .zip. */
    packed?: ArrayBuffer;
    connectionsText: string | null;
    startScreen: string | null;
    size: { w: number; h: number } | null;
}

/** Options read from the page's address and from the build. */
export interface LinkOptions {
    /** The app to load, as written in the link or the build. Null: none. */
    app: string | null;
    /** A screen to open first. */
    screen: string | null;
    /** `size=window`: the canvas is as large as the room it has, as with Scale to fit turned off. */
    fill: boolean;
    /** Canvas size, from `size=1366x768`. */
    size: { w: number; h: number } | null;
    /** Hide the toolbar and fit the canvas to the window. */
    embed: boolean;
    /** Who runs the app, from `user=Ada Lovelace <ada@example.com>` or `user=ada@example.com`. */
    user: { fullName: string; emailAddress: string } | null;
    /** Draw text as large as Power Apps does, from `text=points`. */
    points: boolean;
    /** Every other name in the address. The app reads them with Param(), as in Power Apps. */
    params: Record<string, string>;
}

const MAX_FILES = 400;
const MAX_BYTES = 25 * 1024 * 1024;
const SIZE_RE = /^(\d{2,4})x(\d{2,4})$/;

const parseSize = (value: unknown): { w: number; h: number } | null => {
    if (typeof value === 'string') {
        const m = SIZE_RE.exec(value.trim());
        return m ? clampSize(Number(m[1]), Number(m[2])) : null;
    }
    if (value && typeof value === 'object') {
        const { w, h } = value as { w?: unknown; h?: unknown };
        return typeof w === 'number' && typeof h === 'number' ? clampSize(w, h) : null;
    }
    return null;
};
const clampSize = (w: number, h: number) => (w >= 120 && h >= 120 && w <= 4096 && h <= 4096 ? { w: Math.round(w), h: Math.round(h) } : null);

/** The names in the address that are the renderer's own. */
const OWN_NAMES = new Set(['app', 'screen', 'size', 'embed', 'user', 'text']);

/** Reads "Ada Lovelace <ada@example.com>" or "ada@example.com". */
export function parseUser(text: string | null | undefined): { fullName: string; emailAddress: string } | null {
    const value = text?.trim();
    if (!value) return null;
    const m = /^(.*?)\s*<([^<>\s]+)>$/.exec(value);
    const emailAddress = m ? m[2] : value;
    if (!emailAddress.includes('@')) return { fullName: value, emailAddress: '' };
    const name = m?.[1].trim() || emailAddress.split('@')[0].split(/[._-]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    return { fullName: name, emailAddress };
}

const flag = (value: string | null) => value != null && value !== '0' && value.toLowerCase() !== 'false';

export function readLinkOptions(search: string = window.location.search): LinkOptions {
    const params = new URLSearchParams(search);
    const built = (import.meta.env.VITE_APP_URL as string | undefined)?.trim() || null;
    return {
        app: params.get('app')?.trim() || built,
        screen: params.get('screen')?.trim() || null,
        size: parseSize(params.get('size')),
        fill: params.get('size')?.toLowerCase() === 'window',
        embed: flag(params.get('embed')),
        user: parseUser(params.get('user')),
        points: params.get('text')?.toLowerCase() === 'points',
        params: Object.fromEntries([...params].filter(([name]) => !OWN_NAMES.has(name))),
    };
}

/** The origins apps may come from, besides the page's own. */
export function allowedOrigins(): string[] {
    const raw = (import.meta.env.VITE_ALLOWED_APP_ORIGINS as string | undefined) ?? '';
    return raw.split(',').map(s => s.trim()).filter(Boolean).map(s => { try { return new URL(s).origin; } catch { return ''; } }).filter(Boolean);
}

export class AppLoadError extends Error {}

/** A manifest as read, before it is checked. */
interface Manifest { format?: unknown; title?: unknown; startScreen?: unknown; size?: unknown; files?: unknown; connections?: unknown; }

/** Resolves an address against a base and refuses any origin the build does not allow. */
export function checkedUrl(address: string, base: string = window.location.href): URL {
    let url: URL;
    try { url = new URL(address, base); } catch { throw new AppLoadError(`"${address}" is not an address.`); }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new AppLoadError(`Apps can only be loaded over http or https, not ${url.protocol}`);
    const own = new URL(window.location.href).origin;
    if (url.origin !== own && !allowedOrigins().includes(url.origin)) {
        throw new AppLoadError(`This renderer only loads apps from its own site${allowedOrigins().length ? ` and ${allowedOrigins().join(', ')}` : ''}. ${url.origin} is not one of them.`);
    }
    return url;
}

const fetchText = async (url: URL): Promise<string> => (await fetchFile(url)).text();

async function fetchFile(url: URL): Promise<Response> {
    let response: Response;
    try { response = await fetch(url.href, { credentials: 'omit' }); } catch (e) {
        const reason = e instanceof Error ? e.message : String(e);
        const hint = url.origin !== window.location.origin ? ' If the address opens in a browser tab, its server does not let other sites read it (it sends no Access-Control-Allow-Origin header).' : '';
        throw new AppLoadError(`Could not reach ${url.href}: ${reason}.${hint}`);
    }
    if (!response.ok) throw new AppLoadError(`${url.href} answered ${response.status} ${response.statusText}`.trim());
    return response;
}

const MAX_PACKAGE = 100 * 1024 * 1024;
const baseName = (url: URL) => decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || url.host);

/** Fetches the app a link points at: one `.pa.yaml` file or a manifest and the files it lists. */
export async function fetchRemoteApp(address: string): Promise<RemoteApp> {
    const url = checkedUrl(address);
    const foreign = url.origin !== window.location.origin;

    if (/\.pa\.ya?ml$/i.test(url.pathname)) {
        const text = await fetchText(url);
        return { title: baseName(url), url: url.href, foreign, files: [{ name: baseName(url), text }], connectionsText: null, startScreen: null, size: null };
    }

    if (/\.(msapp|zip)$/i.test(url.pathname)) {
        const packed = await (await fetchFile(url)).arrayBuffer();
        if (packed.byteLength > MAX_PACKAGE) throw new AppLoadError(`The package is larger than ${MAX_PACKAGE / 1024 / 1024} MB.`);
        return { title: baseName(url), url: url.href, foreign, files: [], packed, connectionsText: null, startScreen: null, size: null };
    }

    const manifestText = await fetchText(url);
    let manifest: Manifest;
    try { manifest = JSON.parse(manifestText); } catch { throw new AppLoadError(`${url.href} is neither a .pa.yaml file nor a JSON manifest.`); }
    if (!manifest || typeof manifest !== 'object' || manifest.format !== MANIFEST_FORMAT) {
        throw new AppLoadError(`${url.href} is not an app manifest. Expected "format": "${MANIFEST_FORMAT}".`);
    }
    const entries = manifest.files;
    if (!Array.isArray(entries) || !entries.length) throw new AppLoadError('The manifest lists no files.');
    if (entries.length > MAX_FILES) throw new AppLoadError(`The manifest lists ${entries.length} files; the limit is ${MAX_FILES}.`);

    let bytes = manifestText.length;
    const count = (text: string) => { bytes += text.length; if (bytes > MAX_BYTES) throw new AppLoadError(`The app is larger than ${MAX_BYTES / 1024 / 1024} MB.`); return text; };

    const files = await Promise.all(entries.map(async (entry: unknown, index: number): Promise<AppFile> => {
        if (typeof entry === 'string') {
            const fileUrl = checkedUrl(entry, url.href);
            return { name: entry, text: count(await fetchText(fileUrl)) };
        }
        const inline = entry as Partial<AppFile> | null;
        if (inline && typeof inline === 'object' && typeof inline.name === 'string' && typeof inline.text === 'string') {
            return { name: inline.name, text: count(inline.text) };
        }
        throw new AppLoadError(`File ${index + 1} in the manifest is neither a path nor { "name", "text" }.`);
    }));

    let connectionsText: string | null = null;
    if (typeof manifest.connections === 'string') connectionsText = count(await fetchText(checkedUrl(manifest.connections, url.href)));
    else if (manifest.connections && typeof manifest.connections === 'object') connectionsText = count(JSON.stringify(manifest.connections));

    return {
        title: typeof manifest.title === 'string' && manifest.title.trim() ? manifest.title.trim().slice(0, 120) : baseName(url),
        url: url.href,
        foreign,
        files,
        connectionsText,
        startScreen: typeof manifest.startScreen === 'string' ? manifest.startScreen : null,
        size: parseSize(manifest.size),
    };
}
