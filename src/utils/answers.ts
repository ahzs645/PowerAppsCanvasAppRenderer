/**
 * Made-up answers for connectors, flows and AI models. A package holds a description
 * of each one it was built on: which operations there are and what each gives back.
 * From that, every operation the app calls gets an answer of the right shape.
 */
import { PICTURE, sample } from './samples';

const kids = (el: Element | null | undefined, name?: string) => [...(el?.children ?? [])].filter(c => !name || c.localName === name);
const plain = (op: string) => op.toLowerCase().replace(/_/g, '');
const ROWS = 3, DEEPEST = 8;

const single = (name: string, type: string, i: number): any => {
    if (/date/i.test(type)) return sample(name, { type: 'string', format: 'date-time' }, i);
    if (type !== 'string') return sample(name, { type }, i);
    if (/(image|photo|picture|thumbnail|avatar|icon)(_?(url|uri|link|src))?$/i.test(name)) return PICTURE;
    if (/date|(On|At)$/.test(name)) return sample(name, { type: 'string', format: 'date-time' }, i);
    if (/(url|uri|link|href)$/i.test(name)) return `https://example.com/${name.toLowerCase()}/${i + 1}`;
    return sample(name, { type: 'string' }, i);
};

/** Answers from a WADL description, by operation. */
function fromWadl(xml: string, wanted: Set<string>): Record<string, any> {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) return {};
    const root = doc.documentElement, types = new Map(kids(kids(kids(root, 'grammars')[0], 'jsonTypes')[0]).map(t => [t.getAttribute('name') ?? '', t]));
    const make = (name: string, type: string | null, ref: string | null, i: number, deep: number): any => {
        const def = ref ? types.get(ref) : undefined;
        if (deep > DEEPEST) return null;
        if (!def) return !type || type === 'object' ? {} : type === 'array' ? [] : single(name, type, i);
        if (def.localName === 'object') return Object.fromEntries(kids(def, 'property').map(p => { const n = p.getAttribute('name') ?? ''; return [n, make(n, p.getAttribute('type'), p.getAttribute('typeRef'), i, deep + 1)]; }));
        if (def.localName === 'array') return Array.from({ length: ROWS }, (_, n) => make(name.replace(/s$/, ''), def.getAttribute('type'), def.getAttribute('typeRef'), n, deep + 1));
        const options = kids(def, 'enum').concat(kids(def, 'option')).map(o => o.getAttribute('value')).filter(Boolean);
        return options.length ? options[i % options.length] : single(name, def.localName, i);
    };
    const out: Record<string, any> = {};
    for (const method of doc.getElementsByTagNameNS('*', 'method')) {
        const id = method.getAttribute('id') ?? '';
        const called = [id, method.getAttribute('actionName') ?? ''].map(plain).find(n => wanted.has(n));
        if (!called) continue;
        const element = method.getElementsByTagNameNS('*', 'response')[0]?.getElementsByTagNameNS('*', 'representation')[0]?.getAttribute('element');
        out[called] = element ? make(id, null, element.split(':').pop()!, 0, 0) : null;
    }
    return out;
}

/** The answer of an AI model, from the description of what it gives. */
const fromAttributes = (spec: any, name = 'Text', deep = 0): any => {
    if (!spec || deep > DEEPEST) return null;
    const one = (i: number) => (spec.Attributes ? Object.fromEntries(Object.entries<any>(spec.Attributes).map(([k, v]) => [k, fromAttributes(v, k, deep + 1)])) : single(name, String(spec.Type ?? 'string').split('/')[0], i));
    return spec.IsCollection ? Array.from({ length: ROWS }, (_, i) => one(i)) : one(0);
};

/**
 * Without a description, an answer can still be told from what the app reads from it: in
 * `Blog.GetPost(id).title` the answer has a title. `text` is formulas as they stand in the package.
 */
function fromUse(text: string, spelled: string): Map<string, any> {
    const fields = new Map<string, Set<string>>();
    for (const m of text.matchAll(new RegExp(`(?:'${spelled}'|(?<![\\w'.])${spelled})\\s*\\.\\s*(\\w+)\\s*\\(`, 'g'))) {
        let at = m.index + m[0].length, deep = 1;
        for (const end = Math.min(text.length, at + 4000); at < end && deep; at++) deep += text[at] === '(' ? 1 : text[at] === ')' ? -1 : 0;
        const read = /^\s*\.\s*(\w+)/.exec(text.slice(at, at + 80))?.[1];
        const all = fields.get(m[1]) ?? new Set<string>(); fields.set(m[1], all);
        if (read && !/^Run$/.test(read)) all.add(read);
    }
    return new Map([...fields].filter(([, names]) => names.size).map(([op, names]) => [op, Object.fromEntries([...names].map(n => [n, single(n, 'string', 0)]))]));
}

/**
 * Answers for the operations that `formulas`, all the app's formulas as one text, call.
 * `known` says which operations the player has a better answer for.
 */
export function madeUpAnswers(sources: any[], formulas: string, known: (connector: string, op: string) => boolean, own: Set<string> = new Set()): Record<string, Record<string, any>> {
    const out: Record<string, Record<string, any>> = {};
    for (const source of sources) {
        const name = String(source?.Name ?? '');
        if (source?.Type !== 'ServiceInfo' || !name) continue;
        const spelled = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), calls = new Map<string, string>();
        for (const m of formulas.matchAll(new RegExp(`(?:'${spelled}'|(?<![\\w'.])${spelled})\\s*\\.\\s*(\\w+)\\s*\\(`, 'g'))) if (!known(name, m[1])) calls.set(plain(m[1]), m[1]);
        if (!calls.size) continue;
        const answers = source.DataBoundServiceRawMetadata?.Output ? { predict: fromAttributes(source.DataBoundServiceRawMetadata.Output) } : fromWadl(String(source.WadlMetadata?.WadlXml ?? ''), new Set(calls.keys()));
        const found = Object.entries(answers).filter(([op]) => calls.has(op)).map(([op, answer]) => [calls.get(op)!, answer] as const);
        const read = fromUse(formulas, spelled);
        for (const shown of calls.values()) if (!found.some(([o]) => o === shown) && read.has(shown)) found.push([shown, read.get(shown)] as const);
        if (found.length) out[name] = Object.fromEntries(found);
    }
    // A connector that was taken out of the package before it was shared is only known from the formulas.
    const about = new Set([...sources.map(s => String(s?.Name ?? '')), ...own, 'App', 'Self', 'Parent', 'ThisItem', 'ThisRecord', 'Host', 'Text', 'Param', 'Connection', 'Location', 'Compass', 'Acceleration', 'Clock', 'Calendar', 'User']);
    for (const name of new Set([...formulas.matchAll(/(?<![\w'.])([A-Za-z]\w+)\s*\.\s*\w+\s*\(/g)].map(m => m[1]))) {
        if (about.has(name)) continue;
        const found = [...fromUse(formulas, name)].filter(([op]) => !known(name, op));
        if (found.length) out[name] = Object.fromEntries(found);
    }
    return out;
}
