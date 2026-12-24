/** Made-up values for tables and connector answers whose real content is not in a package. */
export const PICTURE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#dfe3e8"/><circle cx="38" cy="32" r="10" fill="#aab2bd"/><path d="M12 78 46 46l20 18 18-24 26 38z" fill="#aab2bd"/></svg>');
const DAY = 86400000;

/** A value for a made-up row, by the column's type in the service's own description. */
export function sample(column: string, spec: any, i: number): any {
    const type = String(spec?.type ?? 'string');
    const choices: any[] | undefined = spec?.enum ?? spec?.properties?.Value?.enum;
    if (type === 'object') {
        const inside = Object.entries<any>(spec?.properties ?? {}).slice(0, 12);
        if (choices?.length) return { Value: choices[i % choices.length] };
        // Every other person in a made-up row is the one who runs the app, so that lists of your own things have something in them.
        if (inside.some(([k]) => k === 'DisplayName') && inside.some(([k]) => k === 'Email')) { const who = i % 2 ? ['Ada Lovelace', 'ada@example.com'] : ['Mock User', 'mock@example.com']; return { ...Object.fromEntries(inside.map(([k, v]) => [k, sample(k, v, i)])), DisplayName: who[0], Email: who[1], Claims: `i:0#.f|membership|${who[1]}` }; }
        return Object.fromEntries(inside.map(([k, v]) => [k, sample(k, v, i)]));
    }
    if (type === 'array') return [];
    if (type === 'boolean') return i % 2 === 0;
    if (type === 'integer' || type === 'number') return i + 1;
    if (choices?.length) return choices[i % choices.length];
    if (/date/i.test(String(spec?.format ?? ''))) return new Date(Date.UTC(2026, 0, 5) + i * 9 * DAY).toISOString().slice(0, 10);
    if (/(photo|image|picture|thumbnail|avatar)$/i.test(column)) return PICTURE;
    if (/mail/i.test(column)) return `person${i + 1}@example.com`;
    return `${column} ${i + 1}`;
}
