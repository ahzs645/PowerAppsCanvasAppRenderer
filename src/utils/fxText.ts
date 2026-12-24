/** Text(): dates and numbers in the formats Power Fx takes. */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const two = (n: number) => String(n).padStart(2, '0');

const NAMED: Record<string, string> = {
    longdate: 'dddd, mmmm d, yyyy', shortdate: 'm/d/yyyy', longtime: 'h:mm:ss am/pm', shorttime: 'h:mm am/pm', longtime24: 'hh:mm:ss', shorttime24: 'hh:mm',
    longdatetime: 'dddd, mmmm d, yyyy h:mm:ss am/pm', shortdatetime: 'm/d/yyyy h:mm am/pm', longdatetime24: 'dddd, mmmm d, yyyy hh:mm:ss', shortdatetime24: 'm/d/yyyy hh:mm',
};

const TOKEN = /"[^"]*"|\\.|am\/pm|a\/p|y+|m+|d+|h+|s+|f+|./gi;

export function dateText(value: Date, format: string): string {
    const name = format.replace(/^DateTimeFormat\./i, '').toLowerCase();
    if (name === 'utc') return value.toISOString();
    const f = NAMED[name] ?? format.replace(/\[\$-[^\]]*\]/g, '');
    const parts = f.match(TOKEN) ?? [];
    const half = parts.some(p => /^(am\/pm|a\/p)$/i.test(p));
    const near = (i: number, step: number, wanted: RegExp) => { for (let j = i + step; j >= 0 && j < parts.length; j += step) if (/^([ymdhsf]+|am\/pm|a\/p)$/i.test(parts[j])) return wanted.test(parts[j]); return false; };
    return parts.map((p, i) => {
        const l = p.toLowerCase(), n = p.length;
        if (p[0] === '"' && n > 1) return p.slice(1, -1);
        if (p[0] === '\\') return p.slice(1);
        if (/^y+$/.test(l)) return n <= 2 ? two(value.getFullYear() % 100) : String(value.getFullYear());
        if (/^m+$/.test(l)) {
            if (n <= 2 && (near(i, -1, /^h/i) || near(i, 1, /^s/i))) return n === 1 ? String(value.getMinutes()) : two(value.getMinutes());
            return n === 1 ? String(value.getMonth() + 1) : n === 2 ? two(value.getMonth() + 1) : n === 3 ? MONTHS[value.getMonth()].slice(0, 3) : MONTHS[value.getMonth()];
        }
        if (/^d+$/.test(l)) return n === 1 ? String(value.getDate()) : n === 2 ? two(value.getDate()) : n === 3 ? WEEKDAYS[value.getDay()].slice(0, 3) : WEEKDAYS[value.getDay()];
        if (/^h+$/.test(l)) { const h = half ? value.getHours() % 12 || 12 : value.getHours(); return n === 1 ? String(h) : two(h); }
        if (/^s+$/.test(l)) return n === 1 ? String(value.getSeconds()) : two(value.getSeconds());
        if (/^f+$/.test(l)) return String(value.getMilliseconds()).padStart(3, '0').slice(0, n);
        if (l === 'am/pm') return value.getHours() < 12 ? 'AM' : 'PM';
        if (l === 'a/p') return value.getHours() < 12 ? 'A' : 'P';
        return p;
    }).join('');
}

export function numberText(value: number, format: string): string {
    const sections = format.replace(/\[\$-[^\]]*\]/g, '').split(';');
    const f = value === 0 && sections[2] ? sections[2] : value < 0 && sections[1] ? sections[1] : sections[0];
    const digits = /[#0][#0,]*(\.[#0]+)?|\.[#0]+/.exec(f);
    const plain = (s: string) => s.replace(/"([^"]*)"|\\(.)/g, (_m, a, b) => a ?? b);
    if (!digits) return plain(f);
    let n = Math.abs(value);
    if (f.includes('%')) n *= 100;
    const [whole, part = ''] = digits[0].split('.');
    const least = (part.match(/0/g) ?? []).length;
    let [a, b = ''] = n.toFixed(Math.min(20, part.length)).split('.');
    while (b.length > least && b.endsWith('0')) b = b.slice(0, -1);
    a = a.padStart((whole.match(/0/g) ?? []).length, '0');
    if (a === '0' && !whole.includes('0')) a = '';
    if (whole.includes(',')) a = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const sign = value < 0 && !sections[1] ? '-' : '';
    return sign + plain(f.slice(0, digits.index)) + a + (b ? `.${b}` : '') + plain(f.slice(digits.index + digits[0].length));
}

export const isoWeek = (d: Date): number => {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
};

export const MONTH_NAMES = MONTHS, WEEKDAY_NAMES = WEEKDAYS;
