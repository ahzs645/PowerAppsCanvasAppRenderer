/**
 * A pragmatic Power Fx interpreter for the Canvas App Renderer.
 *
 * This is NOT a complete Power Fx implementation. It supports the subset of
 * the language that real exported canvas apps use heavily: tables (arrays of
 * records), the data functions (Filter / LookUp / Sort / ForAll / CountRows /
 * Collect / Patch ...), record + table literals, the `As` scope operator,
 * enums (Align.Center, Icon.ChevronRight, 'ButtonCanvas.Appearance'.Transparent),
 * string/number/boolean logic, and the behavior functions used in OnSelect /
 * OnChange / OnVisible / App.OnStart.
 *
 * Values:
 *   number | string | boolean | null (Blank) | Record (plain object) | Table (array of Records)
 */

// ----------------------------------------------------------------------------
// Tokenizer
// ----------------------------------------------------------------------------

type TokType = 'num' | 'str' | 'istr' | 'id' | 'qid' | 'op' | 'eof';
interface Tok { type: TokType; value: string; }

const OPS3 = ['<=>']; // none, placeholder
const OPS2 = ['&&', '||', '<=', '>=', '<>'];
const OPS1 = ['+', '-', '*', '/', '&', '=', '<', '>', '(', ')', '{', '}', '[', ']', ',', '.', ';', '!', '%'];

const isIdStart = (c: string) => /[A-Za-z_]/.test(c) || c.charCodeAt(0) > 127;
const isIdPart = (c: string) => /[A-Za-z0-9_]/.test(c) || c.charCodeAt(0) > 127;

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    // whitespace
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { i++; continue; }
    // comments
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const end = src.indexOf('*/', i + 2); i = end < 0 ? n : end + 2; continue; }
    // [@Name] names something outside the row scope; it is read as the plain name
    if (c === '[' && src[i + 1] === '@') {
      const end = src.indexOf(']', i);
      if (end > 0) { toks.push({ type: 'qid', value: src.slice(i + 2, end).trim().replace(/^'|'$/g, '') }); i = end + 1; continue; }
    }
    // interpolated string $"..."
    if (c === '$' && src[i + 1] === '"') {
      i += 2;
      let buf = '';
      while (i < n) {
        if (src[i] === '"') {
          if (src[i + 1] === '"') { buf += '"'; i += 2; continue; }
          i++; break;
        }
        buf += src[i++];
      }
      toks.push({ type: 'istr', value: buf });
      continue;
    }
    // string "..."
    if (c === '"') {
      i++;
      let buf = '';
      while (i < n) {
        if (src[i] === '"') {
          if (src[i + 1] === '"') { buf += '"'; i += 2; continue; }
          i++; break;
        }
        buf += src[i++];
      }
      toks.push({ type: 'str', value: buf });
      continue;
    }
    // quoted identifier '...'
    if (c === "'") {
      i++;
      let buf = '';
      while (i < n) {
        if (src[i] === "'") {
          if (src[i + 1] === "'") { buf += "'"; i += 2; continue; }
          i++; break;
        }
        buf += src[i++];
      }
      toks.push({ type: 'qid', value: buf });
      continue;
    }
    // number
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let buf = '';
      while (i < n && /[0-9.]/.test(src[i])) buf += src[i++];
      toks.push({ type: 'num', value: buf });
      continue;
    }
    // identifier
    if (isIdStart(c)) {
      let buf = '';
      while (i < n && isIdPart(src[i])) buf += src[i++];
      toks.push({ type: 'id', value: buf });
      continue;
    }
    // operators
    let matched = false;
    for (const op of OPS3) { if (src.startsWith(op, i)) { toks.push({ type: 'op', value: op }); i += op.length; matched = true; break; } }
    if (matched) continue;
    for (const op of OPS2) { if (src.startsWith(op, i)) { toks.push({ type: 'op', value: op }); i += op.length; matched = true; break; } }
    if (matched) continue;
    if (OPS1.includes(c)) { toks.push({ type: 'op', value: c }); i++; continue; }
    // unknown char, skip
    i++;
  }
  toks.push({ type: 'eof', value: '' });
  return toks;
}

// ----------------------------------------------------------------------------
// AST
// ----------------------------------------------------------------------------

type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'istr'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'id'; v: string }
  | { k: 'enumref'; path: string } // dotted enum path built lazily; not used directly
  | { k: 'member'; obj: Node; name: string }
  | { k: 'call'; name: string; args: Node[]; rawArgs: { node: Node; alias?: string }[] }
  | { k: 'mcall'; obj: Node; name: string; args: Node[]; rawArgs: { node: Node; alias?: string }[] } // connector method call: Office365Users.MyProfile(...)
  | { k: 'record'; fields: { key: string; value: Node }[] }
  | { k: 'table'; items: Node[] } // [1, 2, 3]
  | { k: 'unary'; op: string; e: Node }
  | { k: 'binary'; op: string; l: Node; r: Node }
  | { k: 'seq'; items: Node[] };

// ----------------------------------------------------------------------------
// Parser (recursive descent w/ precedence)
// ----------------------------------------------------------------------------

class Parser {
  toks: Tok[];
  p = 0;
  constructor(toks: Tok[]) { this.toks = toks; }
  peek(o = 0) { return this.toks[this.p + o]; }
  next() { return this.toks[this.p++]; }
  isOp(v: string) { const t = this.peek(); return t.type === 'op' && t.value === v; }
  eatOp(v: string) { if (this.isOp(v)) { this.p++; return true; } return false; }
  isId(v: string) { const t = this.peek(); return t.type === 'id' && t.value.toLowerCase() === v.toLowerCase(); }

  parseProgram(): Node { return this.parseSequence(); }

  // sequence of statements separated by ';'
  parseSequence(): Node {
    const items: Node[] = [this.parseExpr()];
    while (this.isOp(';')) { this.next(); if (this.peek().type === 'eof' || this.isOp(')') || this.isOp(',')) break; items.push(this.parseExpr()); }
    return items.length === 1 ? items[0] : { k: 'seq', items };
  }

  parseExpr(): Node { return this.parseOr(); }

