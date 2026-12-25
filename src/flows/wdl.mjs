// A small evaluator for the Power Automate / Logic Apps expression language,
// covering only what the flows in ../../flows use. It exists so the flow
// definitions can be exercised on the sample files without a tenant.
//
// It is not Microsoft's engine. Where the real behaviour of a function is in
// doubt the flows avoid depending on it (see the README), and this evaluator
// can be switched to evaluate both branches of if() to prove that.
//
// PowerAppsCanvasAppRenderer/src/flows holds an exact copy, for running a flow beside the app. check-project.mjs compares the two.

// Base64 of UTF-8 text without Node's Buffer, so the simulator also runs in a browser.
export function toBase64(text) {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export function fromBase64(value) {
  return new TextDecoder().decode(Uint8Array.from(atob(value), char => char.charCodeAt(0)));
}

const FUNCTIONS = {
  // --- text
  concat: (...parts) => parts.map(text).join(''),
  substring: (value, start, length) => {
    const s = text(value);
    if (start < 0 || start > s.length || (length !== undefined && start + length > s.length)) throw new Error(`substring(${JSON.stringify(s)}, ${start}, ${length}) is out of range`);
    return length === undefined ? s.slice(start) : s.slice(start, start + length);
  },
  replace: (value, from, to) => text(value).split(text(from)).join(text(to)),
  split: (value, separator) => { needString(value, 'split'); return value.split(separator); },
  join: (list, separator) => { needArray(list, 'join'); return list.map(text).join(separator); },
  toLower: value => { needString(value, 'toLower'); return value.toLowerCase(); },
  trim: value => { needString(value, 'trim'); return value.trim(); },
  startsWith: (value, prefix) => { needString(value, 'startsWith'); return value.toLowerCase().startsWith(String(prefix).toLowerCase()); },
  endsWith: (value, suffix) => { needString(value, 'endsWith'); return value.toLowerCase().endsWith(String(suffix).toLowerCase()); },
  length: value => { if (typeof value !== 'string' && !Array.isArray(value)) throw new Error('length() needs a string or an array'); return value.length; },
  string: value => (value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)),
  json: value => { needString(value, 'json'); return JSON.parse(value); },
  base64ToString: value => fromBase64(value),
  decodeUriComponent: value => decodeURIComponent(value),
  formatNumber: (value, format) => {
    if (typeof value !== 'number') throw new Error('formatNumber() needs a number');
    if (format !== '0') throw new Error('this evaluator only knows formatNumber(n, \'0\')');
    return String(Math.round(value));
  },
  // --- logic
  equals: (a, b) => (a == null && b == null) || a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b)),
  not: value => !truth(value),
  and: (...values) => values.every(truth),
  or: (...values) => values.some(truth),
  greater: (a, b) => a > b,
  greaterOrEquals: (a, b) => a >= b,
  less: (a, b) => a < b,
  lessOrEquals: (a, b) => a <= b,
  empty: value => value == null || value === '' || (Array.isArray(value) && value.length === 0) || (typeof value === 'object' && Object.keys(value).length === 0),
  coalesce: (...values) => values.find(value => value != null) ?? null,
  contains: (collection, value) => (Array.isArray(collection) ? collection.includes(value) : typeof collection === 'string' ? collection.includes(value) : value in collection),
  // --- numbers
  add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b,
  div: (a, b) => Math.trunc(a / b), mod: (a, b) => a % b,
  min: (...values) => Math.min(...values.flat()), max: (...values) => Math.max(...values.flat()),
  int: value => { if (!/^-?\d+$/.test(String(value))) throw new Error(`int(${JSON.stringify(value)}) is not an integer`); return parseInt(value, 10); },
  // --- collections
  first: value => (value == null || value.length === 0 ? null : value[0]),
  last: value => (value == null || value.length === 0 ? null : value[value.length - 1]),
  createArray: (...values) => values,
  setProperty: (object, name, value) => { if (!object || typeof object !== 'object') throw new Error('setProperty() needs an object'); return { ...object, [name]: value }; },
  removeProperty: (object, name) => { if (!object || typeof object !== 'object') throw new Error('removeProperty() needs an object'); const { [name]: _dropped, ...rest } = object; return rest; },
  union: (...lists) => { const seen = new Set(); const out = []; for (const list of lists) { needArray(list, 'union'); for (const entry of list) { const key = JSON.stringify(entry); if (!seen.has(key)) { seen.add(key); out.push(entry); } } } return out; },
  chunk: (list, size) => { needArray(list, 'chunk'); const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size)); return out; },
  // --- dates
  ticks: value => { const ms = Date.parse(value); if (Number.isNaN(ms)) throw new Error(`ticks(${JSON.stringify(value)}) is not a timestamp`); return ms * 10000 + 621355968000000000; },
  formatDateTime: (value, format) => formatDate(value, format),
  addDays: (value, days, format) => formatDate(new Date(Date.parse(value) + days * 86400000).toISOString(), format),
};

