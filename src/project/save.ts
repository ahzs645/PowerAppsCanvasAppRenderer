/** Getting changed files out of the browser: straight into the project folder, or as a zip. */

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (bytes: Uint8Array) => { let c = 0xffffffff; for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A zip with the files as they are, not made smaller. */
export function makeZip(files: Map<string, string>, when = new Date()): Uint8Array {
    const encoder = new TextEncoder(), parts: Uint8Array[] = [], directory: Uint8Array[] = [];
    const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
    let at = 0;
    for (const [path, text] of files) {
        const name = encoder.encode(path), data = encoder.encode(text), crc = crc32(data);
        const common = (view: DataView, from: number) => { view.setUint16(from, 20, true); view.setUint16(from + 2, 0x0800, true); view.setUint16(from + 4, 0, true); view.setUint16(from + 6, time, true); view.setUint16(from + 8, date, true); view.setUint32(from + 10, crc, true); view.setUint32(from + 14, data.length, true); view.setUint32(from + 18, data.length, true); view.setUint16(from + 22, name.length, true); };
        const head = new Uint8Array(30 + name.length), h = new DataView(head.buffer);
        h.setUint32(0, 0x04034b50, true); common(h, 4); head.set(name, 30);
        const entry = new Uint8Array(46 + name.length), e = new DataView(entry.buffer);
        e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); common(e, 6); e.setUint32(42, at, true); entry.set(name, 46);
        parts.push(head, data); directory.push(entry);
        at += head.length + data.length;
    }
    const size = directory.reduce((n, d) => n + d.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.size, true); v.setUint16(10, files.size, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
    const out = new Uint8Array(at + size + 22);
    let p = 0;
    for (const part of [...parts, ...directory, end]) { out.set(part, p); p += part.length; }
    return out;
}
export function download(name: string, bytes: Uint8Array): void {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

interface FileHandle { getFile(): Promise<File>; createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }> }
export interface FolderHandle { name: string; getDirectoryHandle(name: string): Promise<FolderHandle>; getFileHandle(name: string): Promise<FileHandle> }
type Picker = (options: { mode: 'readwrite'; id?: string }) => Promise<FolderHandle>;
const picker = (): Picker | undefined => (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;
export const canSaveToFolder = (): boolean => typeof picker() === 'function';

/** The text of a file with its byte order mark, if it has one, so that it can be written back as it was. */
export const readText = async (file: Blob): Promise<string> => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await file.arrayBuffer());

/**
 * Writes the changed files into the folder the person chooses. Before anything is written, every file must still hold
 * what the player read: a file that somebody changed in the meantime, or another folder, stops the whole save.
 */
export async function saveToFolder(changed: Map<string, string>, before: Map<string, string>, folder?: FolderHandle): Promise<string> {
    const root = folder ?? await picker()!({ mode: 'readwrite', id: 'canvas-project' });
    const handles: [FileHandle, string][] = [];
    for (const [path, text] of changed) {
        const names = path.split('/'), name = names.pop()!;
        let handle: FileHandle;
        try { let at = root; for (const n of names) at = await at.getDirectoryHandle(n); handle = await at.getFileHandle(name); }
        catch { throw new Error(`${root.name} has no ${path}. Choose the folder you opened in the player. Nothing was saved.`); }
        if ((await readText(await handle.getFile())) !== before.get(path)) throw new Error(`${path} was changed outside the player since you opened the folder. Open the folder again. Nothing was saved.`);
        handles.push([handle, text]);
    }
    for (const [handle, text] of handles) { const out = await handle.createWritable(); await out.write(text); await out.close(); }
    return root.name;
}

export interface Hunk { line: number; before: string[]; after: string[] }
/** The lines that differ. Made for small edits: after a difference it looks a few lines ahead for where the two agree again. */
export function diffLines(before: string, after: string): Hunk[] {
    const a = before.split('\n'), b = after.split('\n'), out: Hunk[] = [];
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
        if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; continue; }
        let di = -1, dj = -1;
        for (let span = 1; span < 200 && di < 0; span++) for (let x = 0; x <= span; x++) {
            const y = span - x;
            if ((i + x === a.length && j + y === b.length) || (i + x < a.length && j + y < b.length && a[i + x] === b[j + y])) { di = x; dj = y; break; }
        }
        if (di < 0) { di = a.length - i; dj = b.length - j; }
        out.push({ line: i + 1, before: a.slice(i, i + di), after: b.slice(j, j + dj) });
        i += di; j += dj;
    }
    return out;
}
/** A long line cut to the part where it differs from the other. */
export function around(text: string, other: string | undefined, room = 60): string {
    if (other === undefined) return text.trim().slice(0, 220);
    let s = 0, e = 0;
    while (s < text.length && text[s] === other[s]) s++;
    while (e < text.length - s && e < other.length - s && text[text.length - 1 - e] === other[other.length - 1 - e]) e++;
    const from = Math.max(0, s - room), to = Math.min(text.length, text.length - e + room);
    const cutText = text.slice(from, to).trim();
    return `${from ? '… ' : ''}${cutText.length > 420 ? `${cutText.slice(0, 420)}` : cutText}${to < text.length || cutText.length > 420 ? ' …' : ''}`;
}
