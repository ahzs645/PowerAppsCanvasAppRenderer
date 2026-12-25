import React from 'react';
import PositionWrapper from './PositionWrapper';
import { usePowerFx } from '../context/PowerFxContext';
import { noteProblem, markRow, type Scope } from '../utils/powerfx';
import { isBehavior } from '../utils/behavior';
import { ChatbotRenderer, GridRenderer, MixedRealityRenderer, ModelRenderer, ObjectDetectorRenderer } from './renderers/ServiceRenderers';
import { CodeComponentRenderer } from './renderers/CodeComponentRenderer';
import { startingValues } from '../utils/starting';
import { KNOWN_TYPES } from '../utils/drawn';
import type { ComponentDefinition } from '../utils/parser';
import {
    LabelRenderer,
    ButtonRenderer,
    TextInputRenderer,
    RectangleRenderer,
    IconRenderer,
    ImageRenderer,
    DatePickerRenderer,
    CircleRenderer,
    GroupContainerRenderer,
    DropdownRenderer,
    FormRenderer,
    TypedDataCardRenderer,
    ComboboxRenderer,
    ScreenRenderer,
    ToggleRenderer,
    hasIcon,
    toDisplay,
} from './renderers/BasicRenderers';
import {
    HtmlRenderer, CheckboxRenderer, SliderRenderer, RatingRenderer, ChoicesRenderer, TimerRenderer, ProgressRenderer, SpinnerRenderer, LinkRenderer, BadgeRenderer,
    ShapeRenderer, ChartRenderer, LegendRenderer, DataTableRenderer, RichTextRenderer, MediaRenderer, type TableColumn,
} from './renderers/MoreRenderers';

import {
    PenRenderer, AutoWidthLabelRenderer, ElevationRenderer, KitIconRenderer, KeyedRenderer, SearchBoxRenderer, DetailsListRenderer, PersonaRenderer, HeaderRenderer, CardRenderer, InfoButtonRenderer, ShimmerRenderer, FilesRenderer,
} from './renderers/KitRenderers';
import { PickRenderer, MicrophoneRenderer, PdfRenderer } from './renderers/InputRenderers';

/** The gallery row or component instance the control sits in. */
/** A screen's side: the app's, unless its formula makes it larger, as Max(App.Width, 1024) does in a narrow window. */
const whole = (side: unknown, app: unknown) => (typeof side === 'number' && typeof app === 'number' && side > app ? side : '100%');
const ScopeContext = React.createContext<Scope | undefined>(undefined);
/** The form a card belongs to. */
const FormContext = React.createContext<{ key: string; item: any } | null>(null);

interface ControlMapperProps {
    control: any;
    highlightedControls?: Set<string>;
    isParentAutoLayout?: boolean;
    parentProps?: any;
    appId?: string | null;
    appImages?: any[];
    onImageUploaded?: (img: any) => void;
    selectedControlName?: string | null;
    onSelectControl?: (name: string) => void;
    onContextMenu?: (e: React.MouseEvent, name: string) => void;
    itemContext?: any;
}


/** What other controls read from an input before anyone has touched it. */
const KEYED = { pivot: 'tabs', nav: 'nav', commandbar: 'bar', contextmenu: 'menu', subwaynav: 'steps', breadcrumb: 'path', taglist: 'tags' } as const;

const EXTRA_KEYS = ['TemplateHeight', 'AllItemsCount', 'Text', 'Value', 'Selected', 'SelectedItems', 'SelectedText', 'SelectedDate', 'AllItems', 'HtmlText', 'Mode', 'Valid', 'Unsaved', 'Error', 'ErrorKind', 'LastSubmit',
    'SearchText', 'SelectedKey', 'SortEventColumn', 'SortEventDirection', 'EventName', 'AutoWidth', 'Media', 'FileName', 'Attachments'];
const SKIP_KEYS = new Set(['As', 'ControlName', '_Children', 'Control', '_ControlType', 'Properties', 'Variant']);

