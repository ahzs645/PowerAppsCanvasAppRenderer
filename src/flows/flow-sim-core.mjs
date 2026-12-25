// The flow simulator itself, with nothing that needs Node: it runs in a browser as well.
// flow-sim.mjs wraps it with loaders that read the flows and list definitions from disk.
//
// Runs a flow definition against in-memory stand-ins for SharePoint lists and a
// document library. It follows runAfter, conditions, loops, Select, Filter array
// and Compose, and evaluates every expression with ./wdl.mjs.
//
// What it cannot show: how the real connectors shape their responses, paging,
// throttling, or permissions. Those need a tenant.
//
// PowerAppsCanvasAppRenderer/src/flows holds an exact copy, for running a flow beside the app. check-project.mjs compares the two.

import { evaluateExpression, resolveValue, toBase64 } from './wdl.mjs';

/** Builds the list definitions from parsed sharepoint/*.columns.json documents: [{ file, definition }]. */
export function listDefinitions(documents) {
  const lists = new Map();
  for (const { file, definition } of [...documents].sort((a, b) => a.file.localeCompare(b.file))) {
    lists.set(definition.list.title, { file, ...definition, byName: new Map(definition.columns.map(column => [column.internalName, column])) });
  }
  return lists;
}

const secondPrecision = value => new Date(Date.parse(value)).toISOString().slice(0, 19) + 'Z';

export class FakeSharePoint {
  constructor(definitions) {
    if (!definitions) throw new Error('FakeSharePoint needs the list definitions. In Node, import it from flow-sim.mjs, which reads them from sharepoint/.');
    this.definitions = definitions;
    this.lists = new Map([...definitions.keys()].map(title => [title, { rows: [], nextId: 1 }]));
    this.files = new Map(); // identifier -> { name, path, content }
    this.outbox = [];
    this.calls = {};
  }

  count(operation) { this.calls[operation] = (this.calls[operation] ?? 0) + 1; }
  rows(title) { return this.list(title).rows; }
  list(title) {
    const list = this.lists.get(title);
    if (!list) throw new Error(`There is no list called "${title}"`);
    return list;
  }

