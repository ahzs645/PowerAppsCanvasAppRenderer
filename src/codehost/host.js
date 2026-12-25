/*
 * Runs one code component. This file is not part of the player's own code: it is put in a sealed
 * frame together with the component's code, and gives that code what Power Apps would give it.
 *
 * The frame has no address of its own, no network, no storage and no way to the page around it.
 * The two sides only send each other plain values:
 *   in   start { name, virtual, scripts, css, strings }, view { values, sets, size, place, off, theme }
 *   out  ready, out { values }, pick { set, ids }, open { set, id }, event { name }, layer { on }, launch { url }, failed { why }
 */
(function () {
    'use strict';
    var up = window.parent.parent;
    var send = function (t, more) { up.postMessage(Object.assign({ player: 'code', t: t }, more), '*'); };
    var failed = function (e) { send('failed', { why: String((e && e.message) || e).slice(0, 300) }); };
    window.addEventListener('error', function (e) { if (!/ResizeObserver/.test(String(e.message))) failed(e.error || e.message); });
    window.addEventListener('unhandledrejection', function (e) { failed(e.reason); });

    // Storage throws in a sealed frame. Code that only wants to remember something gets a note that lasts as long as the frame.
    ['localStorage', 'sessionStorage'].forEach(function (which) {
        var kept = {};
        var box = {
            getItem: function (k) { return k in kept ? kept[k] : null; }, setItem: function (k, v) { kept[k] = String(v); },
            removeItem: function (k) { delete kept[k]; }, clear: function () { kept = {}; }, key: function (i) { return Object.keys(kept)[i] || null; },
        };
        Object.defineProperty(box, 'length', { get: function () { return Object.keys(kept).length; } });
        try { Object.defineProperty(window, which, { value: box }); } catch (e) { /* the browser's own stays */ }
    });

    var Made = null, made = null, about = null, last = null, box = null, chosen = {}, sorting = {}, before = null, busy = false;
    window.ComponentFramework = { registerControl: function (name, control) { if (!Made || !about || name === about.name) Made = control; } };

    var no = function (what) { return function () { return Promise.reject(new Error(what + ' does not work here: code components run without a connection.')); }; };
    var date = function (v) { return v instanceof Date ? v : typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v) : null; };
    var shown = function (v) { var d = date(v); return v == null ? '' : d ? d.toLocaleString() : typeof v === 'object' ? JSON.stringify(v) : String(v); };
    var kind = function (v) { return typeof v === 'number' ? 'Decimal' : typeof v === 'boolean' ? 'TwoOptions' : date(v) ? 'DateAndTime.DateAndTime' : v && typeof v === 'object' ? 'Object' : 'SingleLine.Text'; };

    function dataSet(set) {
        var names = [];
        set.rows.forEach(function (row) { Object.keys(row || {}).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); }); });
        var where = function (key) { return set.aliases[key] || key; };
        var records = {}, ids = set.rows.map(function (row, i) {
            var id = String(i);
            records[id] = {
                getRecordId: function () { return id; },
                getValue: function (k) { var v = (row || {})[where(k)]; return v === undefined ? null : v; },
                getFormattedValue: function (k) { return shown((row || {})[where(k)]); },
                getNamedReference: function () { return { id: { guid: id }, etn: set.name, name: shown((row || {})[names[0]]) }; },
                setValue: function (k, v) { row[where(k)] = v; return Promise.resolve(); }, save: function () { return Promise.resolve(); },
            };
            return id;
        });
        var column = function (name, alias, i) { var some = set.rows.find(function (r) { return r && r[name] != null; }); return { name: name, alias: alias, displayName: name, dataType: kind(some && some[name]), order: i, visualSizeFactor: 1, isHidden: false, isPrimary: i === 0, disableSorting: false }; };
        var columns = names.map(function (n, i) { return column(n, n, i); });
        Object.keys(set.aliases).forEach(function (a) { if (set.aliases[a]) columns.push(column(set.aliases[a], a, columns.length)); });
        return {
            loading: false, error: false, errorMessage: null, records: records, sortedRecordIds: ids, columns: columns, addColumn: function () {},
            paging: { totalResultCount: ids.length, pageSize: ids.length || 25, hasNextPage: false, hasPreviousPage: false, firstPageNumber: 1, lastPageNumber: 1, loadNextPage: again, loadPreviousPage: again, loadExactPage: again, reset: again, setPageSize: function () {} },
            sorting: sorting[set.name] = sorting[set.name] || [], filtering: { getFilter: function () { return null; }, setFilter: function () {}, clearFilter: function () {} }, linking: { getLinkedEntities: function () { return []; }, addLinkedEntity: function () {} },
            getSelectedRecordIds: function () { return (chosen[set.name] || []).filter(function (id) { return records[id]; }); },
            setSelectedRecordIds: function (ids) { chosen[set.name] = ids.map(String); send('pick', { set: set.name, ids: chosen[set.name] }); },
            clearSelectedRecordIds: function () { chosen[set.name] = []; send('pick', { set: set.name, ids: [] }); },
            openDatasetItem: function (ref) { send('open', { set: set.name, id: ref && ref.id ? String(ref.id.guid || ref.id) : null }); },
            getTargetEntityType: function () { return set.name; }, getTitle: function () { return set.name; }, getViewId: function () { return ''; }, refresh: again,
            newRecord: no('Adding a row'), delete: no('Deleting a row'),
        };
    }

    function context(now) {
        var parameters = {}, changed = [];
        about.properties.forEach(function (p) {
            var raw = p.name in now.values ? now.values[p.name] : null;
            parameters[p.name] = { raw: raw, formatted: shown(raw), type: p.kind, error: false, errorMessage: '', security: { readable: true, editable: true, secured: false }, attributes: { DisplayName: p.name, LogicalName: p.name.toLowerCase(), RequiredLevel: 0, Options: p.options.map(function (o, i) { return { Label: o.name, Value: i, Color: '' }; }) } };
            if (!before || before[p.name] !== JSON.stringify(raw)) changed.push(p.name);
        });
        now.sets.forEach(function (s) { parameters[s.name] = dataSet(s); if (!before || before[s.name] !== JSON.stringify(s.rows)) changed.push('dataset', s.name); });
        before = before && before._size === now.size.w + 'x' + now.size.h ? before : (changed.push('layout'), {});
        about.properties.forEach(function (p) { before[p.name] = JSON.stringify(p.name in now.values ? now.values[p.name] : null); });
        now.sets.forEach(function (s) { before[s.name] = JSON.stringify(s.rows); });
        before._size = now.size.w + 'x' + now.size.h;
        var events = {};
        about.events.forEach(function (n) { events[n] = function () { flush(); send('event', { name: n }); }; });
        var format = {}; ['formatCurrency', 'formatDecimal', 'formatInteger', 'formatDateLong', 'formatDateShort', 'formatDateLongAbbreviated', 'formatDateYearMonth', 'formatTime', 'formatLanguage'].forEach(function (n) { format[n] = function (v) { return /Date/.test(n) ? date(v) ? date(v).toLocaleDateString() : '' : shown(v); }; });
        format.getWeekOfYear = function () { return 1; };
        return {
            parameters: parameters, updatedProperties: changed, events: events, formatting: format,
            mode: { allocatedWidth: now.size.w, allocatedHeight: now.size.h, isControlDisabled: now.off, isVisible: true, isAuthoringMode: false, isRead: now.off, isOffline: false, label: about.name, trackContainerResize: function () {}, setControlState: function () { return true; }, setFullScreen: function () {} },
            resources: { getString: function (id) { return about.strings[id] != null ? about.strings[id] : id; }, getResource: function (id, ok, bad) { if (bad) bad(); } },
            client: { getClient: function () { return 'Web'; }, getFormFactor: function () { return 1; }, isOffline: function () { return false; }, isNetworkAvailable: function () { return false; }, disableScroll: false, userAgent: { isBrowserChrome: true } },
            userSettings: { userId: '{00000000-0000-0000-0000-000000000000}', userName: 'Mock User', languageId: 1033, isRTL: false, isHighContrastEnabled: false, securityRoles: [], numberFormattingInfo: { currencySymbol: '$', numberDecimalSeparator: '.', numberGroupSeparator: ',' }, dateFormattingInfo: { shortDatePattern: 'M/d/yyyy', firstDayOfWeek: 0 }, getTimeZoneOffsetMinutes: function () { return -new Date().getTimezoneOffset(); } },
            fluentDesignLanguage: { name: 'fluent2', version: '9', isDarkTheme: false, brand: {}, tokenTheme: {}, theme: undefined },
            navigation: { openUrl: function (url) { send('launch', { url: String(url) }); }, openAlertDialog: function (s) { window.setTimeout(function () { failed(s && s.text); }); return Promise.resolve(); }, openConfirmDialog: function () { return Promise.resolve({ confirmed: false }); }, openErrorDialog: function (o) { failed(o && o.message); return Promise.resolve(); }, openForm: no('Opening a form'), openFile: no('Opening a file'), openWebResource: function () {} },
            device: { captureAudio: no('The microphone'), captureImage: no('The camera'), captureVideo: no('The camera'), getBarcodeValue: no('The scanner'), getCurrentPosition: no('The location'), pickFile: no('Picking a file') },
            webAPI: { createRecord: no('Dataverse'), deleteRecord: no('Dataverse'), updateRecord: no('Dataverse'), retrieveRecord: no('Dataverse'), retrieveMultipleRecords: no('Dataverse') },
            utils: { getEntityMetadata: no('Dataverse'), hasEntityPrivilege: function () { return true; }, lookupObjects: no('Looking up rows') },
            factory: { getPopupService: function () { return { createPopup: function () {}, openPopup: function () {}, closePopup: function () {} }; }, requestRender: again },
            page: {}, accessibility: { assignedTabIndex: now.values.TabIndex || 0, assignedTooltip: now.values.Tooltip || '', focus: function () {} },
        };
    }

    function again() { if (last) window.setTimeout(function () { view(last); }, 0); }
    /** Sends what the component holds now, before an event that reads it. */
    function flush() {
        if (!made || !made.getOutputs) return;
        try { send('out', { values: JSON.parse(JSON.stringify(made.getOutputs() || {}, function (k, v) { return v === undefined ? null : v; })) }); } catch (e) { failed(e); }
    }
    function view(now) {
        last = now;
        if (!Made || busy) return;
        busy = true;
        try {
            box.style.left = now.place.x + 'px'; box.style.top = now.place.y + 'px';
            box.style.width = now.size.w + 'px'; box.style.height = now.size.h + 'px';
            var c = context(now);
            if (!made) { made = new Made(); made.init(c, function () { window.setTimeout(flush, 0); }, null, about.virtual ? undefined : box); }
            var out = made.updateView(c);
            if (out && about.virtual) window.ReactDOM.render(out, box);
        } catch (e) { failed(e); }
        busy = false;
    }

    // A menu or panel opens outside the component's own box: then the player makes room for it over the app.
    var over = false;
    function layers() {
        var found = [].slice.call(document.body.children).some(function (el) {
            if (el === box || /^(SCRIPT|STYLE)$/.test(el.tagName)) return false;
            return [el].concat([].slice.call(el.querySelectorAll('*'))).some(function (n) { var r = n.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(n).visibility !== 'hidden' && !/^fluent-default-layer-host$/.test(n.id); });
        });
        if (found !== over) { over = found; send('layer', { on: found }); }
    }

    /** Fluent UI fetches its icon font from the web. The common ones are drawn here, as letters and lines. */
    function icons(fluent) {
        var h = window.React.createElement, line = function (d) { return h('svg', { viewBox: '0 0 16 16', width: '1em', height: '1em', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, 'aria-hidden': true }, h('path', { d: d })); };
        var down = 'M3 6l5 5 5-5', all = {
            Cancel: 'M3 3l10 10M13 3L3 13', Clear: 'M3 3l10 10M13 3L3 13', ChromeClose: 'M3 3l10 10M13 3L3 13', ChevronDown: down, ChevronDownMed: down, CaretSolidDown: down, ChevronUp: 'M3 10l5-5 5 5', ChevronRight: 'M6 3l5 5-5 5', ChevronRightMed: 'M6 3l5 5-5 5', ChevronLeft: 'M10 3L5 8l5 5', ChevronLeftMed: 'M10 3L5 8l5 5',
            CheckMark: 'M2 8l4 4 8-8', StatusCircleCheckmark: 'M4 8l3 3 5-6', Add: 'M8 2v12M2 8h12', Remove: 'M2 8h12', More: 'M3 8h.1M8 8h.1M13 8h.1', Search: 'M7 2a5 5 0 100 10A5 5 0 007 2zM11 11l4 4', Info: 'M8 1a7 7 0 100 14A7 7 0 008 1zM8 7v5M8 4v1', Edit: 'M2 14l1-4 8-8 3 3-8 8z', Delete: 'M3 4h10M6 4V2h4v2M4 4l1 10h6l1-10', Copy: 'M5 5h9v9H5zM2 11V2h9', Save: 'M2 2h10l2 2v10H2zM5 2v4h5V2M5 14V9h6v5',
            SortUp: 'M8 14V3M4 7l4-4 4 4', SortDown: 'M8 2v11M4 9l4 4 4-4', Up: 'M8 14V3M4 7l4-4 4 4', Down: 'M8 2v11M4 9l4 4 4-4', Settings: 'M8 5a3 3 0 100 6 3 3 0 000-6zM8 1v2M8 13v2M1 8h2M13 8h2', Calendar: 'M2 3h12v11H2zM2 6h12M5 1v3M11 1v3',
        };
        var given = {}; Object.keys(all).forEach(function (n) { given[n] = line(all[n]); });
        try { fluent.setIconOptions({ disableWarnings: true }); fluent.registerIcons({ fontFace: { fontFamily: 'inherit' }, style: { display: 'inline-block' }, icons: given }); } catch (e) { /* drawn without */ }
    }

    window.addEventListener('message', function (e) {
        if (e.source !== up) return;
        var m = e.data || {};
        if (m.t === 'start') {
            about = m; about.properties = m.properties;
            var style = document.createElement('style'); style.textContent = m.css; document.head.appendChild(style);
            box = document.createElement('div'); box.className = m.name.replace('.', '-') + ' customControl'; box.style.cssText = 'position:absolute;box-sizing:border-box;'; document.body.appendChild(box);
            var run = function (code) { var s = document.createElement('script'); s.textContent = code; document.head.appendChild(s); };
            m.scripts.forEach(run);
            // The names under which Power Apps offers the libraries: Reactv16, FluentUIReactv8290.
            (m.names || []).forEach(function (n) { window[n] = /^ReactDOM/.test(n) ? window.ReactDOM : /^React/.test(n) ? window.React : window.FluentUIReact; });
            if (window.FluentUIReact) icons(window.FluentUIReact);
            run(m.code);
            if (!Made) { failed('The code did not register a control named ' + m.name + '.'); return; }
            new MutationObserver(function () { window.requestAnimationFrame(layers); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
            if (last) view(last);
        } else if (m.t === 'view') { if (box) view(m); else last = m; }
    });
    send('ready');
})();
