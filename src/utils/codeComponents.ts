/**
 * Code components: controls that people wrote themselves (Microsoft calls them PCF controls).
 * A package holds their code, their style sheet and a description of their properties. This
 * file reads those. The code runs in a sealed frame: see CodeComponentRenderer and
 * src/codehost/host.js.
 */
import type { Zip } from './zip';

export interface CodeProperty { name: string; type: number; output: boolean; bound: boolean; usual: string; options: { name: string; value: string }[]; }
export interface CodeDataSet { name: string; property: string; selected: string; selectedItems: string; aliases: string[]; }
export interface CodeComponent {
    /** Namespace.Name, which the code registers itself under. */
    name: string;
    /** It gives React elements for the player to put on the screen, where others fill a box themselves. */
    virtual: boolean;
    properties: CodeProperty[];
    dataSets: CodeDataSet[];
    events: string[];
    /** The code itself, read when it is first drawn: some are megabytes. */
    load: () => Promise<{ code: string; css: string; strings: Record<string, string> }>;
}

const parse = (value: any, otherwise: any) => { try { return typeof value === 'string' ? JSON.parse(value) : value ?? otherwise; } catch { return otherwise; } };

/** What Type means in a property's description. */
export const DATA_SET = 26, NUMBERS = new Set([2, 14, 16]), YES_NO = new Set([4, 20]), CHOICE = 1;

/** The component a control's template describes, when the package has its code. */
export function readCodeComponent(definition: unknown, zip: Zip): CodeComponent | null {
    const d = parse(definition, null);
    if (!d?.ControlConstructor) return null;
    const name = `${d.ControlNamespace}.${d.ControlConstructor}`, start = 'Resources/Controls/', bundle = `${start}${name}.bundle.js`;
    if (!zip.names.includes(bundle)) return null;
    const manifest = (parse(d.Resources, []) as any[]).filter(r => r?.Type === 3).map(r => parse(r.Path, null)).find(m => m?.Id === 'ManifestTemplate')?.Data;
    const properties: CodeProperty[] = [], dataSets: CodeDataSet[] = [];
    const sets = Object.entries<any>(manifest?.Properties?.DataSetDefinitions ?? {});
    for (const p of parse(d.Properties, []) as any[]) {
        if (p.Type === DATA_SET && Number(p.Usage) !== 1 && !p.PassThroughProperty) {
            const before = p.Name.replace(/Items$/, '');
            const set = sets.find(([n, about]) => (before ? `${n}_` === before : about?.Primary)) ?? sets.find(([n]) => n.toLowerCase() === p.Name.toLowerCase());
            dataSets.push({ name: set?.[0] ?? (before.replace(/_$/, '') || p.Name), property: p.Name, selected: `${before}Selected`, selectedItems: `${before}SelectedItems`, aliases: [] });
        } else if (p.Type !== DATA_SET && !p.PassThroughProperty && !p.ParentDataSetName) {
            properties.push({ name: p.Name, type: Number(p.Type), output: Number(p.Usage) === 1, bound: Number(p.Usage) === 2, usual: String(p.DefaultValue ?? ''), options: (Array.isArray(p.EnumValues) ? p.EnumValues : []).map((o: any) => ({ name: String(o.Name), value: String(o.Value) })) });
        }
    }
    // Which column plays which part: IdColumn, ZoneColumn.
    for (const p of parse(d.Properties, []) as any[]) if (p.ParentDataSetName) dataSets.find(s => s.property === p.ParentDataSetName || s.name === p.ParentDataSetName)?.aliases.push(p.Name);
    return {
        name, properties, dataSets, virtual: manifest?.IsVirtual === true,
        events: [...parse(d.Events, []), ...parse(d.CommonEvents, [])].map((e: any) => String(e?.Name ?? '')).filter(Boolean),
        load: async () => {
            const own = (folder: string, end: RegExp) => zip.names.filter(n => n.startsWith(`${start}${folder}/${name}.`) && end.test(n)).sort();
            const words = own('strings', /\.\d+\.json$/), css = await Promise.all(own('css', /\.css$/).map(n => zip.text(n)));
            return { code: (await zip.text(bundle)) ?? '', css: css.join('\n'), strings: parse(await zip.text(words.find(n => n.endsWith('.1033.json')) ?? words[0] ?? ''), {}) };
        },
    };
}

/** The value a property has before the component's code or the app says something. */
export const usualValue = (p: CodeProperty): any => (p.usual === '' ? null : NUMBERS.has(p.type) ? Number(p.usual) : YES_NO.has(p.type) ? p.usual === 'true' : p.usual);

/** A value as the component's code expects it: plain numbers, yes or no, and the inner value of a choice. */
export function rawValue(p: CodeProperty, value: any): any {
    if (value === undefined || value === null || value === '') return usualValue(p);
    if (NUMBERS.has(p.type)) return Number.isFinite(Number(value)) ? Number(value) : null;
    if (YES_NO.has(p.type)) return value === true || value === 'true' || value === 1;
    if (p.type === CHOICE) { const said = String(value).split('.').pop()!; return p.options.find(o => o.name === said || o.value === value)?.value ?? value; }
    return value;
}

/** What formulas read before the component has said anything. */
export const codeStart = (props: any): Record<string, any> => {
    const code: CodeComponent | undefined = props._Code;
    if (!code) return {};
    return Object.fromEntries([...code.properties.filter(p => p.output || (p.bound && !(p.name in props))).map(p => [p.name, p.output ? null : usualValue(p)]), ...code.dataSets.flatMap(s => [[s.selected, null], [s.selectedItems, []]])]);
};