  /** Stores a value the way the list would hand it back. Unknown columns are an error, which catches misspelt names in a flow. */
  normalise(title, name, value) {
    const column = this.definitions.get(title).byName.get(name);
    if (!column) throw new Error(`List ${title} has no column "${name}"`);
    if (value === null || value === undefined || value === '') return column.powerFxType === 'Text' ? (value ?? null) : null;
    switch (column.powerFxType) {
      case 'Number': if (typeof value !== 'number') throw new Error(`${title}.${name} needs a number, got ${JSON.stringify(value)}`); return value;
      case 'Boolean': if (typeof value !== 'boolean') throw new Error(`${title}.${name} needs true or false, got ${JSON.stringify(value)}`); return value;
      case 'DateTime': if (Number.isNaN(Date.parse(value))) throw new Error(`${title}.${name} needs a timestamp, got ${JSON.stringify(value)}`); return secondPrecision(value);
      case 'Date': if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${title}.${name} needs a YYYY-MM-DD date, got ${JSON.stringify(value)}`); return value;
      default:
        if (typeof value !== 'string') throw new Error(`${title}.${name} needs text, got ${JSON.stringify(value)}`);
        if (column.type === 'Text' && value.length > 255) throw new Error(`${title}.${name} is single-line text and cannot hold ${value.length} characters`);
        return value;
    }
  }

  fieldsFrom(title, parameters) {
    const fields = {};
    for (const [key, value] of Object.entries(parameters)) if (key.startsWith('item/')) fields[key.slice(5)] = this.normalise(title, key.slice(5), value);
    return fields;
  }

  call(operationId, parameters) {
    this.count(operationId);
    switch (operationId) {
      case 'GetItems': {
        let rows = this.rows(parameters.table).filter(odataFilter(parameters.$filter, this.definitions.get(parameters.table)));
        if (parameters.$orderby) {
          const [name, direction] = parameters.$orderby.split(/\s+/);
          rows = [...rows].sort((a, b) => (a[name] < b[name] ? -1 : a[name] > b[name] ? 1 : 0) * (direction === 'desc' ? -1 : 1));
        }
        if (parameters.$top) rows = rows.slice(0, parameters.$top);
        return { value: structuredClone(rows) };
      }
      case 'PostItem': {
        const list = this.list(parameters.table);
        const fields = this.fieldsFrom(parameters.table, parameters);
        for (const column of this.definitions.get(parameters.table).columns) {
          if (column.required && (fields[column.internalName] === undefined || fields[column.internalName] === null || fields[column.internalName] === '')) {
            throw new Error(`Create item on ${parameters.table} leaves required column ${column.internalName} empty`);
          }
        }
        const row = { ID: list.nextId++ };
        for (const column of this.definitions.get(parameters.table).columns) row[column.internalName] = fields[column.internalName] ?? null;
        list.rows.push(row);
        return structuredClone(row);
      }
      case 'PatchItem': {
        const row = this.rows(parameters.table).find(item => item.ID === parameters.id);
        if (!row) throw new Error(`Update item: ${parameters.table} has no row with ID ${JSON.stringify(parameters.id)}`);
        const fields = this.fieldsFrom(parameters.table, parameters);
        if (!('Title' in fields)) throw new Error(`Update item on ${parameters.table} does not pass Title`);
        Object.assign(row, fields);
        return structuredClone(row);
      }
      case 'GetItem': {
        const row = this.rows(parameters.table).find(item => item.ID === Number(parameters.id));
        if (!row) throw new Error(`Get item: ${parameters.table} has no row with ID ${JSON.stringify(parameters.id)}`);
        return structuredClone(row);
      }
      case 'DeleteItem': {
        const rows = this.rows(parameters.table), at = rows.findIndex(item => item.ID === Number(parameters.id));
        if (at < 0) throw new Error(`Delete item: ${parameters.table} has no row with ID ${JSON.stringify(parameters.id)}`);
        rows.splice(at, 1);
        return {};
      }
      case 'GetFileContent': {
        const file = this.files.get(parameters.id);
        if (!file) throw new Error(`No file with identifier ${parameters.id}`);
        return { '$content-type': 'application/octet-stream', $content: toBase64(file.content) };
      }
      case 'CreateFile': {
        if (typeof parameters.body !== 'string') throw new Error('Create file needs text content');
        const path = `${parameters.folderPath.replace(/\/$/, '')}/${parameters.name}`;
        if ([...this.files.values()].some(file => file.path === path)) throw new Error(`A file already exists at ${path}`);
        const id = encodeURIComponent(path);
        this.files.set(id, { name: parameters.name, path, content: parameters.body });
        return { Id: id, Name: parameters.name, DisplayName: parameters.name, Path: path, IsFolder: false };
      }
      case 'HttpRequest': {
        // Only an OData $batch with one changeset of list item creates and updates, which is all the flows send.
        if (parameters['parameters/method'] !== 'POST' || parameters['parameters/uri'] !== '_api/$batch') throw new Error('The simulator only knows POST _api/$batch for "Send an HTTP request to SharePoint"');
        return this.batch(parameters.dataset, parameters['parameters/headers'] ?? {}, parameters['parameters/body']);
      }
      case 'SendEmailV2':
        this.outbox.push({ to: parameters['emailMessage/To'], subject: parameters['emailMessage/Subject'], body: parameters['emailMessage/Body'] });
        return {};
      default: throw new Error(`The simulator does not know the operation ${operationId}`);
    }
  }

  /**
   * A strict reader of the multipart body of a $batch request. It accepts exactly the layout the OData batch
   * format describes (CRLF line ends, one changeset, a blank line between headers and body) and refuses anything else,
   * so a slip in how the flow builds the text shows up here.
   */
  batch(site, headers, body) {
    if (typeof body !== 'string') throw new Error('$batch needs a text body');
    const boundary = /^multipart\/mixed; boundary=(\S+)$/.exec(headers['Content-Type'] ?? '')?.[1];
    if (!boundary) throw new Error('$batch needs the header Content-Type: multipart/mixed; boundary=...');
    const outer = /^--(\S+)\r\nContent-Type: multipart\/mixed; boundary=(\S+)\r\n\r\n([\s\S]*)--(\S+)--\r\n--(\S+)--\r\n$/.exec(body);
    if (!outer || outer[1] !== boundary || outer[5] !== boundary || outer[4] !== outer[2]) throw new Error('$batch body does not open and close its batch and changeset boundaries correctly');
    const changeset = outer[2];
    const parts = outer[3].split(`--${changeset}\r\n`);
    if (parts.shift() !== '') throw new Error('$batch body has text before the first changeset part');
    if (parts.length === 0) throw new Error('$batch has no operations');
    if (parts.length > 100) throw new Error(`$batch changeset has ${parts.length} operations; the flows are meant to send at most 100`);
    const answers = parts.map(part => {
      const m = /^Content-Type: application\/http\r\nContent-Transfer-Encoding: binary\r\n\r\n(POST|PATCH) (\S+) HTTP\/1\.1\r\n((?:[^\r\n]+\r\n)+)\r\n([\s\S]*)\r\n\r\n$/.exec(part);
      if (!m) throw new Error(`$batch part is not laid out as headers, blank line, request, headers, blank line, body: ${JSON.stringify(part.slice(0, 160))}`);
      const [, method, url, requestHeaders, json] = m;
      const target = new RegExp(`^${site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/_api/web/lists/getbytitle\\('([^']+)'\\)/items(?:\\((\\d+)\\))?$`).exec(url);
      if (!target) throw new Error(`$batch operation has an unexpected address: ${url}`);
      if (!/^Content-Type: application\/json;odata=nometadata\r\n/m.test(requestHeaders)) throw new Error('$batch operation lacks Content-Type: application/json;odata=nometadata');
      if ((method === 'PATCH') !== /^IF-MATCH: \*\r\n/m.test(requestHeaders)) throw new Error('$batch updates, and only updates, need IF-MATCH: *');
      if ((method === 'PATCH') !== (target[2] !== undefined)) throw new Error(`$batch ${method} is addressed wrongly: ${url}`);
      let item;
      try { item = JSON.parse(json); } catch { throw new Error(`$batch operation body is not JSON: ${json.slice(0, 120)}`); }
      this.count(method === 'POST' ? 'batch create' : 'batch update');
      try {
        const fields = Object.fromEntries(Object.entries(item).map(([name, value]) => [`item/${name}`, value]));
        if (method === 'POST') this.callQuietly('PostItem', { table: target[1], ...fields });
        else this.callQuietly('PatchItem', { table: target[1], id: Number(target[2]), 'item/Title': this.rows(target[1]).find(row => row.ID === Number(target[2]))?.Title, ...fields });
        return method === 'POST' ? 'HTTP/1.1 201 Created' : 'HTTP/1.1 204 No Content';
      } catch (error) {
        return `HTTP/1.1 400 Bad Request\r\n\r\n${JSON.stringify({ error: error.message })}`;
      }
    });
    const text = answers.map(answer => `--batchresponse_1\r\nContent-Type: application/http\r\nContent-Transfer-Encoding: binary\r\n\r\n${answer}\r\n\r\n`).join('') + '--batchresponse_1--\r\n';
    return { '$content-type': 'multipart/mixed; boundary=batchresponse_1', $content: toBase64(text) };
  }

  /** A list operation that is part of a batch and so is not counted as a connector call of its own. */
  callQuietly(operationId, parameters) {
    const before = this.calls[operationId];
    try { return this.call(operationId, parameters); } finally { if (before === undefined) delete this.calls[operationId]; else this.calls[operationId] = before; }
  }

  /** Puts a file in the library and returns the output the "file created (properties only)" trigger would give. */
  dropFile(name, content, folder = '/LifecyclerDrops') {
    const path = `${folder}/${name}`;
    const id = encodeURIComponent(path);
    this.files.set(id, { name, path, content });
    return { body: { '{Identifier}': id, '{FilenameWithExtension}': name, '{Name}': name.replace(/\.[^.]+$/, ''), '{Path}': folder.slice(1) + '/', '{FullPath}': path.slice(1) } };
  }
}