  parseOr(): Node {
    let l = this.parseAnd();
    while (this.isOp('||') || this.isId('Or')) { this.next(); const r = this.parseAnd(); l = { k: 'binary', op: '||', l, r }; }
    return l;
  }
  parseAnd(): Node {
    let l = this.parseCompare();
    while (this.isOp('&&') || this.isId('And')) { this.next(); const r = this.parseCompare(); l = { k: 'binary', op: '&&', l, r }; }
    return l;
  }
  parseCompare(): Node {
    let l = this.parseInOp();
    while (this.isOp('=') || this.isOp('<>') || this.isOp('<') || this.isOp('>') || this.isOp('<=') || this.isOp('>=')) {
      const op = this.next().value; const r = this.parseInOp(); l = { k: 'binary', op, l, r };
    }
    return l;
  }
  parseInOp(): Node {
    let l = this.parseConcat();
    while (this.isId('in') || this.isId('exactin')) { const op = this.next().value.toLowerCase(); const r = this.parseConcat(); l = { k: 'binary', op, l, r }; }
    return l;
  }
  parseConcat(): Node {
    let l = this.parseAdd();
    while (this.isOp('&')) { this.next(); const r = this.parseAdd(); l = { k: 'binary', op: '&', l, r }; }
    return l;
  }
  parseAdd(): Node {
    let l = this.parseMul();
    while (this.isOp('+') || this.isOp('-')) { const op = this.next().value; const r = this.parseMul(); l = { k: 'binary', op, l, r }; }
    return l;
  }
  parseMul(): Node {
    let l = this.parseUnary();
    while (this.isOp('*') || this.isOp('/')) { const op = this.next().value; const r = this.parseUnary(); l = { k: 'binary', op, l, r }; }
    return l;
  }
  parseUnary(): Node {
    if (this.isOp('-')) { this.next(); return { k: 'unary', op: '-', e: this.parseUnary() }; }
    if (this.isOp('!') || this.isId('Not')) { /* Not handled as func too */ }
    if (this.isOp('!')) { this.next(); return { k: 'unary', op: '!', e: this.parseUnary() }; }
    return this.parsePostfix();
  }
  parsePostfix(): Node {
    let e = this.parsePrimary();
    for (;;) {
      if (this.isOp('.')) {
        this.next();
        const t = this.peek();
        let name: string;
        if (t.type === 'id' || t.type === 'qid') { name = t.value; this.next(); }
        else break;
        // method call form: Namespace.Operation(args)  (e.g. Office365Users.MyProfile())
        if (this.isOp('(')) {
          this.next();
          const rawArgs = this.parseArgs();
          this.eatOp(')');
          e = { k: 'mcall', obj: e, name, args: rawArgs.map(a => a.node), rawArgs };
        } else {
          e = { k: 'member', obj: e, name };
        }
      } else break;
    }
    return e;
  }
  parsePrimary(): Node {
    const t = this.peek();
    if (t.type === 'num') { this.next(); return { k: 'num', v: parseFloat(t.value) }; }
    if (t.type === 'str') { this.next(); return { k: 'str', v: t.value }; }
    if (t.type === 'istr') { this.next(); return { k: 'istr', v: t.value }; }
    if (this.isOp('(')) { this.next(); const e = this.parseSequence(); this.eatOp(')'); return e; }
    if (this.isOp('{')) { return this.parseRecord(); }
    if (this.eatOp('[')) {
      const items: Node[] = [];
      while (!this.isOp(']') && this.peek().type !== 'eof') { items.push(this.parseExpr()); if (!this.eatOp(',')) break; }
      this.eatOp(']');
      return { k: 'table', items };
    }
    if (t.type === 'qid') { this.next(); return { k: 'id', v: t.value }; }
    if (t.type === 'id') {
      // boolean / blank literals
      if (t.value.toLowerCase() === 'true') { this.next(); return { k: 'bool', v: true }; }
      if (t.value.toLowerCase() === 'false') { this.next(); return { k: 'bool', v: false }; }
      // function call?
      if (this.peek(1).type === 'op' && this.peek(1).value === '(') {
        const name = t.value; this.next(); this.next(); // id and '('
        const rawArgs = this.parseArgs();
        this.eatOp(')');
        return { k: 'call', name, args: rawArgs.map(a => a.node), rawArgs };
      }
      this.next();
      return { k: 'id', v: t.value };
    }
    // fallback
    this.next();
    return { k: 'str', v: '' };
  }
  parseArgs(): { node: Node; alias?: string }[] {
    const args: { node: Node; alias?: string }[] = [];
    if (this.isOp(')')) return args;
    for (;;) {
      const node = this.parseSequence();
      let alias: string | undefined;
      if (this.isId('As')) { this.next(); const a = this.peek(); if (a.type === 'id' || a.type === 'qid') { alias = a.value; this.next(); } }
      args.push({ node, alias });
      if (this.eatOp(',')) continue;
      break;
    }
    return args;
  }
  parseRecord(): Node {
    this.eatOp('{');
    const fields: { key: string; value: Node }[] = [];
    if (this.isOp('}')) { this.eatOp('}'); return { k: 'record', fields }; }
    for (;;) {
      const kt = this.peek();
      let key: string;
      if (kt.type === 'id' || kt.type === 'qid' || kt.type === 'str') { key = kt.value; this.next(); }
      else { key = String(kt.value); this.next(); }
      this.eatOp(':');
      const value = this.parseExpr();
      fields.push({ key, value });
      if (this.eatOp(',')) continue;
      break;
    }
    this.eatOp('}');
    return { k: 'record', fields };
  }
}

const astCache = new Map<string, Node>();
export function parseFormula(src: string): Node {
  let s = src.trim();
  if (s.startsWith('=')) s = s.slice(1);
  const cached = astCache.get(s);
  if (cached) return cached;
  const ast = new Parser(tokenize(s)).parseProgram();
  astCache.set(s, ast);
  return ast;
}

// ----------------------------------------------------------------------------
// Runtime
// ----------------------------------------------------------------------------

/**
 * A fake/local stand-in for a tabular connector data source (SharePoint list,
 * SQL table, Dataverse table, Excel table…). Behaves like an in-memory Table
 * for Filter/LookUp/Sort/Patch/Collect/Remove so apps that bind to real data
 * run locally with no backend. Mirrors the connector model mined from the
 * Power Apps portal: a data source is bound to a connector + dataset + table
 * and carries seeded rows plus a primary key for Patch/Collect identity.
 */
export interface DataSource {
  name: string;                 // the Power Fx identifier, e.g. "Tasks" or 'My List'
  rows: any[];                  // seeded records (the live, mutable table)
  primaryKey: string;           // "ID" (SharePoint/SQL) or "<entity>id" (Dataverse)
  idKind?: 'int' | 'guid';      // how to mint new keys on insert
  connector?: string;           // e.g. "shared_sharepointonline"
  datasetName?: string;         // SharePoint site URL / SQL server,db
  tableName?: string;           // list GUID / table name
  schema?: Record<string, string>; // column -> Power Fx type name (advisory)
  refuse?: WriteKind[];         // writes this source turns down, as a list without the right permission does
}

export type WriteKind = 'create' | 'update' | 'delete';

/**
 * An error value. Power Fx carries errors as values: they pass through a
 * formula until IfError / IsError / IsBlankOrError looks at them, and one that
 * nothing looked at is shown to the person as a banner.
 */
export class FxError {
  kind: string;
  message: string;
  constructor(kind: string, message: string) { this.kind = kind; this.message = message; }
}
const isError = (v: any): v is FxError => v instanceof FxError;

/** A single connector operation handler (e.g. Office365Users.MyProfile). */
export type ConnectorOp = (args: any[], ev: Evaluator) => any;

/**
 * A fake connector exposed as a Power Fx namespace object so that
 * `Office365Users.MyProfile()` / `Office365Outlook.SendEmailV2(...)` resolve
 * locally. Operations are keyed by lower-cased operationId.
 */
export interface Connector {
  name: string;                 // "shared_office365users"
  namespace: string;            // "Office365Users" (the Power Fx identifier)
  ops: Record<string, ConnectorOp>;
}

