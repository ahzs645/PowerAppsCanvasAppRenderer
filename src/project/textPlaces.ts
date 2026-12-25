/**
 * Where things stand in the text of a file, so that an edit changes those letters and leaves the rest of the file as
 * somebody wrote it: its spacing, the order of its keys, one column to a line.
 */
export interface JsonPlace {
    start: number;
    end: number;
    members?: { key: string; start: number; end: number; value: JsonPlace }[];
    items?: JsonPlace[];
}

/** The place of every value of a JSON text. The text must be valid JSON. */
export function jsonPlaces(text: string): JsonPlace {
    let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    const space = () => { while (/\s/.test(text[i] ?? '')) i++; };
    const string = () => { i++; while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1; i++; };
    const value = (): JsonPlace => {
        space();
        const start = i;
        if (text[i] === '{') {
            const members: NonNullable<JsonPlace['members']> = [];
            i++; space();
            while (text[i] !== '}') {
                const from = i;
                string();
                const end = i, key = JSON.parse(text.slice(from, end)) as string;
                space(); i++;
                members.push({ key, start: from, end, value: value() });
                space();
                if (text[i] === ',') { i++; space(); }
            }
            i++;
            return { start, end: i, members };
        }
        if (text[i] === '[') {
            const items: JsonPlace[] = [];
            i++; space();
            while (text[i] !== ']') { items.push(value()); space(); if (text[i] === ',') { i++; space(); } }
            i++;
            return { start, end: i, items };
        }
        if (text[i] === '"') string(); else while (i < text.length && !/[\s,\]}]/.test(text[i])) i++;
        return { start, end: i };
    };
    return value();
}
export const at = (place: JsonPlace | undefined, path: (string | number)[]): JsonPlace | undefined =>
    path.reduce<JsonPlace | undefined>((p, step) => (typeof step === 'number' ? p?.items?.[step] : p?.members?.find(m => m.key === step)?.value), place);
export const memberAt = (place: JsonPlace | undefined, path: (string | number)[]) => at(place, path.slice(0, -1))?.members?.find(m => m.key === path[path.length - 1]);

export interface Change { start: number; end: number; text: string }
export function apply(text: string, changes: Change[]): string {
    const sorted = [...changes].sort((a, b) => b.start - a.start || b.end - a.end);
    let out = text, last = Infinity;
    for (const c of sorted) {
        if (c.end > last) throw new Error('Two changes to the same place');
        out = out.slice(0, c.start) + c.text + out.slice(c.end);
        last = c.start;
    }
    return out;
}
/** Adds an entry after the last one, spaced as the ones before it. */
export function append(text: string, place: JsonPlace, made: string): Change {
    const all = place.members?.map(m => ({ start: m.start, end: m.value.end })) ?? place.items ?? [];
    if (!all.length) return { start: place.start + 1, end: place.start + 1, text: made };
    const last = all[all.length - 1], before = all.length > 1 ? text.slice(all[all.length - 2].end, last.start) : `,${text.slice(place.start + 1, last.start)}`;
    return { start: last.end, end: last.end, text: before + made };
}
/** Takes an entry out with the comma that belongs to it. */
export function cut(place: JsonPlace, index: number): Change {
    const all = place.members?.map(m => ({ start: m.start, end: m.value.end })) ?? place.items ?? [];
    if (all.length === 1) return { start: place.start + 1, end: place.end - 1, text: '' };
    return index + 1 < all.length ? { start: all[index].start, end: all[index + 1].start, text: '' } : { start: all[index - 1].end, end: all[index].end, text: '' };
}

export interface FormulaPlace { file: string; start: number; end: number; value: string; /** The place in the file of a place in the value. */ map: (index: number) => number }

/**
 * Finds a property of a control in a .pa.yaml text. `way` is the names that lead to it, in order, not all of them:
 * ["PageScreen", "pgWfSave", "OnSelect"]. Several places come back if the names are not unique.
 */
export function findFormulas(file: string, text: string, way: string[]): FormulaPlace[] {
    const out: FormulaPlace[] = [];
    const lines: { start: number; text: string }[] = [];
    let start = 0;
    for (const line of text.split('\n')) { lines.push({ start, text: line.replace(/\r$/, '') }); start += line.length + 1; }
    const stack: { indent: number; name: string }[] = [];
    for (let n = 0; n < lines.length; n++) {
        const m = /^(\s*)((?:- +)*)("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s:#][^:]*?)\s*:(?:\s+(.*)|$)/.exec(lines[n].text);
        if (!m) continue;
        const indent = m[1].length + m[2].length, name = m[3].replace(/^(['"])(.*)\1$/, '$2');
        while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
        stack.push({ indent, name });
        const rest = m[4] ?? '', from = lines[n].start + lines[n].text.length - rest.length;
        const block = /^\|([+-]?)(\d?)([+-]?)\s*(#.*)?$/.exec(rest);
        let found: FormulaPlace | null = null, next = n;
        if (block) {
            const body: { start: number; text: string }[] = [];
            let inner = -1;
            for (next = n + 1; next < lines.length; next++) {
                const line = lines[next], blank = !line.text.trim(), own = line.text.length - line.text.trimStart().length;
                if (!blank && inner < 0) inner = own;
                if (!blank && (own < inner || own <= indent - m[2].length)) break;
                body.push(line);
            }
            next--;
            while (body.length && !body[body.length - 1].text.trim()) body.pop();
            const places: number[] = [];
            let value = '';
            body.forEach((line, i) => {
                const t = line.text.slice(Math.min(inner, line.text.length));
                for (let c = 0; c < t.length; c++) places.push(line.start + inner + c);
                value += t;
                if (i + 1 < body.length) { places.push(line.start + line.text.length); value += '\n'; }
            });
            found = { file, start: places[0] ?? from, end: (places[places.length - 1] ?? from) + 1, value, map: i => places[i] ?? (places[places.length - 1] ?? from) + 1 };
        } else if (rest.startsWith('=')) {
            const value = rest.replace(/\s+#.*$/, '').trimEnd();
            found = { file, start: from, end: from + value.length, value, map: i => from + i };
        }
        const names = stack.map(s => s.name);
        if (found && names[names.length - 1] === way[way.length - 1]) {
            let w = 0;
            for (const one of names) if (one === way[w]) w++;
            if (w === way.length) out.push(found);
        }
        n = Math.max(n, next);
    }
    return out;
}

/** A CSV as rows of fields with their places, for changing the header or taking a column out. */
export function csvFields(text: string): { start: number; end: number; value: string }[][] {
    const rows: { start: number; end: number; value: string }[][] = [[]];
    let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    while (i <= text.length) {
        const start = i;
        let value = '';
        if (text[i] === '"') { i++; while (i < text.length && !(text[i] === '"' && text[i + 1] !== '"')) { value += text[i]; i += text[i] === '"' ? 2 : 1; } i++; }
        while (i < text.length && !/[,\r\n]/.test(text[i])) value += text[i++];
        rows[rows.length - 1].push({ start, end: i, value });
        if (text[i] === ',') { i++; continue; }
        if (i >= text.length) break;
        while (text[i] === '\r') i++;
        i++;
        if (i >= text.length) break;
        rows.push([]);
    }
    return rows;
}