/** The handful of OData filter forms the flows use: comparisons joined by and/or, with brackets. */
function odataFilter(filter, definition) {
  if (!filter) return () => true;
  const tokens = filter.match(/'(?:[^']|'')*'|\(|\)|[A-Za-z_][A-Za-z0-9_]*|-?\d+(?:\.\d+)?/g) ?? [];
  let i = 0;
  const comparable = (name, raw) => {
    const type = definition.byName.get(name)?.powerFxType ?? (name === 'ID' ? 'Number' : undefined);
    if (!type) throw new Error(`Filter names ${name}, which is not a column of ${definition.list.title}`);
    if (raw == null) return null;
    if (type === 'DateTime' || type === 'Date') return Date.parse(raw);
    if (type === 'Boolean') return raw === true || raw === 1 ? 1 : 0;
    if (type === 'Text') return String(raw).toLowerCase();
    return raw;
  };
  const comparison = () => {
    if (tokens[i] === '(') { i++; const inner = either(); if (tokens[i++] !== ')') throw new Error(`Unbalanced brackets in filter: ${filter}`); return inner; }
    const name = tokens[i++], operator = tokens[i++], literal = tokens[i++];
    if (!['eq', 'ne', 'lt', 'le', 'gt', 'ge'].includes(operator) || literal === undefined) throw new Error(`Cannot read filter: ${filter}`);
    const value = literal.startsWith("'") ? literal.slice(1, -1).replace(/''/g, "'") : Number(literal);
    return row => {
      const left = comparable(name, row[name]);
      const right = comparable(name, value);
      if (left === null) return operator === 'ne';
      return { eq: left === right, ne: left !== right, lt: left < right, le: left <= right, gt: left > right, ge: left >= right }[operator];
    };
  };
  const all = () => { const parts = [comparison()]; while (tokens[i] === 'and') { i++; parts.push(comparison()); } return row => parts.every(part => part(row)); };
  const either = () => { const parts = [all()]; while (tokens[i] === 'or') { i++; parts.push(all()); } return row => parts.some(part => part(row)); };
  const test = either();
  if (i < tokens.length) throw new Error(`Cannot read filter: ${filter}`);
  return test;
}