export interface Store {
  vars: Record<string, any>;       // Set variables + collections (arrays)
  controls: Record<string, any>;   // registered control evaluated props
  onSelects: Record<string, string>; // control name -> raw OnSelect formula
  dataSources: Record<string, DataSource>; // fake tabular connections, keyed by name
  connectors: Record<string, Connector>;   // fake connectors, keyed by lower-cased namespace
  outbox: any[];                   // log of side-effecting connector calls (SendEmail, Notify, …)
  live: Record<string, any>;       // what the person typed or chose: control name -> { Text } / { Selected } / …
  resets: Record<string, number>;  // how often Reset() was called on a control
  declared: Set<string>;           // names some formula of the app sets: blank until then, and never an enum
  params: Record<string, string>;  // Param(): the names and values in the app's own link
  wanted: Set<string>;             // names a formula looked for among the controls
  unhandled: FxError[];            // errors no IfError or IsError has looked at yet
  refused: { source: string; write: WriteKind; at: string }[]; // writes a data source turned down
  problems: Map<string, number>;   // what the renderer could not do for this app, and how often it came up
}

export interface Host {
  navigate?: (screen?: string) => void;
  notify?: (msg: string, type?: string, timeout?: number) => void;
  back?: () => void;
  selectControl?: (name: string) => void;
  launch?: (url: string, target?: string) => void;
  copy?: (text: string) => void;
  setFocus?: (name: string) => void;
}

export function createStore(): Store {
  return {
    vars: {}, controls: {}, onSelects: {}, dataSources: {}, connectors: {}, outbox: [],
    live: {}, resets: {}, declared: new Set(), params: {}, wanted: new Set(), unhandled: [], refused: [], problems: new Map(),
  };
}

/** Notes something the renderer could not do, for the Problems panel. */
export function noteProblem(store: Store, text: string): void {
  store.problems.set(text, (store.problems.get(text) ?? 0) + 1);
}

interface Frame { fields?: Record<string, any>; binds?: Record<string, any>; }

const isRecord = (v: any) => v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !isError(v);
const isTable = (v: any) => Array.isArray(v);

function truthy(v: any): boolean {
  if (v === true) return true;
  if (v === false || v == null || isError(v)) return false;
  if (typeof v === 'string') return v.length > 0 && v.toLowerCase() !== 'false';
  if (typeof v === 'number') return v !== 0;
  return !!v;
}

function asNum(v: any): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v == null) return 0;
  const n = parseFloat(String(v));
  return isNaN(n) ? 0 : n;
}

function rgbaString(args: any[]): string {
  const [r, g, b, a] = args;
  return `rgba(${Math.round(asNum(r))}, ${Math.round(asNum(g))}, ${Math.round(asNum(b))}, ${a == null ? 1 : asNum(a)})`;
}

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(n);
}

function pad(n: number, w = 2): string { return String(n).padStart(w, '0'); }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function textFn(value: any, format?: string): string {
  if (value == null) return '';
  if (value instanceof Date && format) {
    const f = format.toLowerCase();
    return f
      .replace(/yyyy/g, String(value.getFullYear()))
      .replace(/mmm/g, MONTHS[value.getMonth()])
      .replace(/mm/g, pad(value.getMonth() + 1))
      .replace(/dd/g, pad(value.getDate()))
      .replace(/\bd\b/g, String(value.getDate()));
  }
  if (typeof value === 'number') return fmtNum(value);
  return String(value);
}

export class Evaluator {
  store: Store;
  host: Host;
  stack: Frame[] = [];
  root: Record<string, any>;
  /**
   * Above 0 inside IfError / IsError / IsBlankOrError. Only there do Value("x"),
   * 1 / 0 and the like give an error value. Elsewhere they give 0 or blank, so a
   * screen is still drawn where Power Apps would show an error.
   */
  strict = 0;

  constructor(store: Store, host: Host, root: Record<string, any> = {}) {
    this.store = store;
    this.host = host;
    this.root = root;
  }

