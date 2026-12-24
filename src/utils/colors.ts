/** Colours as Power Fx names them, and ColorFade(). */

const NAMES = 'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato transparent turquoise violet wheat white whitesmoke yellow yellowgreen';
const COLOR_NAMES = new Set(NAMES.split(' '));

/** The CSS colour for a name such as White or LightGray, or null. */
export const namedColor = (name: string): string | null => (COLOR_NAMES.has(name.toLowerCase()) ? name.toLowerCase() : null);

let pen: CanvasRenderingContext2D | null | undefined;
function channels(color: string): number[] | null {
    if (pen === undefined) pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    if (!pen) return null;
    pen.fillStyle = '#010203';
    pen.fillStyle = color;
    const read = String(pen.fillStyle);
    if (read.startsWith('#')) return [1, 3, 5].map(i => parseInt(read.slice(i, i + 2), 16)).concat(1);
    const parts = /\(([^)]+)\)/.exec(read)?.[1].split(',').map(Number);
    return parts && parts.length >= 3 ? [parts[0], parts[1], parts[2], parts[3] ?? 1] : null;
}

/** ColorFade: -1 is black, 0 the colour itself, 1 white. */
export function fade(color: unknown, amount: number): unknown {
    if (typeof color !== 'string' || !amount) return color;
    const c = channels(color);
    if (!c) return color;
    const to = amount < 0 ? 0 : 255, part = Math.min(1, Math.abs(amount));
    const [r, g, b] = c.slice(0, 3).map(v => Math.round(v + (to - v) * part));
    return `rgba(${r}, ${g}, ${b}, ${c[3]})`;
}