class Terminated extends Error { constructor(status, message) { super(message); this.status = status; } }

/**
 * Runs one flow. `trigger` is the trigger's outputs ({ body, headers }).
 * Returns { triggered, status, message, outputs } where outputs holds every top-level action's result.
 * onStep is told about every action as it ends: { name, type, path, status, outputs, message }, where path names the steps around it.
 */
export function runFlow(flow, { trigger, sharepoint, now = new Date().toISOString(), eagerIf = false, log, onStep }) {
  const definition = flow.definition;
  const options = { eagerIf };
  const variables = {};
  let guids = 0;
  let actionsRun = 0;
  const base = {
    triggerOutputs: () => trigger,
    triggerBody: () => trigger?.body ?? null,
    variables: name => { if (!(name in variables)) throw new Error(`variables('${name}') is not initialised`); return variables[name]; },
    parameters: name => (name === '$authentication' ? {} : definition.parameters?.[name]?.defaultValue ?? null),
    utcNow: format => (format ? evaluateExpression(`formatDateTime('${now}', '${format}')`, {}, options) : now),
    guid: () => `00000000-0000-4000-8000-${String(++guids).padStart(12, '0')}`,
  };

  const [triggerName, triggerNode] = Object.entries(definition.triggers)[0];
  for (const condition of triggerNode.conditions ?? []) {
    if (!resolveValue(condition.expression, base, options)) return { triggered: false, status: 'NotTriggered', message: `Trigger condition on ${triggerName} was false` };
  }

  // scope: { results: Map(name -> { status, outputs }), items: Map(loop name -> current item), parent }
  const lookup = (scope, name) => { for (let s = scope; s; s = s.parent) if (s.results.has(name)) return s.results.get(name); throw new Error(`No result for action ${name} is in scope`); };
  const contextFor = (scope, item) => ({
    ...base,
    outputs: name => lookup(scope, name).outputs,
    body: name => { const outputs = lookup(scope, name).outputs; return outputs && typeof outputs === 'object' && 'body' in outputs ? outputs.body : outputs; },
    items: name => { for (let s = scope; s; s = s.parent) if (s.items.has(name)) return s.items.get(name); throw new Error(`items('${name}') is used outside that loop`); },
    item: () => { if (item === undefined) throw new Error('item() is used outside Select or Filter array'); return item; },
  });

  const inner = (scope, name) => ({ results: new Map(), items: new Map(), parent: scope, path: [...(scope.path ?? []), name] });
  const known = (name, action) => { if (!(action.inputs.name in variables)) throw new Error(`${name}: the variable ${action.inputs.name} is not initialised`); };
  const tell = (name, action, scope, status, outputs, message) => onStep?.({ name, type: action.type, path: scope.path ?? [], status, outputs, message });

  function runAction(name, action, scope) {
    const context = contextFor(scope);
    const value = input => resolveValue(input, context, options);
    switch (action.type) {
      case 'Compose': return value(action.inputs);
      case 'InitializeVariable': for (const variable of action.inputs.variables) variables[variable.name] = value(variable.value); return {};
      case 'SetVariable': known(name, action); variables[action.inputs.name] = value(action.inputs.value); return {};
      case 'IncrementVariable': case 'DecrementVariable': {
        known(name, action);
        if (typeof variables[action.inputs.name] !== 'number') throw new Error(`${name}: ${action.inputs.name} is not a number`);
        variables[action.inputs.name] += (action.type === 'IncrementVariable' ? 1 : -1) * value(action.inputs.value ?? 1);
        return {};
      }
      case 'AppendToArrayVariable': known(name, action); if (!Array.isArray(variables[action.inputs.name])) throw new Error(`${name}: ${action.inputs.name} is not an array`); variables[action.inputs.name] = [...variables[action.inputs.name], value(action.inputs.value)]; return {};
      case 'Join': return { body: value(action.inputs.from).join(value(action.inputs.joinWith)) };
      case 'Wait': return {};
      case 'Response': return { statusCode: value(action.inputs.statusCode ?? 200), body: value(action.inputs.body ?? null) };
      case 'Switch': {
        const chosen = value(action.expression);
        const taken = Object.values(action.cases ?? {}).find(one => value(one.case) === chosen) ?? action.default;
        runScope(taken?.actions ?? {}, inner(scope, name));
        return {};
      }
      case 'Until': {
        for (let turn = 0; ; turn++) {
          if (turn >= Math.min(action.limit?.count ?? 60, 1000)) return {}; // the real engine goes on after the limit as well
          const round = inner(scope, name);
          runScope(action.actions, round);
          const done = typeof action.expression === 'string' ? resolveValue(action.expression, contextFor(round), options) : condition(action.expression, contextFor(round));
          if (done) return {};
        }
      }
      case 'AppendToStringVariable': if (typeof variables[action.inputs.name] !== 'string') throw new Error(`${name}: ${action.inputs.name} is not a string variable`); variables[action.inputs.name] += value(action.inputs.value); return {};
      case 'ParseJson': return { body: value(action.inputs.content) };
      case 'Select': {
        const from = value(action.inputs.from);
        if (!Array.isArray(from)) throw new Error(`${name}: Select needs an array`);
        return { body: from.map(item => resolveValue(action.inputs.select, contextFor(scope, item), options)) };
      }
      case 'Query': {
        const from = value(action.inputs.from);
        if (!Array.isArray(from)) throw new Error(`${name}: Filter array needs an array`);
        return { body: from.filter(item => { const keep = resolveValue(action.inputs.where, contextFor(scope, item), options); if (typeof keep !== 'boolean') throw new Error(`${name}: where did not give true or false`); return keep; }) };
      }
      case 'Table': {
        const rows = value(action.inputs.from);
        const columns = rows.length ? Object.keys(rows[0]) : [];
        const escape = cell => String(cell ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return { body: `<table><thead><tr>${columns.map(column => `<th>${escape(column)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${columns.map(column => `<td>${escape(row[column])}</td>`).join('')}</tr>`).join('')}</tbody></table>` };
      }
      case 'OpenApiConnection': return { statusCode: 200, body: sharepoint.call(action.inputs.host.operationId, value(action.inputs.parameters)) };
      case 'Terminate': throw new Terminated(action.inputs.runStatus, value(action.inputs.runError?.message ?? ''));
      case 'If': {
        const taken = condition(action.expression, context) ? action.actions : action.else?.actions;
        runScope(taken ?? {}, inner(scope, name));
        return {};
      }
      case 'Foreach': {
        const list = value(action.foreach);
        if (!Array.isArray(list)) throw new Error(`${name}: Apply to each needs an array`);
        for (const item of list) runScope(action.actions, { ...inner(scope, name), items: new Map([[name, item]]) });
        return {};
      }
      case 'Scope': runScope(action.actions, inner(scope, name)); return {};
      default: throw new Error(`The simulator does not know the action type ${action.type} (${name})`);
    }
  }

  function condition(expression, context) {
    const [[operator, operands]] = Object.entries(expression);
    if (operator === 'and') return operands.every(part => condition(part, context));
    if (operator === 'or') return operands.some(part => condition(part, context));
    if (operator === 'not') return !condition(operands, context);
    const [left, right] = operands.map(part => resolveValue(part, context, options));
    const result = evaluateExpression(`${operator}(a(), b())`, { a: () => left, b: () => right }, options);
    if (typeof result !== 'boolean') throw new Error(`Condition ${operator} did not give true or false`);
    return result;
  }

  function runScope(actions, scope) {
    const pending = new Set(Object.keys(actions));
    while (pending.size) {
      const ready = [...pending].find(name => Object.keys(actions[name].runAfter ?? {}).every(dependency => scope.results.has(dependency)));
      if (!ready) throw new Error(`runAfter cannot be satisfied for ${[...pending].join(', ')}`);
      pending.delete(ready);
      const action = actions[ready];
      const wanted = Object.entries(action.runAfter ?? {});
      const runs = wanted.every(([dependency, statuses]) => statuses.includes(scope.results.get(dependency).status));
      if (!runs) { scope.results.set(ready, { status: 'Skipped', outputs: null }); tell(ready, action, scope, 'Skipped'); continue; }
      actionsRun++;
      try {
        scope.results.set(ready, { status: 'Succeeded', outputs: runAction(ready, action, scope) });
        log?.(`ok   ${ready}`);
        tell(ready, action, scope, 'Succeeded', scope.results.get(ready).outputs);
      } catch (error) {
        if (error instanceof Terminated) { tell(ready, action, scope, error.status, undefined, error.message); throw error; }
        scope.results.set(ready, { status: 'Failed', outputs: null, error });
        tell(ready, action, scope, 'Failed', undefined, error.message);
        log?.(`FAIL ${ready}: ${error.message}`);
        // A failure nobody handles fails the scope, as in the real engine.
        const handled = Object.values(actions).some(other => (other.runAfter?.[ready] ?? []).some(status => status === 'Failed'));
        if (!handled) throw new Error(`${ready}: ${error.message}`);
      }
    }
  }

  const root = { results: new Map(), items: new Map(), parent: null };
  try {
    runScope(definition.actions, root);
  } catch (error) {
    if (error instanceof Terminated) return { triggered: true, actions: actionsRun, status: error.status, message: error.message, outputs: Object.fromEntries([...root.results].map(([name, result]) => [name, result.outputs])) };
    return { triggered: true, actions: actionsRun, status: 'Failed', message: error.message, outputs: Object.fromEntries([...root.results].map(([name, result]) => [name, result.outputs])) };
  }
  return { triggered: true, actions: actionsRun, status: 'Succeeded', message: '', outputs: Object.fromEntries([...root.results].map(([name, result]) => [name, result.outputs])) };
}
