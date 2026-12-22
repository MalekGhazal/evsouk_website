#!/usr/bin/env node
/**
 * Checks _redirects against the rules the site must have. No dependencies.
 *
 *   node scripts/verify-redirects.mjs
 *
 * For each expected rule it asserts: source, query match, destination,
 * status 301, and that the rule is forced ("301!") exactly when a real file
 * would otherwise be served at that path (Netlify shadowing). It also checks
 * that each lang=:lang rule comes before its plain twin (first match wins),
 * and that the file holds no other rules. Query matching must be written
 * space-separated ("/terms lang=:lang ..."), never as "/terms?lang=...".
 * Exits 1 on any failure.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = 'https://app.evsoukae.com';

const lines = readFileSync(path.join(ROOT, '_redirects'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.replace(/#.*/, '').trim())
  .filter(Boolean);

const rules = lines.map((line) => {
  const parts = line.split(/\s+/);
  const from = parts.shift();
  const query = parts.filter((p) => !p.startsWith('http') && p.includes('='));
  const [to, status = '301'] = parts.filter((p) => !query.includes(p));
  return {
    line,
    from,
    query: query.join(' '),
    to,
    status: status.replace(/!$/, ''),
    force: status.endsWith('!'),
  };
});

const PAGES = [
  ['/delete-account', '/account/delete'],
  ['/privacy', '/privacy'],
  ['/terms', '/terms'],
];
const expected = [];
for (const [src, dest] of PAGES) {
  for (const from of [src, `${src}.html`]) {
    expected.push({ from, query: 'lang=:lang', to: `${APP}/:lang${dest}` });
  }
}
for (const [src, dest] of PAGES) {
  for (const from of [src, `${src}.html`]) {
    expected.push({ from, query: '', to: `${APP}${dest}` });
  }
}

let failures = 0;
function check(ok, msg) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
}

for (const r of rules) {
  check(!r.from.includes('?'), `no "?" in source: ${r.line}`);
}

for (const e of expected) {
  const label = `${e.from}${e.query ? ` ${e.query}` : ''}`;
  const r = rules.find((x) => x.from === e.from && x.query === e.query);
  check(!!r, `${label}: rule exists`);
  if (!r) continue;
  check(r.to === e.to, `${label}: -> ${r.to}`);
  check(r.status === '301', `${label}: status ${r.status}`);
  // /x.html is a file; /x is served from x.html by pretty URLs.
  const shadowed =
    existsSync(path.join(ROOT, e.from)) ||
    existsSync(path.join(ROOT, `${e.from}.html`));
  check(r.force === shadowed, `${label}: force=${r.force} (file on disk: ${shadowed})`);
}

for (const [src] of PAGES) {
  for (const from of [src, `${src}.html`]) {
    const q = rules.findIndex((x) => x.from === from && x.query);
    const plain = rules.findIndex((x) => x.from === from && !x.query);
    check(q > -1 && q < plain, `${from}: lang rule (#${q}) before plain rule (#${plain})`);
  }
}

check(rules.length === expected.length, `no unexpected rules (${rules.length} found, ${expected.length} expected)`);

console.log(failures ? `\n${failures} failure(s)` : '\nAll redirect rules OK.');
process.exit(failures ? 1 : 0);