const ControlMapper: React.FC<ControlMapperProps> = ({
    control,
    highlightedControls,
    isParentAutoLayout,
    parentProps,
    appId,
    appImages,
    onImageUploaded,
    selectedControlName,
    onSelectControl,
    onContextMenu,
    itemContext,
}) => {
    const { evaluate, execute: runAction, registerControl, setLive, store, version } = usePowerFx();
    const scope = React.useContext(ScopeContext);
    const form = React.useContext(FormContext);
    const [measured, setMeasured] = React.useState<{ Width?: number; Height?: number } | null>(null);
    const execute = React.useCallback((action: string, item?: any, self?: any) => runAction(action, item, self, parentProps, scope), [runAction, parentProps, scope]);

    if (!control || !control.As) return null;
    const type = control.As.toLowerCase();
    const key: string = (scope?.prefix ?? '') + control.ControlName;
    const component: ComponentDefinition | undefined = control._Component;

    // Every property is worked out when something first asks for it, so Self.Width is ready for the property that reads it.
    const { evaluated: evaluatedControl, inside } = React.useMemo(() => {
        const self: any = { ControlName: control.ControlName, _Key: key, As: control.As, _ControlType: control._ControlType, _Packaged: control._Packaged };
        if (control._Code) self._Code = control._Code;
        for (const name of ['Variant', 'OnSelect', ...Object.keys(control).filter(isBehavior)]) if (control[name] !== undefined) self[name] = control[name];
        const within: Scope | undefined = component ? { prefix: `${key}/`, binds: { [component.name]: self }, own: !component.globals, outer: component.globals ? scope : undefined } : undefined;
        const behaviors = new Set(component?.behaviors);
        const define = (name: string, raw: any, from: Scope | undefined, item: any) => {
            let known = typeof raw !== 'string', value = raw, busy = false;
            Object.defineProperty(self, name, { enumerable: true, configurable: true, get: () => {
                if (known) return value;
                if (busy) return null; // a property that reads itself
                busy = true;
                value = evaluate(raw, self, parentProps, item, from);
                if (name === 'Items' && type === 'gallery' && !Array.isArray(value)) value = [];
                busy = false; known = true;
                return value;
            } });
        };
        // A property with parameters is called like a function, with its parameters as names in the formula.
        let deep = 0;
        const called = (name: string, raw: any, from: Scope | undefined) => Object.defineProperty(self, name, { enumerable: true, configurable: true, value: (...given: any[]) => {
            if (deep > 100) return null;
            deep++;
            try { return evaluate(raw, self, parentProps, itemContext, { ...(from ?? { prefix: '' }), binds: { [component!.name]: self, ...from?.binds, ...Object.fromEntries(component!.params[name].map((p, i) => [p, given[i] ?? null])) } }); } finally { deep--; }
        } });
        for (const name of Object.keys(control)) {
            if (SKIP_KEYS.has(name) || name.startsWith('_') || isBehavior(name) || behaviors.has(name)) continue;
            // Packages copy what the component says itself into the instance: that is still the component's own formula.
            if (component && control[name] === component.defaults[name] && !component.behaviors.includes(name) && component.custom.includes(name)) { if (component.params[name]) called(name, control[name], within); else define(name, control[name], within, undefined); continue; }
            if (component?.params[name] && !component.outputs.includes(name)) { called(name, control[name], scope); continue; }
            define(name, control[name], scope, itemContext);
        }
        if (component) {
            for (const [name, raw] of Object.entries(component.defaults)) if (!behaviors.has(name) && !isBehavior(name) && (control[name] === undefined || component.outputs.includes(name))) { if (component.params[name]) called(name, raw, within); else define(name, raw, within, undefined); }
            // Inside the component its events are called like functions: Header.OnMenu()
            for (const name of behaviors) {
                const formula = control[name] ?? component.defaults[name];
                Object.defineProperty(self, name, { enumerable: name !== 'OnSelect', configurable: true, value: () => (formula ? evaluate(formula, self, parentProps, itemContext, scope) : null) });
            }
        }
        if (type === 'screen') {
            self.X ??= 0; self.Y ??= 0;
            const app = store.controls.App;
            if (!('Width' in self)) self.Width = app?.Width ?? '100%';
            if (!('Height' in self)) self.Height = app?.Height ?? '100%';
            for (const name of ['Size', 'Orientation']) if (!(name in self)) self[name] = store.screens[control.ControlName]?.[name] ?? null;
        }
        // The size it came out at, where the container or its text decides that.
        if (measured) for (const side of ['Width', 'Height'] as const) if (measured[side] !== undefined) Object.defineProperty(self, side, { enumerable: true, configurable: true, writable: true, value: measured[side] });
        // What the control holds now: Self.Value, Self.Selected. These are kept out of a copy of the properties.
        const starting = () => startingValues(type, self);
        for (const name of EXTRA_KEYS) {
            const live = store.live[key];
            if (live && name in live) { if (!(name in self) || type === 'form' || type === 'typeddatacard') Object.defineProperty(self, name, { enumerable: false, configurable: true, value: live[name] }); }
            else if (!(name in self)) Object.defineProperty(self, name, { enumerable: false, configurable: true, get: () => starting()[name] ?? null });
        }
        if (type === 'form' && /view/i.test(String(self.Mode))) self.DisplayMode = 'DisplayMode.View';
        const evaluated: any = { ...self };
        // A font the computer lacks falls back to one like it, not to the browser's serif one.
        if (typeof evaluated.Font === 'string' && evaluated.Font && !evaluated.Font.includes(',')) evaluated.Font = `"${evaluated.Font.replace(/["']/g, '').replace(/^Font\./, '')}", "Segoe UI", Inter, system-ui, sans-serif`;
        if (/none$/i.test(String(evaluated.BorderStyle ?? ''))) evaluated.BorderThickness = 0;
        return { evaluated, inside: within };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [control, parentProps, evaluate, itemContext, version, scope, measured]);

    // In an auto-layout container the container decides, and a label can grow with its text: use what came out.
    const align = String(evaluatedControl.AlignInContainer ?? '');
    const upright = /vertical/i.test(String(parentProps?.LayoutDirection ?? ''));
    const placed = Boolean(isParentAutoLayout && align);
    const stretched = placed && (/stretch/i.test(align) || (/setby/i.test(align) && /stretch/i.test(String(parentProps?.LayoutAlignItems ?? ''))));
    const fills = placed && Number(evaluatedControl.FillPortions) > 0;
    const grows = type === 'label' && (evaluatedControl.AutoHeight === true || evaluatedControl.AutoHeight === 'true') && control._Packaged;
    const measures = stretched || fills || grows;
    const wide = !grows && (upright ? stretched : fills), tall = Boolean(grows || (upright ? fills : stretched));
    // Two controls that size each other could go on for ever: a run of changes without a pause is cut short.
    const sized = React.useRef({ n: 0, at: 0, w: -1, h: -1 });
    const onSize = React.useCallback((w: number, h: number) => {
        const s = sized.current, now = Date.now();
        if (Math.abs(s.w - w) < 1 && Math.abs(s.h - h) < 1) return;
        s.n = now - s.at > 500 ? 0 : s.n + 1; s.at = now;
        if (s.n > 20) return;
        s.w = w; s.h = h;
        setMeasured({ ...(wide ? { Width: w } : {}), ...(tall ? { Height: h } : {}) });
    }, [wide, tall]);
    React.useEffect(() => { if (!measures) setMeasured(null); }, [measures]);
    const own = evaluatedControl;

    // Register evaluated props + OnSelect handler for cross-control refs / Select().
    React.useEffect(() => {
        const record = { ...own, ...startingValues(type, evaluatedControl) };
        const place = { scope, parent: parentProps, item: itemContext };
        registerControl(key, record, control.OnSelect, place);
        // Outside the gallery the plain name stands for the control of the last row. Every row says so in turn, which is no change.
        if (scope?.gallery) registerControl((scope.outer?.prefix ?? '') + control.ControlName, record, control.OnSelect, { ...place, quiet: true });
    }, [key, control.ControlName, own, evaluatedControl, registerControl, control.OnSelect, type, scope, parentProps, itemContext]);

    const source = type === 'form' && typeof control.DataSource === 'string' ? control.DataSource.replace(/^=\s*/, '').trim().replace(/^\[@(.*)\]$/, '$1').replace(/^'(.*)'$/, '$1') : null;
    const formNow = type === 'form' ? { ...evaluatedControl, ...startingValues(type, evaluatedControl), ...store.live[key] } : null;
    const adding = /new/i.test(String(formNow?.Mode ?? ''));
    const formItem = React.useMemo(() => (type !== 'form' ? null : adding ? {} : Array.isArray(evaluatedControl.Item) ? evaluatedControl.Item[0] ?? null : evaluatedControl.Item ?? null), [type, adding, evaluatedControl.Item]);
    const formValue = React.useMemo(() => (type === 'form' ? { key, item: formItem } : null), [type, key, formItem]);
    React.useEffect(() => {
        if (type === 'form') Object.assign(store.forms[key] ??= { source, item: null, cards: {} }, { source, item: formItem, onSuccess: control.OnSuccess, onFailure: control.OnFailure, onReset: control.OnReset, scope });
        if (type === 'typeddatacard' && form) {
            const names: string[] = [];
            const collect = (nodes: any[]) => nodes?.forEach(n => { names.push((scope?.prefix ?? '') + n.ControlName); collect(n._Children); });
            collect(control._Children);
            // The column by the name formulas use for it, which can differ from the one the table keeps.
            const shown = /^=?\s*ThisItem\.(?:'((?:[^']|'')+)'|(\w+))\s*$/.exec(control.Default ?? '');
            const cards = (store.forms[form.key] ??= { source: null, item: null, cards: {} }).cards;
            cards[key] = { field: shown?.[1] ?? shown?.[2] ?? toDisplay(evaluatedControl.DataField), title: toDisplay(evaluatedControl.DisplayName), update: evaluatedControl.DataField ? control.Update : undefined, required: evaluatedControl.Required === true, scope, self: evaluatedControl, item: itemContext, inside: names };
        }
    });
    React.useEffect(() => () => { if (type === 'form') delete store.forms[key]; else if (type === 'typeddatacard' && form) delete store.forms[form.key]?.cards[key]; }, [type, key, form, store]);

    // OnVisible runs each time a screen opens, after the OnHidden of the one before it. The children
    // are registered by then, so it can Select() a button of its own screen.
    const shownRef = React.useRef<{ name: string; onHidden?: string } | null>(null);
    React.useEffect(() => {
        if (type !== 'screen' || shownRef.current?.name === control.ControlName) return;
        const before = shownRef.current;
        shownRef.current = { name: control.ControlName, onHidden: control.OnHidden };
        if (before?.onHidden) execute(before.onHidden);
        if (control.OnVisible) execute(control.OnVisible, itemContext, evaluatedControl);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [type, control.ControlName]);

    React.useEffect(() => {
        if (!KNOWN_TYPES.has(type)) noteProblem(store, `${control._ControlType || type} is not drawn: a dashed box takes its place.`);
        if (type === 'icon' && !hasIcon(evaluatedControl.Icon)) noteProblem(store, `${evaluatedControl.Icon} has no picture here: a star takes its place.`);
    }, [type, control._ControlType, store, evaluatedControl.Icon]);

    const onCodeProblem = React.useCallback((text: string) => noteProblem(store, text), [store]);

    const parentForChildren = React.useMemo(() => {
        if (type === 'form') return { ...own, ...startingValues(type, evaluatedControl), ...store.live[key] };
        if (type === 'typeddatacard') return { ...own, Error: '', Valid: true, ...store.live[key] };
        return own;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [own, type, key, version]);

    // Visibility (undefined / blank -> hidden, matching Power Apps).
    if (control.Visible !== undefined) {
        const v = evaluatedControl.Visible;
        if (v === false || v === null || v === undefined || v === '' || v === 0 || v === 'false') return type === 'timer' ? <div style={{ display: 'none' }}><TimerRenderer props={{ ...evaluatedControl, _itemContext: itemContext, _onAction: execute, _setLive: (values: any, quiet?: boolean) => setLive(key, values, quiet), _resets: store.resets[key] ?? 0, _watched: store.wanted.has(key) }} /></div> // a hidden timer still runs, and so do those in a hidden container
            : <>{component || scope?.gallery ? null : timersIn(control).map(t => <ControlMapper key={t.ControlName} control={{ ...t, Visible: '=false' }} parentProps={parentForChildren} itemContext={itemContext} appId={appId} appImages={appImages} />)}</>;
    }

    const isHighlighted = highlightedControls?.has(control.ControlName);

    const depth = (() => { let n = 0; for (let at = scope; at; at = at.outer) n++; return n; })();
    if (depth > 30) return null;

    const positionProps = {
        x: type === 'screen' ? 0 : evaluatedControl.X,
        y: type === 'screen' ? 0 : evaluatedControl.Y,
        width: type === 'screen' ? whole(evaluatedControl.Width, store.controls.App?.Width) : fills && !upright || stretched && upright ? 'auto' : evaluatedControl.Width,
        height: type === 'screen' ? whole(evaluatedControl.Height, store.controls.App?.Height) : grows || fills && upright || stretched && !upright ? 'auto' : evaluatedControl.Height,
        alignSelf: placed && !stretched ? (/center/i.test(align) ? 'center' : /end/i.test(align) ? 'flex-end' : /start/i.test(align) ? 'flex-start' : 'auto') as React.CSSProperties['alignSelf'] : undefined,
        onSize: measures ? onSize : undefined,
        spills: type === 'infobutton' || type === 'contextmenu' || type === 'commandbar' || type === 'peoplepicker' || type === 'tagpicker',
        minWidth: placed && !fills ? undefined : evaluatedControl.LayoutMinWidth,
        minHeight: placed && !fills ? undefined : evaluatedControl.LayoutMinHeight,
        fillPortions: evaluatedControl.FillPortions !== undefined ? Number(evaluatedControl.FillPortions) : undefined,
        name: control.ControlName,
        isHighlighted,
        isSelected: selectedControlName === control.ControlName,
        onSelect: onSelectControl,
        onContextMenu,
        label: typeof evaluatedControl.AccessibleLabel === 'string' && !['button', 'textinput', 'datepicker'].includes(type) ? evaluatedControl.AccessibleLabel : undefined,
        tooltip: typeof evaluatedControl.Tooltip === 'string' ? evaluatedControl.Tooltip : undefined,
        // A label, icon or shape with a formula can be reached with Tab and pressed with Enter or Space. Buttons and inputs can already.
        tabIndex: control.OnSelect && ['label', 'icon', 'rectangle', 'image', 'circle'].includes(type) ? Number(evaluatedControl.TabIndex ?? (type === 'icon' ? 0 : -1)) : undefined,
        focusRing: Number(evaluatedControl.FocusedBorderThickness) > 0 ? `${Number(evaluatedControl.FocusedBorderThickness)}px solid ${evaluatedControl.FocusedBorderColor || '#000'}` : undefined,
        pressable: Boolean(control.OnSelect),
    };

    const extendedProps = {
        ...evaluatedControl,
        _onAction: execute,
        _itemContext: itemContext,
        // Rows of a gallery share a control's name, so what was typed there is not kept for the next time the screen opens.
        _live: scope?.gallery ? undefined : store.live[key],
        _setLive: (values: any, quiet?: boolean) => { if (scope?.gallery) setLive((scope.outer?.prefix ?? '') + control.ControlName, values, true); setLive(key, values, quiet); },
        _resets: store.resets[key] ?? 0,
        _watched: type === 'timer' && (store.wanted.has(key) || /Self\.Value/.test(control.Text ?? '')),
    };

    const isContainerAutoLayout = control.Variant === 'AutoLayout' || type === 'form';

    const childrenNodes = (component ? component.children : control._Children)?.map((child: any, index: number) => (
        <ControlMapper
            key={child.ControlName || index}
            control={child}
            highlightedControls={highlightedControls}
            isParentAutoLayout={isContainerAutoLayout}
            parentProps={parentForChildren}
            appId={appId}
            appImages={appImages}
            onImageUploaded={onImageUploaded}
            selectedControlName={selectedControlName}
            onSelectControl={onSelectControl}
            onContextMenu={onContextMenu}
            itemContext={component ? undefined : type === 'form' ? formItem ?? {} : itemContext}
        />
    ));

    let Renderer: React.ReactNode = null;

    switch (type) {
        case 'label':
            Renderer = <LabelRenderer props={extendedProps} />;
            break;
        case 'button':
            Renderer = <ButtonRenderer props={extendedProps} />;
            break;
        case 'textinput':
            Renderer = <TextInputRenderer props={extendedProps} />;
            break;
        case 'icon':
            Renderer = <IconRenderer props={extendedProps} />;
            break;
        case 'toggle':
            Renderer = <ToggleRenderer props={extendedProps} />;
            break;
        case 'image':
            Renderer = <ImageRenderer props={extendedProps} appId={appId} appImages={appImages} onUploadSuccess={onImageUploaded} />;
            break;
        case 'gallery': {
            const items: any[] = Array.isArray(evaluatedControl.Items) ? evaluatedControl.Items : [];
            const horizontal = control.Variant === 'Horizontal' || /horizontal/i.test(String(evaluatedControl.Layout ?? ''));
            const padding = Number(evaluatedControl.TemplatePadding) || 0;
            const across = Math.max(1, Math.floor(Number(evaluatedControl.WrapCount) || 1));
            const template = Number(evaluatedControl.TemplateSize) || 100;
            const room = (horizontal ? Number(own.Height) : Number(own.Width)) || 0;
            const side = Math.max(0, (room - padding * (across + 1)) / across);
            const parentOfRow = { ...own, TemplateWidth: horizontal ? template : side, TemplateHeight: horizontal ? side : template, TemplateSize: template };
            const shared = { control, galleryKey: key, scope, parentProps: parentOfRow, flexible: control._Flexible, highlightedControls, appId, appImages, onImageUploaded, selectedControlName, onSelectControl, onContextMenu };
            Renderer = (
                <div style={{
                    width: '100%', height: '100%', boxSizing: 'border-box',
                    display: 'flex',
                    flexDirection: horizontal === (across === 1) ? 'row' : 'column',
                    flexWrap: across > 1 ? 'wrap' : undefined,
                    alignContent: across > 1 ? 'flex-start' : undefined,
                    gap: padding || undefined,
                    padding: padding || undefined,
                    overflowX: horizontal ? 'auto' : 'hidden',
                    overflowY: horizontal ? 'hidden' : 'auto',
                    backgroundColor: evaluatedControl.Fill || 'transparent',
                    border: evaluatedControl.BorderThickness > 0 && evaluatedControl.BorderColor && control._Packaged ? `${evaluatedControl.BorderThickness}px solid ${evaluatedControl.BorderColor}` : undefined,
                }}>
                    {items.map((item, i) => (
                        <GalleryRow key={i} index={i} item={item} {...shared}
                            // Selected is set before the pressed control's own formula runs. The gallery's OnSelect runs only
                            // for a control without a formula of its own, which in Power Apps is Select(Parent).
                            onClickCapture={() => setLive(key, { Selected: item }, true)}
                            onClick={(e: React.MouseEvent) => {
                                const own = (e.target as HTMLElement).closest('[data-on-select]');
                                if (own && e.currentTarget.contains(own)) return;
                                if (control.OnSelect) execute(control.OnSelect, item, evaluatedControl);
                                else if (store.wanted.has(key)) setLive(key, { Selected: item });
                            }}
                            style={{
                            position: 'relative',
                            flex: '0 0 auto',
                            boxSizing: 'border-box',
                            width: horizontal ? template : across > 1 || padding ? side : '100%',
                            height: horizontal ? (across > 1 || padding ? side : '100%') : template,
                        }} />
                    ))}
                </div>
            );
            break;
        }
        case 'datepicker':
            Renderer = <DatePickerRenderer props={extendedProps} />;
            break;
        case 'rectangle':
            Renderer = <RectangleRenderer props={extendedProps} />;
            break;
        case 'groupcontainer':
            Renderer = <GroupContainerRenderer props={extendedProps}>{childrenNodes}</GroupContainerRenderer>;
            break;
        case 'dropdown':
            Renderer = <DropdownRenderer props={extendedProps} />;
            break;
        case 'combobox':
            Renderer = <ComboboxRenderer props={extendedProps} />;
            break;
        case 'form':
            Renderer = <FormContext.Provider value={formValue}><FormRenderer props={extendedProps}>{childrenNodes}</FormRenderer></FormContext.Provider>;
            if (!adding && formItem == null && !control._Children?.some((c: any) => !/datacard/.test(c.As))) Renderer = <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#605e5c', fontSize: 14, backgroundColor: evaluatedControl.Fill || 'transparent' }}>No item to display</div>;
            break;
        case 'typeddatacard':
            Renderer = <TypedDataCardRenderer props={extendedProps}>{childrenNodes}</TypedDataCardRenderer>;
            break;
        case 'screen':
            Renderer = <ScreenRenderer props={extendedProps}>{childrenNodes}</ScreenRenderer>;
            break;
        case 'circle':
            Renderer = <CircleRenderer props={extendedProps} />;
            break;
        case 'autowidthlabel': Renderer = <AutoWidthLabelRenderer props={extendedProps} />; break;
        case 'elevation': Renderer = <ElevationRenderer props={extendedProps} />; break;
        case 'kiticon': Renderer = <KitIconRenderer props={extendedProps} />; break;
        case 'pivot': case 'nav': case 'commandbar': case 'contextmenu': case 'subwaynav': case 'breadcrumb': case 'taglist': Renderer = <KeyedRenderer props={extendedProps} as={KEYED[type as keyof typeof KEYED]} />; break;
        case 'searchbox': Renderer = <SearchBoxRenderer props={extendedProps} />; break;
        case 'detailslist': Renderer = <DetailsListRenderer props={extendedProps} />; break;
        case 'persona': Renderer = <PersonaRenderer props={extendedProps} />; break;
        case 'facepile': Renderer = <PersonaRenderer props={extendedProps} many />; break;
        case 'header': Renderer = <HeaderRenderer props={extendedProps} />; break;
        case 'card': Renderer = <CardRenderer props={extendedProps} />; break;
        case 'infobutton': Renderer = <InfoButtonRenderer props={extendedProps} />; break;
        case 'shimmer': Renderer = <ShimmerRenderer props={extendedProps} />; break;
        case 'attachments': Renderer = <FilesRenderer props={extendedProps} />; break;
        case 'codecomponent': Renderer = <CodeComponentRenderer props={extendedProps} onProblem={onCodeProblem} />; break;
        case 'grid': {
            const read = (raw: any) => (typeof raw === 'string' ? evaluate(raw, undefined, own, undefined, scope) : raw);
            const columns = (control._Children ?? []).filter((c: any) => /dataField$/i.test(c._ControlType ?? '')).map((c: any) => {
                const name = toDisplay(read(c.FieldName));
                return { name, title: toDisplay(read(c.HeaderText)) || toDisplay(read(c.FieldDisplayName)) || name, width: Number(read(c.ColumnWidth ?? c.MinimumWidth)) || 140, order: Number(read(c.Order)) || 0, cell: (row: any) => toDisplay(row?.[name]) };
            }).sort((a: any, b: any) => a.order - b.order);
            Renderer = <GridRenderer props={extendedProps} columns={columns} />;
            break;
        }
        case 'chatbot': Renderer = <ChatbotRenderer props={extendedProps} />; break;
        case 'objectdetector': Renderer = <ObjectDetectorRenderer props={extendedProps} />; break;
        case 'model3d': Renderer = <ModelRenderer props={extendedProps} />; break;
        case 'modelmr': Renderer = <MixedRealityRenderer props={extendedProps} />; break;
        case 'peoplepicker': Renderer = <PickRenderer props={extendedProps} people />; break;
        case 'tagpicker': Renderer = <PickRenderer props={extendedProps} />; break;
        case 'microphone': Renderer = <MicrophoneRenderer props={extendedProps} />; break;
        case 'pdfviewer': Renderer = <PdfRenderer props={extendedProps} />; break;
        case 'peninput': Renderer = <PenRenderer props={extendedProps} />; break;
        case 'addmedia': Renderer = <FilesRenderer props={extendedProps} picture />; break;
        case 'htmltext': Renderer = <HtmlRenderer props={extendedProps} />; break;
        case 'checkbox': Renderer = <CheckboxRenderer props={extendedProps} />; break;
        case 'slider': Renderer = <SliderRenderer props={extendedProps} />; break;
        case 'rating': Renderer = <RatingRenderer props={extendedProps} />; break;
        case 'radio': Renderer = <ChoicesRenderer props={extendedProps} as="radio" />; break;
        case 'listbox': Renderer = <ChoicesRenderer props={extendedProps} as="list" />; break;
        case 'tablist': Renderer = <ChoicesRenderer props={extendedProps} as="tabs" />; break;
        case 'timer': Renderer = <TimerRenderer props={extendedProps} />; break;
        case 'progress': Renderer = <ProgressRenderer props={extendedProps} />; break;
        case 'spinner': Renderer = <SpinnerRenderer props={extendedProps} />; break;
        case 'link': Renderer = <LinkRenderer props={extendedProps} />; break;
        case 'badge': Renderer = <BadgeRenderer props={extendedProps} />; break;
        case 'shape': Renderer = <ShapeRenderer props={extendedProps} kind={String(control._ControlType ?? '')} />; break;
        case 'piechart': Renderer = <ChartRenderer props={extendedProps} kind="pie" />; break;
        case 'barchart': Renderer = <ChartRenderer props={extendedProps} kind="bar" />; break;
        case 'linechart': Renderer = <ChartRenderer props={extendedProps} kind="line" />; break;
        case 'legend': Renderer = <LegendRenderer props={extendedProps} />; break;
        case 'richtext': Renderer = <RichTextRenderer props={extendedProps} />; break;
        case 'audio': Renderer = <MediaRenderer props={extendedProps} />; break;
        case 'video': Renderer = <MediaRenderer props={extendedProps} video />; break;
        case 'nothing': return null;
        case 'datatable': {
            const columns: TableColumn[] = (control._Children ?? []).filter((c: any) => c.As === 'datatablecolumn').map((c: any) => {
                const read = (raw: any, row?: any) => (typeof raw === 'string' ? evaluate(raw, undefined, own, row, scope) : raw);
                return { name: c.ControlName, title: toDisplay(read(c.FieldDisplayName) ?? read(c.FieldName)), width: Number(read(c.Width)) || 130, order: Number(read(c.Order)) || 0, shown: c.Visible === undefined || read(c.Visible) !== false, cell: (row: any) => toDisplay(read(c.Text, row)) };
            }).filter((c: any) => c.shown).sort((a: any, b: any) => a.order - b.order);
            Renderer = <DataTableRenderer props={extendedProps} columns={columns} />;
            break;
        }
        case 'text':
            Renderer = <LabelRenderer props={extendedProps} />;
            break;
        case 'canvascomponent':
            Renderer = (
                <div style={{ width: '100%', height: '100%', backgroundColor: extendedProps.Fill || 'transparent', position: 'relative', overflow: 'hidden' }}>
                    {inside ? <ScopeContext.Provider value={inside}>{childrenNodes}</ScopeContext.Provider> : childrenNodes}
                </div>
            );
            break;
        default:
            Renderer = (
                <div style={{ border: '1px dashed #ccc', width: '100%', height: '100%', fontSize: '10px', color: '#999', overflow: 'hidden' }}>
                    {control._ControlType || type}
                    {childrenNodes}
                </div>
            );
    }

    return (
        <PositionWrapper {...positionProps} isParentAutoLayout={isParentAutoLayout}>
            {Renderer}
        </PositionWrapper>
    );
};

/** The timers in a container, not those in a gallery or component. */
function timersIn(control: any): any[] {
    if (!['groupcontainer', 'screen'].includes(String(control.As).toLowerCase())) return [];
    return (control._Children ?? []).flatMap((c: any) => (c.As === 'timer' ? [c] : timersIn(c)));
}

/** One row of a gallery: its controls are its own, and a flexible one is as high as what is in it. */
const GalleryRow: React.FC<any> = ({ control, galleryKey, scope, item, index, parentProps, flexible, style, onClick, onClickCapture, ...rest }) => {
    const { evaluate, store } = usePowerFx();
    const prefix = `${galleryKey}#${index}/`;
    const within = React.useMemo<Scope>(() => ({ prefix, gallery: galleryKey, row: item, outer: scope }), [prefix, galleryKey, item, scope]);
    markRow(item, prefix);
    // What was typed in this place belonged to the row that was here before.
    const before = React.useRef(item);
    if (before.current !== item) {
        if (JSON.stringify(before.current) !== JSON.stringify(item)) for (const k of Object.keys(store.live)) if (k.startsWith(prefix)) delete store.live[k];
        before.current = item;
    }
    const box = React.useRef<HTMLDivElement>(null);
    const [high, setHigh] = React.useState<number | null>(null);
    React.useLayoutEffect(() => {
        if (!flexible || !box.current) return;
        const bottom = Math.max(0, ...[...box.current.children].map(c => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight));
        if (bottom && bottom !== high) setHigh(bottom);
    });
    const fill = control._TemplateFill ? evaluate(control._TemplateFill, parentProps, parentProps, item, within) : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const parent = React.useMemo(() => parentProps, [JSON.stringify([parentProps.Width, parentProps.Height, parentProps.TemplateWidth, parentProps.TemplateHeight]), parentProps._Key, control, item, store, evaluate, rest.selectedControlName, parentProps.AllItems, parentProps.Items]);
    return (
        <ScopeContext.Provider value={within}>
            <div ref={box} onClickCapture={onClickCapture} onClick={onClick} style={{ ...style, ...(high ? { height: high } : {}), ...(typeof fill === 'string' ? { backgroundColor: fill } : {}) }}>
                {control._Children?.map((child: any, j: number) => (
                    <ControlMapper key={child.ControlName || j} control={child} isParentAutoLayout={false} parentProps={parent} itemContext={item} {...rest} />
                ))}
            </div>
        </ScopeContext.Provider>
    );
};

export default ControlMapper;
