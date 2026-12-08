import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const code = fs.readFileSync(new URL('../public/_worker.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const page = (await worker.fetch(new Request('https://eason-moretickets-dashboard.pages.dev/'), { DB: {} }));
const html = await page.text();

test('the dashboard hides manual refresh but keeps the automatic saved-data update', () => {
  assert.doesNotMatch(html, /refreshBtn|title="更新記錄"/);
  assert.match(html, /id="syncLabel"/);
  assert.match(html, /setInterval\(function \(\) \{\s*if \(!document\.hidden\) boot\(true\);\s*\}, 60000\);/);
});
