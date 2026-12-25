import { codeStart } from './codeComponents';
import { choiceText, defaultChoice, defaultChoices } from './choices';

/** What a control holds before anyone touches it, under the names formulas read. */
export const startingValues = (type: string, props: any): Record<string, any> => {
    switch (type) {
        case 'textinput': return { Text: String(props.Value ?? props.Default ?? '') };
        case 'toggle': case 'checkbox': return { Value: Boolean(props.Checked ?? props.Default) };
        case 'slider': return { Value: Number(props.Default ?? props.Min) || 0 };
        case 'rating': return { Value: Number(props.Default) || 0 };
        case 'timer': return { Value: 0 };
        case 'richtext': return { HtmlText: props.Default ?? '' };
        case 'radio': case 'tablist': case 'listbox': { const row = props.Default == null && type !== 'tablist' ? null : defaultChoice(props); return { Selected: row, SelectedItems: row ? [row] : [], SelectedText: { Value: choiceText(row, props) } }; }
        case 'datatable': return { Selected: props.Items?.[0] ?? null };
        case 'form': { const mode = props.DefaultMode ?? 'FormMode.Edit'; return { Mode: mode, Valid: true, Unsaved: false, Error: '', ErrorKind: 'ErrorKind.None', LastSubmit: null }; }
        case 'typeddatacard': return { Error: '', Valid: true };
        case 'pivot': case 'nav': { const key = props.SelectedKey ?? null, rows = Array.isArray(props.Items) ? props.Items : []; return { Selected: rows.find((r: any) => r?.ItemKey === key) ?? rows[0] ?? null }; }
        case 'commandbar': case 'contextmenu': case 'subwaynav': case 'breadcrumb': case 'taglist': case 'card': case 'facepile': return { Selected: null };
        case 'detailslist': return { Selected: null, SelectedItems: [], EventName: '' };
        case 'searchbox': return { SearchText: String(props.SearchText ?? '') };
        case 'attachments': return { Attachments: Array.isArray(props.Items) ? props.Items : [] };
        case 'microphone': return { Audio: null };
        case 'peoplepicker': return { SelectedPeople: Array.isArray(props.Items) ? props.Items : [], SearchText: '', AutoHeight: Number(props.Height) || 32 };
        case 'tagpicker': return { TagEvent: '', TagKey: '', TagDisplayName: '', SearchTerm: '', AutoHeight: Number(props.Height) || 32 };
        case 'peninput': return { Image: null };
        case 'addmedia': return { Media: null, FileName: '' };
        case 'datepicker': return { SelectedDate: props.SelectedDate ?? props.DefaultDate ?? null };
        case 'dropdown': { const row = defaultChoice(props); return { Selected: row, SelectedText: { Value: choiceText(row, props) } }; }
        case 'combobox': { const rows = defaultChoices(props); return { Selected: rows[rows.length - 1] ?? null, SelectedItems: rows }; }
        case 'gallery': return { [props.Variant === 'Horizontal' || /horizontal/i.test(String(props.Layout ?? '')) ? 'TemplateWidth' : 'TemplateHeight']: Number(props.TemplateSize) || 0, AllItemsCount: Array.isArray(props.Items) ? props.Items.length : 0, AllItems: props.Items, Selected: props.Default ?? props.Items?.[0] ?? null };
        case 'grid': return { Selected: null, SelectedItems: [] };
        case 'objectdetector': return { Results: [], GroupedResults: [], OriginalImage: null };
        case 'modelmr': return { Photos: [] };
        case 'codecomponent': return codeStart(props);
        default: return {};
    }
};