function text(value) { return value == null ? '' : typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value); }
function truth(value) { if (typeof value !== 'boolean') throw new Error(`expected true or false, got ${JSON.stringify(value)}`); return value; }
function needString(value, name) { if (typeof value !== 'string') throw new Error(`${name}() needs a string, got ${JSON.stringify(value)}`); }
function needArray(value, name) { if (!Array.isArray(value)) throw new Error(`${name}() needs an array, got ${JSON.stringify(value)}`); }

function formatDate(value, format) {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`"${value}" is not a timestamp`);
  const iso = new Date(ms).toISOString();
  if (format === undefined) return iso;
  if (format === 'yyyy-MM-dd') return iso.slice(0, 10);
  if (format === 'yyyy-MM-ddTHH:mm:ssZ') return iso.slice(0, 19) + 'Z';
  throw new Error(`this evaluator does not know the date format "${format}"`);
}

// ---- parser -------------------------------------------------------------------
/** The tree of an expression. A literal says where it stands (s, e), so that a name in it can be changed. */
export function parseExpression(source) {
  let i = 0;
  const skip = () => { while (source[i] === ' ' || source[i] === '\n') i++; };
  const fail = message => { throw new Error(`${message} at ${i} in ${source}`); };
  function primary() {
    skip();
    const c = source[i], s = i;
    if (c === "'") {
      let value = '';
      for (i++; ; i++) {
        if (i >= source.length) fail('unterminated string');
        if (source[i] === "'") { if (source[i + 1] === "'") { value += "'"; i++; continue; } i++; break; }
        value += source[i];
      }
      return { type: 'literal', value, s, e: i };
    }
    const number = /^-?\d+(\.\d+)?/.exec(source.slice(i));
    if (number) { i += number[0].length; return { type: 'literal', value: Number(number[0]) }; }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i));
    if (!name) fail('unexpected character');
    i += name[0].length;
    skip();
    if (source[i] !== '(') {
      if (name[0] === 'null') return { type: 'literal', value: null };
      if (name[0] === 'true') return { type: 'literal', value: true };
      if (name[0] === 'false') return { type: 'literal', value: false };
      fail(`"${name[0]}" is not followed by (`);
    }
    i++;
    const args = [];
    skip();
    if (source[i] === ')') i++;
    else for (;;) {
      args.push(expression());
      skip();
      if (source[i] === ',') { i++; continue; }
      if (source[i] === ')') { i++; break; }
      fail('expected , or )');
    }
    return { type: 'call', name: name[0], args };
  }
  function expression() {
    let node = primary();
    for (;;) {
      skip();
      const safe = source[i] === '?';
      if (source[i + (safe ? 1 : 0)] === '[') {
        i += safe ? 2 : 1;
        const key = expression();
        skip();
        if (source[i] !== ']') fail('expected ]');
        i++;
        node = { type: 'index', target: node, key, safe };
      } else if (source[i] === '.') {
        const name = /^\.([A-Za-z_][A-Za-z0-9_]*)/.exec(source.slice(i));
        if (!name) fail('expected a property name');
        i += name[0].length;
        node = { type: 'index', target: node, key: { type: 'literal', value: name[1], s: i - name[1].length, e: i }, safe: false };
      } else return node;
    }
  }
  const tree = expression();
  skip();
  if (i < source.length) fail('unexpected text');
  return tree;
}

