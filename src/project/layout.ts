/** Puts the lists of a project on a grid so that lists that belong together are near each other. Same lists, same picture. */
export interface Spot { name: string; col: number; row: number }

export function gridOf(names: string[], pairs: [string, string][], cols: number): Spot[] {
    const n = names.length;
    if (!n) return [];
    const index = new Map(names.map((name, i) => [name, i])), edges = pairs.map(([a, b]) => [index.get(a)!, index.get(b)!]).filter(([a, b]) => a !== undefined && b !== undefined && a !== b);
    const cells = Math.ceil(n / cols) * cols;
    // The ones with the most links begin in the middle.
    const degree = names.map((_, i) => edges.filter(e => e.includes(i)).length), rows = cells / cols;
    const centre = (cell: number) => Math.hypot((cell % cols) - (cols - 1) / 2, Math.floor(cell / cols) - (rows - 1) / 2);
    const free = Array.from({ length: cells }, (_, i) => i).sort((a, b) => centre(a) - centre(b) || a - b);
    const cellOf = new Array<number>(n);
    [...names.keys()].sort((a, b) => degree[b] - degree[a] || a - b).forEach((item, i) => { cellOf[item] = free[i]; });
    const cost = () => {
        let sum = 0;
        for (const [a, b] of edges) {
            const ax = cellOf[a] % cols, ay = Math.floor(cellOf[a] / cols), bx = cellOf[b] % cols, by = Math.floor(cellOf[b] / cols), d = Math.hypot(ax - bx, ay - by);
            sum += d * d;
            // A line that runs through another box says something that is not so.
            for (let k = 0; k < n; k++) if (k !== a && k !== b) {
                const x = cellOf[k] % cols, y = Math.floor(cellOf[k] / cols), t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (d * d);
                if (t > 0 && t < 1 && Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y) < 0.3) sum += 5;
            }
        }
        return sum;
    };
    let best = cost();
    for (let round = 0; round < 12; round++) {
        let better = false;
        for (let i = 0; i < n; i++) for (let cell = 0; cell < cells; cell++) {
            const was = cellOf[i], other = cellOf.indexOf(cell);
            if (was === cell) continue;
            cellOf[i] = cell; if (other >= 0) cellOf[other] = was;
            const now = cost();
            if (now < best - 1e-9) { best = now; better = true; } else { cellOf[i] = was; if (other >= 0) cellOf[other] = cell; }
        }
        if (!better) break;
    }
    return names.map((name, i) => ({ name, col: cellOf[i] % cols, row: Math.floor(cellOf[i] / cols) }));
}
/** The beginning that all the names share, cut at a capital: "Lifecycler" of LifecyclerPages and LifecyclerStates. */
export function sharedStart(names: string[]): string {
    const count = new Map<string, number>();
    for (const n of names) { const m = /^[A-Z][a-z]{2,}(?=[A-Z])/.exec(n); if (m) count.set(m[0], (count.get(m[0]) ?? 0) + 1); }
    const [first] = [...count].sort((a, b) => b[1] - a[1]);
    return first && first[1] > names.length / 2 && first[1] > 2 ? first[0] : '';
}
