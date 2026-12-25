/**
 * Reads an app that was unpacked for source control in the older format: a folder with
 * CanvasManifest.json, `Src/*.fx.yaml`, `DataSources` and `pkgs`. That is how many
 * repositories keep their apps. It is turned back into what a `.msapp` holds, so the rest of
 * the player needs to know one format only.
 *
 * The source leaves out every property that has its usual value. The usual values
 * are in the control's template, and in the app's theme, which goes first.
 */
import type { Zip } from './zip';

interface Item { head: string; rules: [string, string][]; children: Item[]; }
interface Style { name: string; propertyValuesMap?: { property: string; value: string }[]; }

const parse = <T,>(text: string | null, otherwise: T): T => { try { return text ? JSON.parse(text) as T : otherwise; } catch { return otherwise; } };

/** The source: `Name As type.variant:` with formulas and children below it, by how far they are indented. */
export function readSource(text: string): Item[] {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), roots: Item[] = [], open: { deep: number; item: Item }[] = [];
    const deepOf = (l: string) => l.length - l.trimStart().length;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim() || line.trimStart().startsWith('#')) continue;
        const deep = deepOf(line), body = line.trim();
        while (open.length && open[open.length - 1].deep >= deep) open.pop();
        const owner = open[open.length - 1]?.item;
        const quoted = /^"((?:[^"\\]|\\.)*)"\s*:(.*)$/.exec(body);
        const headed = quoted ? null : /^(.+ As .+):$/.exec(body);
        const plain = quoted || headed ? null : /^([^:]+?):(.*)$/.exec(body);
        const key = quoted ? parse(`"${quoted[1]}"`, quoted[1]) : (headed ?? plain)?.[1] ?? '';
        const value = (quoted ? quoted[2] : plain?.[2] ?? '').trim();
        if (!key) continue;
        if (!value) { const item: Item = { head: key, rules: [], children: [] }; (owner ? owner.children : roots).push(item); open.push({ deep, item }); continue; }
        let formula = value;
        if (/^\|[-+]?\d*$/.test(value)) {
            const block: string[] = [];
            while (i + 1 < lines.length && (!lines[i + 1].trim() || deepOf(lines[i + 1]) > deep)) block.push(lines[++i]);
            const edge = deepOf(block.find(l => l.trim()) ?? '');
            formula = block.map(l => l.slice(edge)).join('\n').trimEnd();
        } else if (/^".*"$/.test(value)) formula = parse(value, value);
        owner?.rules.push([key, formula.replace(/^=/, '')]);
    }
    return roots;
}

/** `'My control' As icon.Add` in its three parts. */
function split(head: string): { name: string; type: string; variant: string } | null {
    const word = `(?:'(?:[^']|'')*'|[^\\s'.]+)`, m = new RegExp(`^('(?:[^']|'')*'|.+?) As (${word})(?:\\.(${word}))?$`).exec(head.trim());
    const bare = (t = '') => (t.startsWith("'") ? t.slice(1, -1).replace(/''/g, "'") : t);
    return m ? { name: bare(m[1]), type: bare(m[2]), variant: bare(m[3]) } : null;
}

/** The folders in a package that hold an unpacked app. */
export const unpackedApps = (names: string[]): string[] => names.filter(n => /(^|\/)CanvasManifest\.json$/.test(n)).map(n => n.slice(0, -'CanvasManifest.json'.length)).filter(dir => names.some(n => n.startsWith(`${dir}Src/`) && n.endsWith('.fx.yaml')));