const cache = new Map();

/**
 * @param context  functions that read run state: triggerOutputs, triggerBody, body, outputs, items, item, variables, parameters, utcNow.
 * @param options  { eagerIf: true } evaluates both branches of if(), which is the pessimistic reading of the real engine.
 */
export function evaluateExpression(source, context, options = {}) {
  let tree = cache.get(source);
  if (!tree) cache.set(source, tree = parseExpression(source));
  const run = node => {
    if (node.type === 'literal') return node.value;
    if (node.type === 'index') {
      const target = run(node.target);
      const key = run(node.key);
      if (target == null) { if (node.safe) return null; throw new Error(`cannot read [${JSON.stringify(key)}] of null in ${source}`); }
      if (typeof key === 'string' && key.includes('/') && !(key in target)) return key.split('/').reduce((value, part) => (value == null ? null : value[part] ?? null), target);
      return target[key] ?? null;
    }
    if (node.name === 'if') {
      if (options.eagerIf) { const [condition, yes, no] = node.args.map(run); return truth(condition) ? yes : no; }
      return truth(run(node.args[0])) ? run(node.args[1]) : run(node.args[2]);
    }
    if (node.name in context) return context[node.name](...node.args.map(run));
    const fn = FUNCTIONS[node.name];
    if (!fn) throw new Error(`this evaluator does not know ${node.name}()`);
    return fn(...node.args.map(run));
  };
  return run(tree);
}

/**
 * The pieces of a text in a flow definition: { text } as it stands, or { expression, at } with where the expression begins.
 * `whole` marks "@expression", whose value keeps its type.
 */
export function textParts(value) {
  if (value.startsWith('@@')) return [{ text: value.slice(1) }];
  if (value.startsWith('@') && !value.startsWith('@{')) return [{ expression: value.slice(1), at: 1, whole: true }];
  const parts = [];
  let plain = '';
  for (let i = 0; i < value.length; i++) {
    if (value[i] !== '@' || value[i + 1] !== '{') { plain += value[i]; continue; }
    let depth = 0, j = i + 1, inString = false;
    for (; j < value.length; j++) {
      const c = value[j];
      if (c === "'") { if (inString && value[j + 1] === "'") { j++; continue; } inString = !inString; continue; }
      if (inString) continue;
      if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    if (plain) parts.push({ text: plain });
    plain = '';
    parts.push({ expression: value.slice(i + 2, j), at: i + 2 });
    i = j;
  }
  if (plain || !parts.length) parts.push({ text: plain });
  return parts;
}

/** Resolves a value from a flow definition: "@expr" gives the expression's value, "text @{expr}" gives text, objects and arrays are walked. */
export function resolveValue(value, context, options) {
  if (typeof value === 'string') {
    const parts = textParts(value);
    if (parts.length === 1 && parts[0].whole) return evaluateExpression(parts[0].expression, context, options);
    return parts.map(part => ('text' in part ? part.text : text(evaluateExpression(part.expression, context, options)))).join('');
  }
  if (Array.isArray(value)) return value.map(entry => resolveValue(entry, context, options));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, resolveValue(entry, context, options)]));
  return value;
}

export const knownFunctions = new Set([...Object.keys(FUNCTIONS), 'if', 'triggerOutputs', 'triggerBody', 'body', 'outputs', 'items', 'item', 'variables', 'parameters', 'utcNow', 'guid']);
