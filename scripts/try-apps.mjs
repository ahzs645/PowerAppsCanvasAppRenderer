#!/usr/bin/env node
/**
 * Opens every packaged canvas app (.msapp, or a solution .zip that holds some) of a folder in the
 * player, visits every screen, and says what each app needs that the player lacks.
 *
 *   npm run dev -- --port 5199 --strictPort --host 127.0.0.1
 *   npm run try:apps -- <folder> [--shots <folder>] [--json <file>] [--url <player>] [--at-once 4]
 *
 * Nothing leaves the machine: requests an app makes to other addresses are refused and counted.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , folder, ...rest] = process.argv;
if (!folder) { console.error('Say which folder holds the apps: npm run try:apps -- <folder>'); process.exit(2); }
const option = (name, otherwise) => { const i = rest.indexOf(`--${name}`); return i < 0 ? otherwise : rest[i + 1]; };
const base = option('url', 'http://127.0.0.1:5199/PowerAppsCanvasAppRenderer/'), shots = option('shots'), json = option('json'), atOnce = Number(option('at-once', 4));
const files = [];
(function look(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!/^(\.git|node_modules)$/.test(e.name)) look(join(dir, e.name)); }
    else if (/\.(msapp|zip)$/i.test(e.name)) files.push(join(dir, e.name));
  }
})(resolve(folder));
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch(), results = [];
const here = new URL(base).host;
async function tryOne(file, which = 0) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const name = relative(resolve(folder), file), r = { app: name, which, title: '', screens: 0, empty: [], errors: [], needs: [], refused: 0 };
  let more = 0;
  page.on('pageerror', e => r.errors.push(String(e).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|404|favicon/.test(m.text())) r.errors.push(m.text().slice(0, 200)); });
  await page.route(u => u.host !== here && /^https?:$/.test(u.protocol), route => { r.refused++; return route.abort(); });
  try {
    await page.goto(base);
    const was = await page.evaluate(() => document.title + document.querySelector('header').innerText);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Open package…').click()]);
    await chooser.setFiles(file);
    await page.waitForFunction(before => document.title + document.querySelector('header').innerText !== before || /Could not open/.test(document.body.innerText), was, { timeout: 25000 });
    const refused = page.getByText(/^Could not open/).first();
    if (await refused.count()) r.notOpened = (await refused.innerText()).slice(0, 200);
    else {
      const apps = page.getByLabel('App in this package');
      more = await apps.count() ? await apps.locator('option').count() - 1 : 0;
      if (which) { await apps.selectOption(String(which)); await page.waitForTimeout(400); }
      await page.waitForTimeout(500);
      const drawn = () => page.evaluate(() => { const top = document.querySelector('[data-control-name]'); return { name: top?.dataset.controlName ?? '', controls: document.querySelectorAll('[data-control-name]').length - 1 }; });
      const picker = page.getByLabel('Screen', { exact: true });
      const names = await picker.count() ? await picker.locator('option').evaluateAll(o => o.map(x => x.value)) : [];
      const start = await drawn();
      r.title = await page.evaluate(() => document.querySelector('[data-app-title]')?.textContent ?? '');
      if (!start.controls) r.empty.push(start.name);
      if (shots) await page.screenshot({ path: join(shots, `${name.replace(/[^\w.-]+/g, '_')}${which || ''}.png`) });
      for (const s of names.filter(n => n !== start.name).slice(0, 40)) {
        await picker.selectOption(s); await page.waitForTimeout(200);
        const now = await drawn();
        if (now.name === s && !now.controls) r.empty.push(s);
      }
      r.screens = names.length || 1;
      await page.getByRole('button', { name: /^\d+ problems?$/ }).click();
      r.needs = await page.locator('[aria-label=Problems] li').allInnerTexts();
    }
  } catch (e) { r.errors.push(String(e).slice(0, 250)); }
  await page.close();
  results.push(r);
  if (!which) for (let i = 1; i <= Math.min(more, 60); i++) await tryOne(file, i);
}
const queue = [...files];
await Promise.all(Array.from({ length: atOnce }, async () => { while (queue.length) await tryOne(queue.shift()); }));
await browser.close();

results.sort((a, b) => a.app.localeCompare(b.app) || a.which - b.which);
const verdict = r => (r.notOpened ? 'not opened' : r.errors.length ? 'errors' : r.needs.length ? 'partly' : 'runs');
for (const r of results) {
  console.log(`${verdict(r).padEnd(10)} ${r.title || basename(r.app)}  (${r.app}${r.which ? ` #${r.which + 1}` : ''}, ${r.screens} screen${r.screens === 1 ? '' : 's'})`);
  for (const line of [r.notOpened, ...r.errors.slice(0, 3), ...r.needs]) if (line) console.log(`             ${line}`);
}
const count = v => results.filter(r => verdict(r) === v).length;
console.log(`\n${results.length} apps: ${count('runs')} run with nothing missing, ${count('partly')} run with something missing, ${count('errors')} with errors, ${count('not opened')} not opened.`);
if (json) writeFileSync(json, JSON.stringify(results.map(r => ({ ...r, verdict: verdict(r) })), null, 1));
