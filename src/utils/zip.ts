/** Reads zip files in the browser, without a library: enough for .msapp files and solution packages. */

export class ZipError extends Error {}

/** What one file may unpack to, and what one package may in all. A small zip can hold far more than it looks. */
const MAX_ENTRY = 120 * 1024 * 1024;
const MAX_TOTAL = 400 * 1024 * 1024;

export interface Zip {
    /** File names with forward slashes. Packages made on Windows use backslashes. */
    names: string[];
    bytes: (name: string) => Promise<Uint8Array | null>;
    text: (name: string) => Promise<string | null>;
}

interface Entry { method: number; packed: number; size: number; at: number; }

export function readZip(buffer: ArrayBuffer): Zip {
    const view = new DataView(buffer);
    let end = -1;
    for (let i = buffer.byteLength - 22; i >= 0 && i > buffer.byteLength - 22 - 65536; i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new ZipError('This is not a zip package.');
    const entries = new Map<string, Entry>();
    const decoder = new TextDecoder();
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0 && at + 46 <= buffer.byteLength && view.getUint32(at, true) === 0x02014b50; n--) {
        const nameLength = view.getUint16(at + 28, true);
        const name = decoder.decode(new Uint8Array(buffer, at + 46, nameLength)).replace(/\\/g, '/').replace(/^\/+/, '');
        entries.set(name, { method: view.getUint16(at + 10, true), packed: view.getUint32(at + 20, true), size: view.getUint32(at + 24, true), at: view.getUint32(at + 42, true) });
        at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    let total = 0;
    const bytes = async (name: string): Promise<Uint8Array | null> => {
        const entry = entries.get(name);
        if (!entry) return null;
        if (entry.at + 30 > buffer.byteLength || view.getUint32(entry.at, true) !== 0x04034b50) throw new ZipError(`${name} is damaged in the package.`);
        const start = entry.at + 30 + view.getUint16(entry.at + 26, true) + view.getUint16(entry.at + 28, true);
        const packed = new Uint8Array(buffer, start, entry.packed);
        if (entry.method !== 0 && entry.method !== 8) throw new ZipError(`${name} is packed in a way this player cannot read (method ${entry.method}).`);
        const parts: Uint8Array[] = [];
        let size = 0;
        if (entry.method === 0) { parts.push(packed.slice()); size = packed.length; }
        else {
            const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                size += value.length;
                if (size > MAX_ENTRY) { await reader.cancel(); throw new ZipError(`${name} unpacks to more than ${MAX_ENTRY / 1024 / 1024} MB.`); }
                parts.push(value);
            }
        }
        total += size;
        if (total > MAX_TOTAL) throw new ZipError(`The package unpacks to more than ${MAX_TOTAL / 1024 / 1024} MB.`);
        const out = new Uint8Array(size);
        let offset = 0;
        for (const part of parts) { out.set(part, offset); offset += part.length; }
        return out;
    };
    // TextDecoder drops the byte order mark these files start with.
    return { names: [...entries.keys()], bytes, text: async name => { const b = await bytes(name); return b && new TextDecoder().decode(b); } };
}
