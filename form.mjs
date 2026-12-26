import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/tmp/pw/')('playwright');
const out = '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
const base = 'http://localhost:3000';
const add = (label) => ['add', label], text = (label, v) => ['text', label, v], area = (v) => ['area', v];
const cases = [
  ['X document, user.fields and post.fields', 'xapi', 'getUsersByUsername', [text('username', 'acme'), add('user.fields'), ['pick', 'user.fields', 'created_at'], add('post.fields'), ['pick', 'post.fields', 'lang']]],
  ['list with a dot, one item', 'probe', 'fields', [add('user.fields'), text('user.fields', 'id')]],
  ['list with a dot, untouched', 'probe', 'fields', []],
  ['required name with a dot, filled', 'probe', 'needed', [text('filter.name', 'docs'), text('page.size', '20')]],
  ['required name with a dot, empty', 'probe', 'needed', []],
  ['number with a dot typed then cleared', 'probe', 'needed', [text('filter.name', 'docs'), text('page.size', '20'), text('page.size', '')]],
  ['boolean and JSON object with a dot', 'probe', 'flag', [['switch', 'dry.run'], area('{"a.b":1}')]],
  ['object user next to user.fields', 'probe', 'both', [text('fields', 'inner'), text('first.name', 'Ada'), text('user.fields', 'outer')]],
  ['list of objects, all with dots', 'probe', 'items', [add('line.items'), text('unit.price', '7')]],
  ['names with a tilde', 'probe', 'tilde', [text('a~1b', '1'), text('a.b', '2'), text('a~b', '3')]],
  ['plain and nested names', 'probe', 'plain', [text('owner', 'acme'), text('page', '2')]],
  ['value from JSON mode, back to the form', 'probe', 'needed', [['json', '{"filter.name":"docs"}']]],
  ['form saved before the update', 'probe', 'fields', [], { user: { fields: ['id'] }, 'user.fields': [] }],
  ['old nested value next to one from JSON mode', 'probe', 'fields', [], { 'user.fields': ['id'], user: { fields: ['old'] } }],
  ['form saved by the new version', 'probe', 'fields', [], { 'user.fields': ['id'] }],
  ['required name saved before the update', 'probe', 'needed', [], { 'filter.name': '', 'page.size': null, filter: { name: 'docs' }, page: { size: 20 } }],
  ['prompt argument with a dot', 'probe', 'greet', [text('user.name', 'Ada')], null, 'Prompts'],
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\~]/g, '\\$&');
const browser = await chromium.launch();
let bad = 0;
await Promise.all([0, 1, 2].map(async (worker) => {
  for (const [label, server, tool, steps, saved, tab = 'Tools'] of cases.filter((_, i) => i % 3 === worker)) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
    const page = await ctx.newPage(); page.setDefaultTimeout(10000);
    if (saved) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`mcphub_tool_form_${server}_${server}-${tool}`, JSON.stringify(saved)]);
    let sent = 'nothing';
    page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/(tools|call|prompts|mcp)/.test(r.url())) sent = r.postData() ?? ''; });
    try {
      await page.goto(base + '/servers');
      await page.getByText(server, { exact: true }).first().click();
      const tabButton = page.getByRole('button', { name: new RegExp(`^${tab}\\s*\\d+`) }).first();
      await tabButton.waitFor();
      const name = page.locator('span.hub-mono', { hasText: new RegExp(`^${tool}$`) });
      if (!(await name.count())) await tabButton.click();
      const card = name.first().locator('xpath=ancestor::div[contains(@class,"hub-card")][1]');
      await card.getByRole('button', { name: tab === 'Tools' ? 'Run' : /^(Run|Get)$/, exact: true }).click();
      const field = (key) => card.locator('form label', { hasText: new RegExp(`^${esc(key)}(\\*|\\s|\\(|$)`) }).last().locator('xpath=..');
      for (const [kind, a, b] of steps) {
        if (kind === 'text') await field(a).locator('input').last().fill(b);
        if (kind === 'add') await field(a).getByRole('button', { name: /Add/ }).last().click();
        if (kind === 'switch') await card.getByRole('switch').first().click();
        if (kind === 'area') await card.locator('textarea').fill(a);
        if (kind === 'pick') { await field(a).getByRole('combobox').last().click(); await page.getByRole('option', { name: b, exact: true }).click(); }
        if (kind === 'json') { await card.getByRole('button', { name: 'JSON Mode', exact: true }).click(); await card.locator('textarea').fill(a); await card.getByRole('button', { name: 'Form Mode', exact: true }).click(); }
      }
      const shown = await card.locator('form input[type=text], form input[type=number]').evaluateAll((all) => all.map((i) => i.value).join('|'));
      await card.locator('form button[type=submit]').click();
      const result = card.getByText(/args \{|asked|Execution (Successful|Failed)/).first(), error = card.locator('form p.text-status-red').first();
      await result.or(error).first().waitFor();
      await page.waitForTimeout(300);
      const errors = (await card.locator('form p.text-status-red').allInnerTexts()).join('; ');
      const got = (await card.innerText()).replace(/\s+/g, ' ').match(/args \{.*?\}(?=\s|$)|\{ ?"asked".*?\}/)?.[0] ?? '';
      await card.screenshot({ path: `${out}/${label.replace(/\W+/g, '-')}.png` });
      console.log(`CASE ${label}\tshown [${shown}] sent ${sent} got ${got}${errors ? ' ERROR ' + errors : ''}`);
    } catch (e) {
      bad++; console.log(`CASE ${label}\tDRIVER ERROR ${String(e).split('\n').slice(0, 3).join(' ')}`);
      await page.screenshot({ path: `${out}/ERR-${label.replace(/\W+/g, '-')}.png` });
    }
    await ctx.close();
  }
}));
await browser.close(); process.exit(bad ? 1 : 0);
