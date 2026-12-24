import yaml from 'js-yaml';
import { isBehavior } from './behavior';
import { parseFormula } from './powerfx';

export interface PowerAppControl {
    As: string;
    [key: string]: any;
    _Children?: PowerAppControl[];
}

/**
 * Strips metadata blocks like _Dependencies and _Properties from the parsed YAML.
 */
export const stripMetadata = (data: any): any => {
    if (!data || typeof data !== 'object') return data;
    const cleanData: any = {};
    for (const key in data) {
        if (key === '_Dependencies' || key === '_Properties') continue;
        if (Array.isArray(data[key])) cleanData[key] = data[key].map(stripMetadata);
        else if (typeof data[key] === 'object') cleanData[key] = stripMetadata(data[key]);
        else cleanData[key] = data[key];
    }
    return cleanData;
};

/**
 * Maps Power Apps control type names (classic AND modern) to the renderer's
 * internal renderer keys. Unknown types fall through to their lowercased name.
 */
const TYPE_ALIASES: Record<string, string> = {
    // text
    label: 'label', moderntext: 'label', text: 'label', textcanvas: 'label',
    htmltext: 'htmltext', htmlviewer: 'htmltext', link: 'link', linkcanvas: 'link', modernlink: 'link',
    // inputs
    textinput: 'textinput', moderntextinput: 'textinput', textinputcanvas: 'textinput', textfield: 'textinput', textbox: 'textinput', textarea: 'textinput', searchbox: 'textinput',
    numberinput: 'textinput', modernnumberinput: 'textinput', numberinputcanvas: 'textinput',
    // buttons
    button: 'button', modernbutton: 'button', buttoncanvas: 'button',
    // icons
    icon: 'icon', modernicon: 'icon', iconcanvas: 'icon', classicicon: 'icon',
    // dropdowns / combos
    dropdown: 'dropdown', moderndropdown: 'dropdown', dropdowncanvas: 'dropdown',
    combobox: 'combobox', moderncombobox: 'combobox', comboboxcanvas: 'combobox',
    // pickers
    datepicker: 'datepicker', moderndatepicker: 'datepicker', datepickercanvas: 'datepicker',
    // toggles / checks
    toggle: 'toggle', moderntoggle: 'toggle', togglecanvas: 'toggle', toggleswitch: 'toggle',
    checkbox: 'checkbox', moderncheckbox: 'checkbox', checkboxcanvas: 'checkbox',
    // choosing
    radio: 'radio', modernradio: 'radio', radiogroupcanvas: 'radio', radiogroup: 'radio', listbox: 'listbox',
    tablist: 'tablist', moderntablist: 'tablist', tablistcanvas: 'tablist',
    slider: 'slider', modernslider: 'slider', slidercanvas: 'slider', rating: 'rating',
    // time, progress and figures
    timer: 'timer', progress: 'progress', progresscanvas: 'progress', spinner: 'spinner', spinnercanvas: 'spinner',
    piechart: 'piechart', barchart: 'barchart', columnchart: 'barchart', linechart: 'linechart', legend: 'legend',
    datatable: 'datatable', datatablecolumn: 'datatablecolumn', badge: 'badge', badgecanvas: 'badge',
    richtexteditor: 'richtext', audioplayback: 'audio', videoplayback: 'video', hostcontrol: 'nothing', peninput: 'peninput', pdfviewer: 'pdfviewer', microphone: 'microphone',
    // containers
    groupcontainer: 'groupcontainer', container: 'groupcontainer',
    gallery: 'gallery', galleryexperimental: 'gallery',
    rectangle: 'rectangle', circle: 'circle', partialcircle: 'circle', triangle: 'shape', pentagon: 'shape', hexagon: 'shape', octagon: 'shape', star: 'shape', arrow: 'shape', nextarrow: 'shape', backarrow: 'shape', image: 'image', imagecanvas: 'image',
    form: 'form', editform: 'form', entityform: 'form', formviewer: 'form', typeddatacard: 'typeddatacard', datacard: 'typeddatacard',
    canvascomponent: 'canvascomponent', component: 'canvascomponent',
    screen: 'screen',
};

export const mapType = (controlName: string): string => {
    let typeName = controlName.split('@')[0];
    if (typeName.startsWith('Classic/')) typeName = typeName.replace('Classic/', '');
    const lower = typeName.toLowerCase();
    return TYPE_ALIASES[lower] || lower;
};