/** The app in `dir` as the package it was unpacked from. */
export async function repack(zip: Zip, dir: string): Promise<Zip> {
    const inside = zip.names.filter(n => n.startsWith(dir)).map(n => n.slice(dir.length));
    const text = (n: string) => zip.text(dir + n), json = async <T,>(n: string, otherwise: T) => parse(await text(n), otherwise);
    const of = (re: RegExp) => inside.filter(n => re.test(n));
    const manifest = await json<any>('CanvasManifest.json', {}), templates = await json<Record<string, any>>('ControlTemplates.json', {});
    const phone = /portrait/i.test(String(manifest.Properties?.DocumentLayoutOrientation));

    const usual: Record<string, Record<string, string>> = {};
    await Promise.all(of(/^pkgs\/[^/]+\.xml$/).map(async n => {
        const root = new DOMParser().parseFromString((await text(n)) ?? '', 'application/xml').documentElement, values: Record<string, string> = {};
        for (const p of root.querySelectorAll('*')) {
            if (p.localName !== 'property' && p.localName !== 'includeProperty') continue;
            const value = (phone ? p.getAttribute('phoneDefaultValue') : p.getAttribute('webDefaultValue')) ?? p.getAttribute('defaultValue'), name = p.getAttribute('name');
            if (!name || !value || value.includes('##')) continue;
            values[name] = plainText(p, value.replace(/%(\w+)\.RESERVED%/g, '$1'));
        }
        usual[(root.getAttribute('name') ?? '').toLowerCase()] = values;
    }));
    const themes = await json<any>('Src/Themes.json', {}), theme = (themes.CustomThemes ?? []).find((t: any) => t.name === themes.CurrentTheme) ?? themes.CustomThemes?.[0];
    const palette = new Map<string, string>((theme?.palette ?? []).map((p: any) => [p.name, String(p.value)]));
    const styles = new Map<string, Record<string, string>>((theme?.styles ?? []).map((s: Style) => [s.name, Object.fromEntries((s.propertyValuesMap ?? []).map(v => [v.property, fill(String(v.value))]))]));
    function fill(value: string): string { return value.replace(/%Palette\.(\w+)%/g, (_, n) => palette.get(n) ?? '').replace(/%(\w+)\.RESERVED%/g, '$1'); }
    const styleOf: Record<string, string> = {};
    await Promise.all(of(/^Src\/EditorState\/.*\.json$/).map(async n => { for (const [name, state] of Object.entries((await json<any>(n, {})).ControlStates ?? {})) styleOf[name] = (state as any).StyleName ?? ''; }));

    const components = new Map<string, any>();
    for (const n of of(/^(Src|pkgs)\/Components\/[^/]+\.json$/)) { const c = await json<any>(n, {}); const name = c.ComponentManifest?.Name; if (name && !components.has(name)) components.set(name, c); }
    // Code components: what they are, and their files, which were put aside.
    const codes = await Promise.all(of(/^pkgs\/PcfControlTemplates\/[^/]+\.json$/).map(n => json<any>(n, {})));
    const codeOf = (id: string) => { const bare = id.replace(/\([\da-f-]{36}\)$/i, ''); return codes.find(c => c.ControlConstructor && bare.endsWith(`${c.ControlNamespace}.${c.ControlConstructor}`)); };
    const build = (item: Item): any => {
        const head = split(item.head);
        if (!head) return null;
        const told = templates[head.type], id = String(told?.Id ?? '').split('/').pop() ?? '';
        const template = components.has(head.type) ? head.type : told?.IsPcfControl && /_/.test(id) ? id : told?.Name ?? head.type;
        const given: Record<string, string> = components.has(head.type) ? {} : { ...usual[template.toLowerCase()], ...styles.get(styleOf[head.name]) };
        if (/^icon$/i.test(template) && head.variant) given.Icon = `Icon.${head.variant}`;
        if (/^(horizontal|vertical)AutoLayout/i.test(head.variant)) given.LayoutDirection = `LayoutDirection.${/^h/i.test(head.variant) ? 'Horizontal' : 'Vertical'}`;
        // Children are written from front to back in some versions and carry no place in others: ZIndex says it when there is one.
        const rules = Object.entries({ ...given, ...Object.fromEntries(item.rules) }).map(([Property, InvariantScript]) => ({ Property, InvariantScript }));
        return { Name: head.name, VariantName: head.variant, Rules: rules, Children: item.children.map(build).filter(Boolean), Template: { Name: template, ...(told?.IsPcfControl ? { DynamicControlDefinitionJson: codeOf(id) } : {}) } };
    };

    const made = new Map<string, string>(), screens: string[] = manifest.ScreenOrder ?? [];
    const keep = (name: string, value: unknown) => made.set(name, JSON.stringify(value));
    for (const [i, n] of of(/^Src\/[^/]+\.fx\.yaml$/).entries()) {
        const top = readSource((await text(n)) ?? '').map(build).find(Boolean);
        if (!top) continue;
        if (/^appinfo$/i.test(top.Template.Name)) top.Template.Name = 'appinfo';
        const at = screens.indexOf(top.Name);
        keep(`Controls/${i + 1}.json`, { TopParent: { ...top, Index: at < 0 ? 1000 + i : at } });
    }
    const seen = new Set<string>();
    for (const [i, n] of of(/^(Src|pkgs)\/Components\/[^/]+\.fx\.yaml$/).entries()) {
        const top = readSource((await text(n)) ?? '').map(build).find(Boolean), about = components.get(top?.Name);
        if (!top || seen.has(top.Name)) continue;
        seen.add(top.Name);
        top.Template = { Name: top.Name, IsComponentDefinition: true, CustomProperties: about?.CustomProperties ?? [], ComponentDefinitionInfo: { Name: top.Name, AllowAccessToGlobals: about?.ComponentManifest?.AllowAccessToGlobals } };
        keep(`Components/${i + 1}.json`, { TopParent: top });
    }
    const sources = (await Promise.all(of(/^DataSources\/[^/]+\.json$/).map(n => json<any>(n, [])))).flat();
    for (const s of sources) if (s?.Type === 'ServiceInfo' && !s.WadlMetadata) { const file = inside.find(n => n.startsWith('pkgs/Wadl/') && decode(n) === `pkgs/Wadl/${s.Name}.xml`), wadl = file ? await text(file) : null; if (wadl) s.WadlMetadata = { WadlXml: wadl }; }
    keep('References/DataSources.json', { DataSources: sources });
    keep('Properties.json', manifest.Properties ?? {});
    const pictures = of(/^Assets\/.+\.(?!json$)\w+$/i), files = new Map(pictures.map(n => [n, dir + n]));
    for (const n of inside) { const own = /^Other\/(?:.*\/)?(Resources\/Controls\/.+)$/.exec(n); if (own) files.set(own[1], dir + n); }
    keep('References/Resources.json', { Resources: pictures.map(n => ({ Name: decode(n.split('/').pop()!.replace(/\.\w+$/, '')), Path: n, ResourceKind: 'LocalFile' })) });
    return { names: [...made.keys(), ...files.keys()], text: async n => made.get(n) ?? (files.has(n) ? zip.text(files.get(n)!) : null), bytes: async n => (files.has(n) ? zip.bytes(files.get(n)!) : null) };
}

const decode = (name: string): string => { try { return decodeURIComponent(name); } catch { return name; } };

/** Templates write words without quotes, and say `isExpr` when a value is a formula. */
function plainText(property: Element, value: string): string {
    const type = property.getAttribute('datatype') ?? '';
    if (property.getAttribute('isExpr') === 'true' || !/^(string|text|image|hyperlink)$/i.test(type) || /^".*"$|^-?[\d.]+$|^(true|false)$/.test(value.trim())) return value;
    return `"${value.replace(/"/g, '""')}"`;
}

/** Files of a dropped folder, read like a package. */
export function folderOf(files: { path: string; file: File }[]): Zip {
    const by = new Map(files.map(f => [f.path.replace(/^\/+/, ''), f.file]));
    return { names: [...by.keys()], text: async n => (await by.get(n)?.text())?.replace(/^\uFEFF/, '') ?? null, bytes: async n => { const f = by.get(n); return f ? new Uint8Array(await f.arrayBuffer()) : null; } };
}