  resolve(name: string): any {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const f = this.stack[i];
      if (f.binds && Object.prototype.hasOwnProperty.call(f.binds, name)) return f.binds[name];
      if (f.fields && Object.prototype.hasOwnProperty.call(f.fields, name)) return f.fields[name];
    }
    if (Object.prototype.hasOwnProperty.call(this.root, name)) return this.root[name];
    if (Object.prototype.hasOwnProperty.call(this.store.vars, name)) return this.store.vars[name];
    if (Object.prototype.hasOwnProperty.call(this.store.controls, name)) {
      this.store.wanted.add(name);
      const live = this.store.live[name];
      return live ? { ...this.store.controls[name], ...live } : this.store.controls[name];
    }
    // A bound data source resolves to its (live) rows so Filter/LookUp/etc. work.
    if (Object.prototype.hasOwnProperty.call(this.store.dataSources, name)) return this.store.dataSources[name].rows;
    if (this.store.declared.has(name)) return null;
    this.store.wanted.add(name); // perhaps a control that is not drawn yet
    return UNDEFINED;
  }

  /** Runs fn where errors are values. `error` is what went wrong in it, a refused write included; those count as handled. */
  attempt(fn: () => any): { value: any; error: FxError | null } {
    const before = this.store.unhandled.length;
    let value: any;
    this.strict++;
    try { value = fn(); }
    catch (e) { value = new FxError('Internal', e instanceof Error ? e.message : String(e)); }
    finally { this.strict--; }
    const inside = this.store.unhandled.splice(before);
    const row = isTable(value) ? value.find(isError) : undefined;
    return { value, error: isError(value) ? value : row ?? inside[0] ?? null };
  }

  /** Inside attempt(): an error value. Elsewhere: what the renderer falls back to. */
  fault(kind: string, message: string, otherwise: any): any { return this.strict > 0 ? new FxError(kind, message) : otherwise; }

  /** The error a data source answers a write with, or null when it takes the write. */
  refusal(ds: DataSource | undefined, write: WriteKind): FxError | null {
    if (!ds?.refuse?.includes(write)) return null;
    const kind = { create: 'CreatePermission', update: 'EditPermission', delete: 'DeletePermission' }[write];
    const error = new FxError(kind, `${ds.name} refused to ${write} a row.`);
    this.store.unhandled.push(error);
    this.store.refused.push({ source: ds.name, write, at: new Date().toISOString() });
    return error;
  }

  /** The name of the control a formula points at: Reset(TextInput1), Select(Parent). */
  controlName(node: Node | undefined): string | null {
    if (node?.k !== 'id') return null;
    if (node.v === 'Parent' || node.v === 'Self') return this.root[node.v]?.ControlName ?? null;
    return node.v;
  }

  /**
   * Resolves a name to a table for the behavior functions (Collect/Patch/…): a
   * bound data source's rows, or an in-memory collection (created on demand).
   *
   * Values do not change in Power Fx. A record or table read before a write keeps
   * what it held, so `put` stores a new array and the rows in it are never edited.
   */
  targetTable(node: Node): { arr: any[]; ds?: DataSource; put: (rows: any[]) => void } {
    const name = node.k === 'id' ? node.v : null;
    if (name != null) {
      const ds = this.store.dataSources[name];
      if (ds) return { arr: ds.rows, ds, put: rows => { ds.rows = rows; } };
      if (!isTable(this.store.vars[name])) this.store.vars[name] = [];
      return { arr: this.store.vars[name], put: rows => { this.store.vars[name] = rows; } };
    }
    const v = this.eval(node);
    return { arr: isTable(v) ? v : [], put: () => {} };
  }

  evalSrc(src: string): any {
    try { return this.eval(parseFormula(src)); }
    catch (e) { return src; }
  }

  eval(node: Node): any {
    switch (node.k) {
      case 'num': return node.v;
      case 'str': return node.v;
      case 'bool': return node.v;
      case 'istr': return this.evalInterp(node.v);
      case 'id': {
        const v = this.resolve(node.v);
        return v === UNDEFINED ? null : v;
      }
      case 'record': {
        const o: Record<string, any> = {};
        for (const f of node.fields) o[f.key] = this.eval(f.value);
        return o;
      }
      case 'table': return node.items.map(item => { const v = this.eval(item); return isRecord(v) ? v : { Value: v }; });
      case 'unary': {
        if (node.op === '-') { const v = this.eval(node.e); return isError(v) ? v : -asNum(v); }
        if (node.op === '!') return !truthy(this.eval(node.e));
        return null;
      }
      case 'member': return this.evalMember(node);
      case 'binary': return this.evalBinary(node);
      case 'seq': { let last: any = null; for (const it of node.items) last = this.eval(it); return last; }
      case 'call': return this.evalCall(node);
      case 'mcall': return this.evalMethodCall(node);
    }
    return null;
  }

  /**
   * Evaluates a connector method call like `Office365Users.MyProfile()` or
   * `Office365Outlook.SendEmailV2({To:...})` against the fake connector registry.
   * Falls back to the dotted enum string (old behavior) when the namespace is
   * not a registered connector, so existing enum-ish references don't regress.
   */
  evalMethodCall(node: Node & { k: 'mcall' }): any {
    const nsPath = this.enumPath(node.obj); // e.g. "Office365Users"
    const conn = nsPath ? this.store.connectors[nsPath.toLowerCase()] : undefined;
    if (conn) {
      const op = conn.ops[node.name.toLowerCase()];
      const args = node.args.map(a => this.eval(a));
      if (op) { try { return op(args, this); } catch { return null; } }
      noteProblem(this.store, `${nsPath}.${node.name}() has no fake answer. Add one under connectorResponses.`);
      return null; // unknown operation on a known connector -> Blank
    }
    // Not a connector: maybe a record field that happens to be callable.
    const obj = this.evalMaybe(node.obj);
    if (isRecord(obj) && typeof obj[node.name] === 'function') {
      return (obj[node.name] as any)(...node.args.map(a => this.eval(a)));
    }
    noteProblem(this.store, `${nsPath ?? '?'}.${node.name}() is not a connector the renderer has. Add it under connectorResponses.`);
    return null;
  }

  evalInterp(raw: string): string {
    // replace {expr} holes
    let out = '';
    let i = 0;
    while (i < raw.length) {
      const c = raw[i];
      if (c === '{') {
        let depth = 1; let j = i + 1; let inner = '';
        while (j < raw.length && depth > 0) {
          if (raw[j] === '{') depth++;
          else if (raw[j] === '}') { depth--; if (depth === 0) break; }
          inner += raw[j]; j++;
        }
        try { out += String(this.eval(parseFormula(inner))); } catch { /* ignore */ }
        i = j + 1;
      } else { out += c; i++; }
    }
    return out;
  }

  enumPath(node: Node): string | null {
    if (node.k === 'id') return node.v;
    if (node.k === 'member') { const base = this.enumPath(node.obj); return base ? base + '.' + node.name : null; }
    return null;
  }

  /** True for a sort-order arg written as `Descending` or `SortOrder.Descending`. */
  isDescending(node: Node): boolean {
    const s = node.k === 'id' ? node.v : (node.k === 'member' ? (this.enumPath(node) || '') : stringify(this.eval(node)));
    return String(s).toLowerCase().includes('descending');
  }

  evalMember(node: Node & { k: 'member' }): any {
    const obj = this.evalMaybe(node.obj);
    if (isError(obj)) return obj;
    if (isRecord(obj)) {
      return Object.prototype.hasOwnProperty.call(obj, node.name) ? obj[node.name] : null;
    }
    if (obj === null && this.isVariable(node.obj)) return null; // a field of a blank record is blank
    if (obj === UNDEFINED || obj == null) {
      // enum reference like Align.Center / Icon.ChevronRight / 'ButtonCanvas.Appearance'.Transparent
      const path = this.enumPath(node);
      if (path) return path;
      return null;
    }
    return null;
  }

  /** True for a variable, or a field of one: something that can be blank and is not an enum. */
  isVariable(node: Node): boolean {
    if (node.k === 'member') return this.isVariable(node.obj);
    return node.k !== 'id' || this.store.declared.has(node.v) || Object.prototype.hasOwnProperty.call(this.store.vars, node.v);
  }

  // eval but return UNDEFINED sentinel for unresolved ids (used by member for enums)
  evalMaybe(node: Node): any {
    if (node.k === 'id') return this.resolve(node.v);
    if (node.k === 'member') {
      const obj = this.evalMaybe(node.obj);
      if (isRecord(obj)) return Object.prototype.hasOwnProperty.call(obj, node.name) ? obj[node.name] : null;
      if (obj === null && this.isVariable(node.obj)) return null;
      return UNDEFINED;
    }
    return this.eval(node);
  }

  evalBinary(node: Node & { k: 'binary' }): any {
    const op = node.op;
    if (op === '&&') return truthy(this.eval(node.l)) && truthy(this.eval(node.r));
    if (op === '||') return truthy(this.eval(node.l)) || truthy(this.eval(node.r));
    if (op === '&') { const a = this.eval(node.l), b = this.eval(node.r); return isError(a) ? a : isError(b) ? b : stringify(a) + stringify(b); }
    const l = this.eval(node.l);
    const r = this.eval(node.r);
    if (isError(l)) return l;
    if (isError(r)) return r;
    switch (op) {
      case '+': return asNum(l) + asNum(r);
      case '-': return asNum(l) - asNum(r);
      case '*': return asNum(l) * asNum(r);
      case '/': { const d = asNum(r); return d === 0 ? this.fault('Div0', 'Division by zero.', 0) : asNum(l) / d; }
      case '=': return eq(l, r);
      case '<>': return !eq(l, r);
      case '<': return asNum(l) < asNum(r);
      case '>': return asNum(l) > asNum(r);
      case '<=': return asNum(l) <= asNum(r);
      case '>=': return asNum(l) >= asNum(r);
      case 'in':
      case 'exactin': {
        if (isTable(r)) return r.some((row: any) => eq(isRecord(row) ? firstVal(row) : row, l));
        const hs = stringify(r); const needle = stringify(l);
        return op === 'in' ? hs.toLowerCase().includes(needle.toLowerCase()) : hs.includes(needle);
      }
    }
    return null;
  }

  // push a row scope and run fn
  withRow<T>(row: any, alias: string | undefined, fn: () => T): T {
    const frame: Frame = { fields: isRecord(row) ? row : { Value: row, Result: row } };
    if (alias) frame.binds = { [alias]: row };
    this.stack.push(frame);
    try { return fn(); } finally { this.stack.pop(); }
  }

  evalCall(node: Node & { k: 'call' }): any {
    const name = node.name.toLowerCase();
    const raw = node.rawArgs;

    // ---- lazy / special forms -------------------------------------------
    switch (name) {
      case 'if': {
        // If(cond, then, [cond, then,]... [else])
        const a = node.args;
        let i = 0;
        while (i + 1 < a.length) {
          if (truthy(this.eval(a[i]))) return this.eval(a[i + 1]);
          i += 2;
        }
        return i < a.length ? this.eval(a[i]) : null;
      }
      case 'switch': {
        const a = node.args;
        const subject = this.eval(a[0]);
        let i = 1;
        while (i + 1 < a.length) { if (eq(subject, this.eval(a[i]))) return this.eval(a[i + 1]); i += 2; }
        return i < a.length ? this.eval(a[i]) : null;
      }
      case 'and': return node.args.every(x => truthy(this.eval(x)));
      case 'or': return node.args.some(x => truthy(this.eval(x)));
      case 'not': return !truthy(this.eval(node.args[0]));
      case 'coalesce': { for (const x of node.args) { const v = this.eval(x); if (v != null && v !== '') return v; } return null; }
      case 'filter': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        const preds = raw.slice(1);
        return src.filter(row => this.withRow(row, alias, () => preds.every(p => truthy(this.eval(p.node)))));
      }
      case 'lookup': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        const pred = raw[1];
        const resultExpr = raw[2];
        for (const row of src) {
          const hit = this.withRow(row, alias, () => truthy(this.eval(pred.node)));
          if (hit) return resultExpr ? this.withRow(row, alias, () => this.eval(resultExpr.node)) : row;
        }
        return null;
      }
      case 'sort': {
        const src = toTable(this.eval(raw[0].node)).slice();
        const alias = raw[0].alias;
        const keyExpr = raw[1];
        const desc = raw[2] ? this.isDescending(raw[2].node) : false;
        src.sort((x, y) => {
          const kx = this.withRow(x, alias, () => this.eval(keyExpr.node));
          const ky = this.withRow(y, alias, () => this.eval(keyExpr.node));
          return inOrder(kx, ky, desc);
        });
        return src;
      }
      case 'sortbycolumns': {
        const src = toTable(this.eval(raw[0].node)).slice();
        const keys: { col: string; desc: boolean }[] = [];
        for (let k = 1; k < raw.length; k += 2) keys.push({ col: stringify(this.eval(raw[k].node)), desc: raw[k + 1] ? this.isDescending(raw[k + 1].node) : false });
        src.sort((x, y) => { for (const { col, desc } of keys) { const c = inOrder(x?.[col], y?.[col], desc); if (c) return c; } return 0; });
        return src;
      }
      case 'defaults': {
        // Defaults(DS) — a blank record for the data source (canonical with Patch insert).
        const node0 = raw[0].node;
        const ds = node0.k === 'id' ? this.store.dataSources[node0.v] : undefined;
        const rec: any = {};
        if (ds?.schema) for (const [col, ty] of Object.entries(ds.schema)) { if (col === ds.primaryKey) continue; rec[col] = defaultForType(ty); }
        return rec;
      }
      case 'forall': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        const body = raw[1];
        return src.map(row => this.withRow(row, alias, () => this.eval(body.node)));
      }
      case 'with': {
        const ctx = this.eval(raw[0].node);
        return this.withRow(isRecord(ctx) ? ctx : {}, raw[0].alias, () => this.eval(raw[1].node));
      }
      case 'countif': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        const preds = raw.slice(1);
        return src.filter(row => this.withRow(row, alias, () => preds.every(p => truthy(this.eval(p.node))))).length;
      }
      case 'max': case 'min': case 'sum': case 'average': {
        const first = this.eval(raw[0].node);
        if (isTable(first) && raw[1]) {
          const alias = raw[0].alias;
          const vals = first.map(row => asNum(this.withRow(row, alias, () => this.eval(raw[1].node))));
          return aggregate(name, vals);
        }
        const vals = node.args.map(a => asNum(this.eval(a)));
        return aggregate(name, vals);
      }
      case 'concat': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        const sep = raw[2] ? stringify(this.eval(raw[2].node)) : '';
        return src.map(row => this.withRow(row, alias, () => stringify(this.eval(raw[1].node)))).join(sep);
      }
      // ---- table-shaping (column projection over a row scope) --------------
      case 'addcolumns': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        return src.map(row => this.withRow(row, alias, () => {
          const out = { ...row };
          for (let i = 1; i + 1 < raw.length; i += 2) out[stringify(this.eval(raw[i].node))] = this.eval(raw[i + 1].node);
          return out;
        }));
      }
      case 'dropcolumns': {
        const src = toTable(this.eval(raw[0].node));
        const cols = raw.slice(1).map(a => stringify(this.eval(a.node)));
        return src.map(row => { const o = { ...row }; for (const c of cols) delete o[c]; return o; });
      }
      case 'showcolumns': {
        const src = toTable(this.eval(raw[0].node));
        const cols = raw.slice(1).map(a => stringify(this.eval(a.node)));
        return src.map(row => { const o: any = {}; for (const c of cols) o[c] = row?.[c]; return o; });
      }
      case 'renamecolumns': {
        const src = toTable(this.eval(raw[0].node));
        const pairs: [string, string][] = [];
        for (let i = 1; i + 1 < raw.length; i += 2) pairs.push([stringify(this.eval(raw[i].node)), stringify(this.eval(raw[i + 1].node))]);
        return src.map(row => { const o = { ...row }; for (const [oldN, newN] of pairs) if (oldN in o) { o[newN] = o[oldN]; delete o[oldN]; } return o; });
      }
      case 'distinct': {
        const src = toTable(this.eval(raw[0].node));
        const alias = raw[0].alias;
        const seen = new Set<string>(); const out: any[] = [];
        for (const row of src) {
          const v = this.withRow(row, alias, () => this.eval(raw[1].node));
          const key = stringify(v);
          if (!seen.has(key)) { seen.add(key); out.push({ Value: v, Result: v }); }
        }
        return out;
      }
      case 'search': {
        const src = toTable(this.eval(raw[0].node));
        const term = stringify(this.eval(raw[1].node)).toLowerCase();
        if (!term) return src;
        const cols = raw.slice(2).map(a => stringify(this.eval(a.node)));
        return src.filter(row => cols.some(c => stringify(row?.[c]).toLowerCase().includes(term)));
      }
      case 'iferror': {
        // IfError(value, replacement [, value, replacement]… [, default]). A blank value is not an error.
        const a = node.args;
        let last: any = null;
        for (let i = 0; i < a.length; i += 2) {
          if (i > 0 && i === a.length - 1) return this.eval(a[i]); // nothing went wrong: the default
          const { value, error } = this.attempt(() => this.eval(a[i]));
          if (error) {
            const first = { Kind: error.kind, Message: error.message };
            return this.withRow({ FirstError: first, AllErrors: [first] }, undefined, () => this.eval(a[i + 1]));
          }
          last = value;
        }
        return last;
      }
      case 'iserror': return this.attempt(() => this.eval(node.args[0])).error != null;
      case 'isblankorerror': { const { value, error } = this.attempt(() => this.eval(node.args[0])); return error != null || value == null || value === ''; }
      case 'concurrent': { for (const x of node.args) this.eval(x); return true; }
    }

    // ---- behavior (side-effecting) --------------------------------------
    switch (name) {
      case 'set': { const target = (raw[0].node as any).v; this.store.vars[target] = this.eval(raw[1].node); return null; }
      case 'updatecontext': { const rec = this.eval(raw[0].node); if (isRecord(rec)) Object.assign(this.store.vars, rec); return null; }
      case 'collect': case 'clearcollect': {
        const { ds, put } = this.targetTable(raw[0].node);
        const added: any[] = [];
        for (let i = 1; i < raw.length; i++) {
          const v = this.eval(raw[i].node);
          if (isTable(v)) added.push(...v.filter(r => !isError(r)));
          else if (isError(v)) return v;
          else if (v != null) added.push(isRecord(v) ? v : { Value: v });
        }
        const refused = (name === 'clearcollect' && this.refusal(ds, 'delete')) || (added.length ? this.refusal(ds, 'create') : null);
        if (refused) return refused;
        // Read the rows again: the arguments may have changed them.
        const rows = name === 'clearcollect' ? [] : this.targetTable(raw[0].node).arr.slice();
        if (ds && name === 'clearcollect') ds.rows = rows;
        for (const r of added) { const rec = ds ? mintKey(ds, { ...r }) : r; rows.push(rec); if (ds) ds.rows = rows; }
        put(rows);
        return ds ? rows[rows.length - 1] ?? rows : rows;
      }
      case 'clear': { const { ds, put } = this.targetTable(raw[0].node); const refused = this.refusal(ds, 'delete'); if (refused) return refused; put([]); return null; }
      case 'patch': {
        const base = this.eval(raw[1].node);
        const changes = raw.slice(2).map(a => this.eval(a.node));
        const failed = [base, ...changes].find(isError);
        if (failed) return failed;
        // Patch(source, records, changes) works row by row; Patch(source, records) finds each row by its key.
        if (isTable(base)) return base.map((b: any, i: number) => this.patchOne(raw[0].node, changes.length ? b : {}, changes.length ? changes.map(c => (isTable(c) ? c[i] : c)) : [b]));
        if (isRecord(base)) return this.patchOne(raw[0].node, base, changes);
        return base;
      }
      case 'updateif': case 'update': {
        const { arr, ds, put } = this.targetTable(raw[0].node);
        const one = name === 'update' ? this.eval(raw[1].node) : null;
        const rows = arr.slice();
        let changed = false;
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          for (let a = 1; a + 1 < raw.length; a += 2) {
            const match = name === 'update' ? sameRow(row, one) || recordMatch(row, one, ds?.primaryKey) : this.withRow(row, raw[0].alias, () => truthy(this.eval(raw[a].node)));
            if (!match) continue;
            const refused = this.refusal(ds, 'update');
            if (refused) return refused;
            const ch = this.withRow(row, raw[0].alias, () => this.eval(raw[a + 1].node));
            if (isRecord(ch)) { rows[i] = changedRow(rows[i], ch); changed = true; }
          }
        }
        if (changed) put(rows);
        return null;
      }
      case 'removeif': {
        const { arr, ds, put } = this.targetTable(raw[0].node);
        const kept = arr.filter(row => !this.withRow(row, raw[0].alias, () => raw.slice(1).every(p => truthy(this.eval(p.node)))));
        if (kept.length === arr.length) return null;
        const refused = this.refusal(ds, 'delete');
        if (refused) return refused;
        put(kept);
        return null;
      }
      case 'remove': {
        const gone = raw.slice(1).map(a => this.eval(a.node)).flatMap(v => (isTable(v) ? v : [v])).filter(isRecord);
        const { arr, ds, put } = this.targetTable(raw[0].node);
        const rows = arr.slice();
        for (const base of gone) {
          const same = rows.findIndex(r => sameRow(r, base));
          const idx = same >= 0 ? same : rows.findIndex(r => recordMatch(r, base, ds?.primaryKey));
          if (idx >= 0) rows.splice(idx, 1);
        }
        if (rows.length === arr.length) return null;
        const refused = this.refusal(ds, 'delete');
        if (refused) return refused;
        put(rows);
        return null;
      }
      case 'select': { const ctrl = this.controlName(raw[0]?.node); if (ctrl) this.host.selectControl?.(ctrl); return null; }
      case 'reset': { const ctrl = this.controlName(raw[0]?.node); if (ctrl) { delete this.store.live[ctrl]; this.store.resets[ctrl] = (this.store.resets[ctrl] ?? 0) + 1; } return null; }
      case 'setfocus': { const ctrl = this.controlName(raw[0]?.node); if (ctrl) this.host.setFocus?.(ctrl); return null; }
      case 'launch': {
        const args = raw.map(a => this.eval(a.node));
        const pairs: [string, any][] = [];
        if (isRecord(args[1])) pairs.push(...Object.entries(args[1]));
        else for (let i = 1; i + 1 < args.length; i += 2) pairs.push([stringify(args[i]), args[i + 1]]);
        const address = stringify(args[0]);
        const query = pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(stringify(v))}`).join('&');
        this.host.launch?.(query ? address + (address.includes('?') ? '&' : '?') + query : address, isRecord(args[1]) && raw[2] ? this.enumPath(raw[2].node) ?? undefined : undefined);
        return null;
      }
      case 'copy': { this.host.copy?.(stringify(this.eval(raw[0].node))); return null; }
      case 'navigate': { const screen = raw[0] ? this.enumPath(raw[0].node) || stringify(this.eval(raw[0].node)) : undefined; this.host.navigate?.(screen || undefined); return null; }
      case 'back': { this.host.back?.(); return null; }
      case 'notify': { this.host.notify?.(stringify(this.eval(raw[0].node)), raw[1] ? stringify(this.eval(raw[1].node)) : undefined, raw[2] ? asNum(this.eval(raw[2].node)) : undefined); return true; }
      case 'newform': case 'editform': case 'viewform': case 'submitform': case 'resetform': noteProblem(this.store, `${node.name}() does nothing here: forms are drawn but not run.`); return null;
      case 'refresh': case 'trace': case 'disabled': return null;
    }

    // ---- eager scalar functions -----------------------------------------
    const args = node.args.map(a => this.eval(a));
    switch (name) {
      case 'countrows': return isTable(args[0]) ? args[0].length : 0;
      case 'isempty': return !isTable(args[0]) || args[0].length === 0;
      case 'isblank': return args[0] == null || args[0] === '';
      case 'blank': return null;
      case 'first': return isTable(args[0]) && args[0].length ? args[0][0] : null;
      case 'last': return isTable(args[0]) && args[0].length ? args[0][args[0].length - 1] : null;
      case 'firstn': return isTable(args[0]) ? args[0].slice(0, asNum(args[1] ?? 1)) : [];
      case 'lastn': return isTable(args[0]) ? args[0].slice(-asNum(args[1] ?? 1)) : [];
      case 'index': return isTable(args[0]) ? args[0][asNum(args[1]) - 1] ?? null : null;
      case 'text': return textFn(args[0], args[1] != null ? stringify(args[1]) : undefined);
      case 'value': return isError(args[0]) || (typeof args[0] === 'string' && args[0].trim() !== '' && isNaN(Number(args[0].replace(/,/g, '')))) ? this.fault('InvalidArgument', 'The value could not be converted to a number.', asNum(args[0])) : asNum(args[0]);
      case 'len': return stringify(args[0] ?? '').length;
      case 'left': return stringify(args[0] ?? '').slice(0, asNum(args[1]));
      case 'right': { const s = stringify(args[0] ?? ''); return s.slice(s.length - asNum(args[1])); }
      case 'mid': { const s = stringify(args[0] ?? ''); const start = asNum(args[1]) - 1; const len = args[2] != null ? asNum(args[2]) : undefined; return len != null ? s.substr(start, len) : s.substr(start); }
      case 'upper': return stringify(args[0] ?? '').toUpperCase();
      case 'lower': return stringify(args[0] ?? '').toLowerCase();
      case 'trim': return stringify(args[0] ?? '').trim();
      case 'concatenate': return args.map(stringify).join('');
      case 'substitute': { const s = stringify(args[0] ?? ''); return s.split(stringify(args[1])).join(stringify(args[2])); }
      case 'startswith': return stringify(args[0] ?? '').toLowerCase().startsWith(stringify(args[1] ?? '').toLowerCase());
      case 'endswith': return stringify(args[0] ?? '').toLowerCase().endsWith(stringify(args[1] ?? '').toLowerCase());
      case 'abs': return Math.abs(asNum(args[0]));
      case 'round': { const f = Math.pow(10, asNum(args[1] ?? 0)); return Math.round(asNum(args[0]) * f) / f; }
      case 'roundup': { const f = Math.pow(10, asNum(args[1] ?? 0)); return Math.ceil(asNum(args[0]) * f) / f; }
      case 'rounddown': { const f = Math.pow(10, asNum(args[1] ?? 0)); return Math.floor(asNum(args[0]) * f) / f; }
      case 'int': return Math.floor(asNum(args[0]));
      case 'mod': return asNum(args[0]) % asNum(args[1]);
      case 'sqrt': return Math.sqrt(asNum(args[0]));
      case 'power': return Math.pow(asNum(args[0]), asNum(args[1]));
      case 'table': return args.filter(a => a != null);
      case 'rgba': return rgbaString(args);
      case 'colorvalue': return stringify(args[0]);
      case 'datevalue': { const s = stringify(args[0] ?? ''); if (!s) return null; const d = new Date(s); return isNaN(d.getTime()) ? this.fault('InvalidArgument', 'The value could not be converted to a date.', null) : d; }
      case 'datetimevalue': { const s = stringify(args[0] ?? ''); const d = new Date(s); return isNaN(d.getTime()) ? this.fault('InvalidArgument', 'The value could not be converted to a date.', null) : d; }
      case 'year': return args[0] instanceof Date ? args[0].getFullYear() : 0;
      case 'month': return args[0] instanceof Date ? args[0].getMonth() + 1 : 0;
      case 'day': return args[0] instanceof Date ? args[0].getDate() : 0;
      case 'split': { const s = stringify(args[0] ?? ''); const sep = stringify(args[1] ?? ''); return s.split(sep).map(x => ({ Result: x, Value: x })); }
      case 'param': return this.store.params[stringify(args[0])] ?? null;
      case 'language': return 'en-US';
      case 'error': return new FxError(stringify(args[0]?.Kind) || 'Custom', isRecord(args[0]) ? stringify(args[0].Message) : stringify(args[0]));
      case 'user': return this.root.User || { Email: '', FullName: '', Image: '' };
      case 'color': return args[0];
      // ---- date / time ----------------------------------------------------
      case 'now': return new Date();
      case 'today': { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
      case 'date': return new Date(asNum(args[0]), asNum(args[1]) - 1, asNum(args[2]));
      case 'time': return new Date(1970, 0, 1, asNum(args[0]), asNum(args[1]), asNum(args[2] ?? 0));
      case 'hour': return args[0] instanceof Date ? args[0].getHours() : 0;
      case 'minute': return args[0] instanceof Date ? args[0].getMinutes() : 0;
      case 'second': return args[0] instanceof Date ? args[0].getSeconds() : 0;
      case 'weekday': return args[0] instanceof Date ? args[0].getDay() + 1 : 0;
      case 'istoday': { if (!(args[0] instanceof Date)) return false; const n = new Date(); return args[0].toDateString() === n.toDateString(); }
      case 'dateadd': return dateAdd(args[0], asNum(args[1]), args[2] != null ? stringify(args[2]) : 'Days');
      case 'datediff': return dateDiff(args[0], args[1], args[2] != null ? stringify(args[2]) : 'Days');
      // ---- json / data ----------------------------------------------------
      case 'parsejson': { try { return typeof args[0] === 'string' ? JSON.parse(args[0]) : args[0]; } catch { return null; } }
      case 'json': { try { return JSON.stringify(args[0]); } catch { return ''; } }
      case 'datasourceinfo': return null;
      case 'guid': return args[0] != null && args[0] !== '' ? stringify(args[0]) : genGuid();
      // ---- string ---------------------------------------------------------
      case 'replace': { const s = stringify(args[0] ?? ''); const start = asNum(args[1]) - 1; const count = asNum(args[2]); return s.slice(0, start) + stringify(args[3] ?? '') + s.slice(start + count); }
      case 'find': { const within = stringify(args[1] ?? ''); const start = args[2] != null ? asNum(args[2]) - 1 : 0; const idx = within.indexOf(stringify(args[0] ?? ''), start); return idx < 0 ? null : idx + 1; }
      case 'proper': return stringify(args[0] ?? '').replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      case 'trimends': return stringify(args[0] ?? '').replace(/^\s+|\s+$/g, '');
      case 'char': return String.fromCharCode(asNum(args[0]));
      case 'unichar': return String.fromCodePoint(asNum(args[0]));
      case 'plaintext': return stringify(args[0] ?? '').replace(/<[^>]*>/g, '');
      case 'encodeurl': return encodeURIComponent(stringify(args[0] ?? ''));
      case 'ismatch': { try { return new RegExp(matchPattern(stringify(args[1] ?? ''))).test(stringify(args[0] ?? '')); } catch { return false; } }
      case 'isnumeric': return typeof args[0] === 'number' ? !isNaN(args[0]) : (args[0] != null && args[0] !== '' && !isNaN(Number(args[0])));
      case 'boolean': return truthy(args[0]);
      // ---- math -----------------------------------------------------------
      case 'trunc': { const f = Math.pow(10, asNum(args[1] ?? 0)); return Math.trunc(asNum(args[0]) * f) / f; }
      case 'exp': return Math.exp(asNum(args[0]));
      case 'ln': return Math.log(asNum(args[0]));
      case 'log': return args[1] != null ? Math.log(asNum(args[0])) / Math.log(asNum(args[1])) : Math.log10(asNum(args[0]));
      case 'pi': return Math.PI;
      case 'rand': return Math.random();
      case 'randbetween': { const lo = asNum(args[0]), hi = asNum(args[1]); return Math.floor(Math.random() * (hi - lo + 1)) + lo; }
      case 'sequence': { const n = asNum(args[0]); const start = args[1] != null ? asNum(args[1]) : 1; const step = args[2] != null ? asNum(args[2]) : 1; return Array.from({ length: Math.max(0, n) }, (_, i) => ({ Value: start + i * step })); }
      case 'colorfade': return args[0]; // pass-through (no real fade yet)
      default:
        noteProblem(this.store, `${node.name}() is not implemented. It gives blank.`);
        return null;
    }
  }

  /** One row of a Patch: changes the row that `base` stands for, or adds a row. */
  private patchOne(target: Node, base: any, changes: any[]): any {
    const { arr, ds, put } = this.targetTable(target);
    const change = Object.assign({}, ...changes.filter(isRecord));
    const key = isRecord(base) && Object.keys(base).length ? base : change;
    const same = arr.findIndex(r => sameRow(r, base));
    const at = same >= 0 ? same : arr.findIndex(r => recordMatch(r, key, ds?.primaryKey));
    const refused = this.refusal(ds, at >= 0 ? 'update' : 'create');
    if (refused) return refused;
    const rows = arr.slice();
    const row = at >= 0 ? changedRow(rows[at], change) : mintKey(ds, { ...(isRecord(base) ? base : {}), ...change });
    if (at >= 0) rows[at] = row; else rows.push(row);
    put(rows);
    return row;
  }
}

const UNDEFINED = Symbol('undef');

function firstVal(rec: Record<string, any>): any { const ks = Object.keys(rec); return ks.length ? rec[ks[0]] : null; }

function eq(a: any, b: any): boolean {
  if (a == null && b == null) return true;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (typeof a === 'boolean' || typeof b === 'boolean') return Boolean(a) === Boolean(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return stringify(a) === stringify(b);
}

const collator = new Intl.Collator('en', { sensitivity: 'variant' });
/** The order Sort() and SortByColumns() give two values: numbers, dates and yes/no by value, text as the language orders it. */
function cmp(a: any, b: any): number {
  if (typeof a === 'string' && typeof b === 'string') return collator.compare(a, b);
  const na = a instanceof Date ? a.getTime() : typeof a === 'boolean' ? Number(a) : a, nb = b instanceof Date ? b.getTime() : typeof b === 'boolean' ? Number(b) : b;
  if (typeof na === 'number' && typeof nb === 'number') return na - nb;
  return collator.compare(stringify(a), stringify(b));
}
/** Blanks come last whichever way the order runs. */
const inOrder = (a: any, b: any, descending: boolean): number => (a == null || b == null ? Number(a == null) - Number(b == null) : descending ? -cmp(a, b) : cmp(a, b));

function stringify(v: any): string {
  if (v == null) return '';
  if (v === true) return 'true';
  if (v === false) return 'false';
  if (typeof v === 'number') return fmtNum(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') return '';
  return String(v);
}

function toTable(v: any): any[] {
  if (Array.isArray(v)) return v;
  if (v == null) return [];
  if (isRecord(v)) return [v];
  return [];
}

function aggregate(name: string, vals: number[]): number {
  if (!vals.length) return 0;
  switch (name) {
    case 'max': return Math.max(...vals);
    case 'min': return Math.min(...vals);
    case 'sum': return vals.reduce((a, b) => a + b, 0);
    case 'average': return vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  return 0;
}

/**
 * A changed row is a new object. This remembers which row it was, so a copy
 * read before the change still finds it, in a collection without a key too.
 */
const lineage = new WeakMap<object, object>();
const origin = (row: any): any => (isRecord(row) ? lineage.get(row) ?? row : row);
const sameRow = (row: any, base: any): boolean => isRecord(row) && isRecord(base) && origin(row) === origin(base);
function changedRow(row: any, change: any): any { const next = { ...row, ...change }; lineage.set(next, origin(row)); return next; }

function recordMatch(row: any, base: any, primaryKey?: string): boolean {
  if (!isRecord(row) || !isRecord(base)) return false;
  // Prefer the data source's declared primary key when we have one.
  const keys = primaryKey ? [primaryKey, 'id', 'ID', 'oid', 'gid', 'colId'] : ['id', 'ID', 'oid', 'gid', 'colId'];
  for (const k of keys) {
    if (k in base && k in row) { if (!eq(row[k], base[k])) return false; }
  }
  // require at least identity overlap
  return keys.some(k => k in base && k in row);
}

/** Blank value for a data-source column type (used by Defaults()). */
function defaultForType(ty: string): any {
  switch (String(ty).toLowerCase()) {
    case 'text': case 'string': case 'hyperlink': case 'email': return '';
    case 'number': case 'decimal': case 'float': case 'currency': return 0;
    case 'boolean': case 'yesno': return false;
    default: return null; // DateTime, GUID, Lookup, Choice, … start Blank
  }
}

function genGuid(): string {
  // RFC4122-ish v4 (good enough for fake Dataverse keys; no crypto dependency)
  let s = '';
  for (let i = 0; i < 32; i++) {
    if (i === 8 || i === 12 || i === 16 || i === 20) s += '-';
    if (i === 12) { s += '4'; continue; }
    if (i === 16) { s += ((Math.floor(Math.random() * 4)) + 8).toString(16); continue; }
    s += Math.floor(Math.random() * 16).toString(16);
  }
  return s;
}

/** Assigns a new primary key to a freshly inserted data-source record (if it has none). */
function mintKey(ds: DataSource | undefined, rec: any): any {
  if (!ds || !isRecord(rec)) return rec;
  const pk = ds.primaryKey;
  if (rec[pk] != null && rec[pk] !== '') return rec;
  if (ds.idKind === 'guid') rec[pk] = genGuid();
  else {
    const max = ds.rows.reduce((m, r) => { const n = Number(r?.[pk]); return Number.isFinite(n) && n > m ? n : m; }, 0);
    rec[pk] = max + 1;
  }
  return rec;
}

function toDate(v: any): Date | null {
  if (v instanceof Date) return v;
  if (typeof v === 'string' || typeof v === 'number') { const d = new Date(v); return isNaN(d.getTime()) ? null : d; }
  return null;
}

const unitNorm = (u: string) => u.replace(/^TimeUnit\./i, '').toLowerCase();

function dateAdd(date: any, n: number, units: string): Date | null {
  const d = toDate(date); if (!d) return null;
  const r = new Date(d.getTime());
  switch (unitNorm(units)) {
    case 'years': r.setFullYear(r.getFullYear() + n); break;
    case 'quarters': r.setMonth(r.getMonth() + n * 3); break;
    case 'months': r.setMonth(r.getMonth() + n); break;
    case 'days': r.setDate(r.getDate() + n); break;
    case 'hours': r.setHours(r.getHours() + n); break;
    case 'minutes': r.setMinutes(r.getMinutes() + n); break;
    case 'seconds': r.setSeconds(r.getSeconds() + n); break;
    case 'milliseconds': r.setMilliseconds(r.getMilliseconds() + n); break;
    default: r.setDate(r.getDate() + n);
  }
  return r;
}

function dateDiff(a: any, b: any, units: string): number {
  const da = toDate(a), db = toDate(b); if (!da || !db) return 0;
  const ms = db.getTime() - da.getTime();
  switch (unitNorm(units)) {
    case 'years': return db.getFullYear() - da.getFullYear();
    case 'quarters': return (db.getFullYear() - da.getFullYear()) * 4 + (Math.floor(db.getMonth() / 3) - Math.floor(da.getMonth() / 3));
    case 'months': return (db.getFullYear() - da.getFullYear()) * 12 + (db.getMonth() - da.getMonth());
    case 'hours': return Math.floor(ms / 3.6e6);
    case 'minutes': return Math.floor(ms / 6e4);
    case 'seconds': return Math.floor(ms / 1e3);
    case 'milliseconds': return ms;
    default: return Math.floor(ms / 8.64e7); // days
  }
}

/** Maps Power Fx Match.* enum patterns to a JS regex source; passes through raw regex. */
function matchPattern(p: string): string {
  const map: Record<string, string> = {
    'Match.Email': "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", 'Email': "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
    'Match.Digit': "\\d", 'Match.Letter': "[A-Za-z]", 'Match.MultipleDigits': "\\d+",
    'Match.Any': '.', 'Match.Hyphen': '-', 'Match.Period': '\\.', 'Match.Comma': ',',
  };
  return map[p] ?? p;
}