/**
 * Normalizes the Power Apps source (.pa.yaml) format into the renderer's
 * internal component tree. Property values are kept as RAW formula strings
 * (e.g. "=RGBA(...)") and evaluated lazily at render time by the Power Fx
 * engine, so the full data/expression context is available.
 */
const normalizeControlSource = (node: any, name: string, components: Record<string, ComponentDefinition> = {}): any => {
    const result: any = { ...(node.Properties || {}) };
    result.ControlName = name;
    if (node.Variant) result.Variant = node.Variant;
    result.As = node.Control ? mapType(node.Control) : 'screen';
    if (node.Control) result._ControlType = node.Control;
    const component = node.ComponentName ? components[node.ComponentName] : undefined;
    if (component) { result.As = 'canvascomponent'; result._Component = component; result._ControlType = node.ComponentName; }
    if (result.As === 'gallery' && result.TemplateFill) result._TemplateFill = result.TemplateFill;

    if (node.Children && Array.isArray(node.Children)) {
        result._Children = node.Children.map((childObj: any) => {
            const childName = Object.keys(childObj)[0];
            return normalizeControlSource(childObj[childName], childName, components);
        });
    }
    return result;
};

/** A canvas component: what it is called, what its properties are when an instance does not set them, and what it draws. */
export interface ComponentDefinition {
    name: string;
    defaults: Record<string, string>;
    children: any[];
    /** Its own properties, and those of them that hold what to do. */
    custom: string[];
    behaviors: string[];
    /** Properties the component works out itself, for the screen to read. */
    outputs: string[];
    /** The names a property that is called like a function gives what it is called with. */
    params: Record<string, string[]>;
    /** False: its variables and collections are its own. */
    globals: boolean;
}

/** `ComponentDefinitions` of the source format. */
function readComponentSource(raw: any): Record<string, ComponentDefinition> {
    const out: Record<string, ComponentDefinition> = {};
    for (const [name, d] of Object.entries<any>(raw ?? {})) {
        const own = Object.entries<any>(d?.CustomProperties ?? {});
        const functions = own.filter(([, p]) => /function|action/i.test(p?.PropertyKind ?? ''));
        out[name] = {
            name, children: [], custom: own.map(([k]) => k),
            behaviors: own.filter(([k, p]) => /event|action/i.test(p?.PropertyKind ?? '') || isBehavior(k)).map(([k]) => k),
            defaults: { ...Object.fromEntries(own.filter(([, p]) => p?.Default != null).map(([k, p]) => [k, p.Default])), ...(d?.Properties ?? {}) },
            outputs: own.filter(([, p]) => /output/i.test(p?.PropertyKind ?? '')).map(([k]) => k),
            params: Object.fromEntries(own.filter(([, p]) => p?.Parameters?.length).map(([k, p]) => [k, p.Parameters.map((one: any) => Object.keys(one)[0])])),
            globals: d?.AccessAppScope === true,
        };
        if (functions.length) out[name].custom = out[name].custom.filter(k => !functions.some(([f]) => f === k) || k in out[name].defaults);
    }
    for (const [name, d] of Object.entries<any>(raw ?? {})) out[name].children = (d?.Children ?? []).map((c: any) => { const n = Object.keys(c)[0]; return normalizeControlSource(c[n], n, out); });
    return out;
}

/**
 * Normalizes an already-parsed YAML object into the renderer's screen tree.
 */
export const parsePowerYAMLObject = (rawJson: any): any => {
    if (!rawJson) return null;
    if (rawJson.Screens) {
        const result: any = {};
        const components = readComponentSource(rawJson.ComponentDefinitions);
        Object.keys(rawJson.Screens).forEach(screenName => {
            result[screenName] = normalizeControlSource(rawJson.Screens[screenName], screenName, components);
        });
        return result;
    }
    return stripMetadata(rawJson);
};

/**
 * Main parser: YAML string -> clean component tree (one entry per screen).
 */
export const parsePowerYAML = (yamlStr: string): any => {
    try {
        return parsePowerYAMLObject(yaml.load(yamlStr));
    } catch (e) {
        console.error('Error parsing YAML:', e);
        return null;
    }
};

