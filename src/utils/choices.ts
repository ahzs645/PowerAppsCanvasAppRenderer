/** The rows a drop down or combo box offers, and what each one is called. */

const isRecord = (v: any) => v != null && typeof v === 'object' && !(v instanceof Date);

export function choicesOf(props: any): any[] {
    return Array.isArray(props.Items) ? props.Items : [];
}

/** The text of a row: the column the control names, else Value, else the first text in the row. */
export function choiceText(row: any, props: any): string {
    if (row == null) return '';
    if (!isRecord(row)) return String(row);
    const named = [props.ItemDisplayText, props.ItemsValue, props.DisplayFields?.[0]?.Value ?? props.DisplayFields?.[0], 'Value', 'Title', 'DisplayName'].find(k => typeof k === 'string' && k in row);
    const value = named ? row[named] : Object.values(row).find(v => typeof v === 'string');
    return value == null ? '' : String(value);
}

/** What a drop down shows before anyone chooses: its Default, else its first row, unless it may be empty. */
export function defaultChoice(props: any): any {
    const rows = choicesOf(props);
    const wanted = isRecord(props.Default) ? choiceText(props.Default, props) : props.Default;
    if (wanted != null && wanted !== '') return rows.find(row => choiceText(row, props) === String(wanted)) ?? null;
    return props.AllowEmptySelection === true ? null : rows[0] ?? null;
}

export function defaultChoices(props: any): any[] {
    const wanted = props.DefaultSelectedItems;
    const list = Array.isArray(wanted) ? wanted : wanted == null || wanted === '' ? [] : [wanted];
    const texts = list.map(row => choiceText(row, props));
    return choicesOf(props).filter(row => texts.includes(choiceText(row, props)));
}