/** The variables and collections the app's formulas set. Read before one of them has run, they are blank. */
export const declaredNames = (app: { screens: unknown; onStart: string | null }): string[] => {
    const found = new Set<string>(), seen = new Set<object>();
    const names = (n: any): void => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(names); return; }
        if (n.k === 'call') {
            const call = n.name.toLowerCase(), first = n.args[0];
            if (/^(set|collect|clearcollect|loaddata)$/.test(call) && first?.k === 'id') found.add(first.v);
            const context = call === 'updatecontext' ? first : call === 'navigate' ? n.args[2] : null;
            if (context?.k === 'record') context.fields.forEach((f: any) => found.add(f.key));
        }
        for (const [key, v] of Object.entries(n)) if (key !== 'rawArgs') names(v);
    };
    const read = (text: string) => { if (/\b(Set|Collect|ClearCollect|LoadData|UpdateContext|Navigate)\s*\(/.test(text)) { try { names(parseFormula(text)); } catch { /* not a formula */ } } };
    const walk = (v: unknown) => {
        if (typeof v === 'string') read(v);
        else if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); Object.values(v).forEach(walk); }
    };
    read(app.onStart ?? '');
    walk(app.screens);
    return [...found];
};

/** Every control of the app by its name. */
export const namesOfControls = (screens: unknown): Record<string, any> => {
    const found: Record<string, any> = {}, seen = new Set<object>();
    const walk = (node: any, inside: boolean) => {
        if (!node || typeof node !== 'object' || seen.has(node)) return;
        seen.add(node);
        // The controls inside a component exist once for each place it is used, so by name alone they stand for nothing.
        if (typeof node.ControlName === 'string') found[node.ControlName] ??= inside ? null : node;
        node._Children?.forEach((c: any) => walk(c, inside || node.As === 'gallery'));
        if (node._Component) { found[node._Component.name] ??= null; node._Component.children.forEach((c: any) => walk(c, true)); }
    };
    Object.values(screens ?? {}).forEach(s => walk(s, false));
    return found;
};

const stripEq = (v: any): string | null => (typeof v === 'string' ? v.replace(/^=/, '').trim() : null);

export interface LoadedApp {
    screens: Record<string, any>;
    onStart: string | null;
    names: string[];
    startScreen: string | null;
    /** App.StartScreen when it is a formula and not just a screen's name. */
    startFormula?: string | null;
    fileCount: number;
    /** App.Formulas. */
    formulas?: string | null;
    /** Pictures and sounds by the name formulas use for them. */
    media?: Record<string, string>;
    /** Apps from before 2022: [{ A: 1 }] has a Value column that holds the record. */
    wrapRecords?: boolean;
}

/**
 * Merges any number of *.pa.yaml file contents (an App file + screen files,
 * in either the `Screens:`-wrapped or bare-screen layout) into one app.
 */
export const loadAppFromFiles = (files: { name: string; text: string }[]): LoadedApp => {
    let onStart: string | null = null;
    let startScreen: string | null = null;
    let formulas: string | null = null;
    const components: Record<string, any> = {};
    const screensRaw: Record<string, any> = {};
    let used = 0;

    for (const f of files) {
        let doc: any;
        try { doc = yaml.load(f.text); } catch { continue; }
        if (!doc || typeof doc !== 'object') continue;
        used++;

        if (doc.App?.Properties) {
            if (onStart == null && doc.App.Properties.OnStart) onStart = doc.App.Properties.OnStart;
            formulas ??= doc.App.Properties.Formulas ?? null;
            if (startScreen == null) startScreen = stripEq(doc.App.Properties.StartScreen);
        }
        if (doc.ComponentDefinitions && typeof doc.ComponentDefinitions === 'object') Object.assign(components, doc.ComponentDefinitions);
        if (doc.Screens && typeof doc.Screens === 'object') {
            Object.assign(screensRaw, doc.Screens);
        } else {
            // Bare-screen file: top-level keys that look like controls.
            for (const k of Object.keys(doc)) {
                if (k === 'App' || k === 'ComponentDefinitions' || k.startsWith('_')) continue;
                const v = doc[k];
                if (v && typeof v === 'object' && (v.Children || v.Properties || v.Control)) screensRaw[k] = v;
            }
        }
    }

    const screens = parsePowerYAMLObject({ Screens: screensRaw, ComponentDefinitions: components }) || {};
    const names = Object.keys(screens);
    return { screens, onStart, names, startScreen: startScreen && names.includes(startScreen) ? startScreen : (names[0] || null), startFormula: startScreen && !names.includes(startScreen) ? startScreen : null, fileCount: used, formulas };
};

/**
 * Extracts the App.OnStart formula (if present) from a combined .pa.yaml doc.
 */
export const extractOnStart = (yamlStr: string): string | null => {
    try {
        const raw = yaml.load(yamlStr) as any;
        return raw?.App?.Properties?.OnStart ?? null;
    } catch {
        return null;
    }
};
