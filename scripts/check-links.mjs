#!/usr/bin/env node
/**
 * Link check for the marketing site. No dependencies.
 *
 *   node scripts/check-links.mjs                 # serves the repo itself on a free port
 *   node scripts/check-links.mjs http://localhost:3000   # or crawl a server you started
 *
 * Crawls every root-level .html page (plus anything they link to), and lists
 * every href / src with its status:
 *   - internal links must return 200, and a #fragment must exist on the page;
 *   - links into the web app (app.evsoukae.com) are listed with their Arabic
 *     twin (built from data-app-path) and checked against the web app's routes;
 *   - links carrying data-site-path (terms.html, privacy.html) are also
 *     checked with the ?lang=ar that main.js adds in Arabic;
 *   - links to the web app's /terms or /privacy (still placeholders) are
 *     counted; no served page may have any. Pages a forced 301 in
 *     _redirects sends elsewhere are never served, so they are listed apart;
 *   - other external, mailto: and tel: links are only listed.
 * Exits 1 if any internal link is broken or a served page links to the web
 * app's placeholder terms/privacy.
 *
 * The built-in server mimics Netlify's "pretty URLs": /delete-account serves
 * delete-account.html. It does not apply _redirects (those only exist on
 * Netlify); the rules are printed at the end for reference.
 */
import http from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_ORIGIN = 'https://app.evsoukae.com';
// The web app's public pages (ev_souk_web/src/app/[locale]/*), plus /account.
const APP_ROUTES = [
  '/', '/cars', '/sell', '/dealers', '/for-dealerships', '/about',
  '/contact', '/terms', '/privacy', '/cookies', '/account', '/account/delete',
];
// Web-app pages that still show placeholder text: the site links to its own
// terms.html / privacy.html instead until the final texts are live there.
const POLICY_PLACEHOLDERS = ['/terms', '/privacy'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml',
  '.txt': 'text/plain', '.json': 'application/json', '.ico': 'image/x-icon',
};

async function exists(p) {
  try { return (await stat(p)).isFile(); } catch { return false; }
}

function startServer() {
  const server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (!(await exists(file)) && (await exists(file + '.html'))) file += '.html';
    if (!(await exists(file))) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const ATTR = /<(a|link|script|img|source|iframe)\b([^>]*)>/gi;
function attrsOf(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    out[m[1].toLowerCase()] = m[3] ?? m[4];
  }
  return out;
}
function idsOf(html) {
  return new Set([...html.matchAll(/\sid\s*=\s*"([^"]+)"/g)].map((m) => m[1]));
}
function arTwin(appPath) {
  const p = !appPath || appPath === '/' ? '' : appPath;
  return APP_ORIGIN + '/ar' + p;
}

async function main() {
  let base = process.argv[2];
  let server;
  if (!base) {
    server = await startServer();
    base = `http://127.0.0.1:${server.address().port}`;
  }
  base = base.replace(/\/$/, '');

  const seeds = (await readdir(ROOT)).filter((f) => f.endsWith('.html')).map((f) => '/' + f);
  const queue = ['/', ...seeds];
  const seen = new Set();
  const pages = new Map(); // path -> html
  const rows = []; // {page, kind, href, status, note}
  const statusCache = new Map();

  async function fetchStatus(url) {
    if (statusCache.has(url)) return statusCache.get(url);
    let r;
    try {
      const res = await fetch(url, { redirect: 'manual' });
      r = { status: res.status, body: res.headers.get('content-type')?.includes('html') ? await res.text() : null };
    } catch (e) {
      r = { status: 'ERR ' + e.message, body: null };
    }
    statusCache.set(url, r);
    return r;
  }

  while (queue.length) {
    const pagePath = queue.shift();
    if (seen.has(pagePath)) continue;
    seen.add(pagePath);
    const { status, body } = await fetchStatus(base + pagePath);
    if (status !== 200 || !body) continue;
    pages.set(pagePath, body);

    for (const m of body.matchAll(ATTR)) {
      const a = attrsOf(m[2]);
      const raw = a.href ?? a.src;
      if (raw === undefined) continue; // e.g. coming-soon badges: <a> with no href
      if (m[1].toLowerCase() === 'link' && /preconnect|dns-prefetch/.test(a.rel || '')) {
        rows.push({ page: pagePath, kind: 'external', href: raw, status: '-', note: 'preconnect' });
        continue;
      }
      if (/^mailto:/i.test(raw)) { rows.push({ page: pagePath, kind: 'mailto', href: raw, status: '-' }); continue; }
      if (/^tel:/i.test(raw)) { rows.push({ page: pagePath, kind: 'tel', href: raw, status: '-' }); continue; }
      if (/^(javascript:|data:)/i.test(raw)) continue;

      const url = new URL(raw, base + pagePath);
      if (url.origin === APP_ORIGIN) {
        const p = url.pathname.replace(/^\/ar(?=\/|$)/, '') || '/';
        const known = APP_ROUTES.includes(p.replace(/\/$/, '') || '/');
        const ap = a['data-app-path'];
        if (POLICY_PLACEHOLDERS.includes(p.replace(/\/$/, ''))) {
          rows.push({ page: pagePath, kind: 'policy', href: raw, status: '-' });
        }
        rows.push({
          page: pagePath, kind: 'app', href: raw, status: '-',
          note: (known ? 'known route' : 'UNKNOWN ROUTE') +
            (ap !== undefined ? ` · AR: ${arTwin(ap)}` : ' · no data-app-path (no AR swap)'),
        });
        continue;
      }
      if (url.origin !== new URL(base).origin) {
        rows.push({ page: pagePath, kind: 'external', href: raw, status: '-' });
        continue;
      }
      // Internal.
      const target = url.pathname + url.search;
      const { status: st, body: tb } = await fetchStatus(base + target);
      let note = '';
      let ok = st === 200;
      if (ok && url.hash.length > 1) {
        const id = decodeURIComponent(url.hash.slice(1));
        if (!idsOf(tb ?? '').has(id)) { ok = false; note = `missing #${id}`; }
      }
      // data-site-path links get ?lang=ar in Arabic (main.js): check that too.
      const sp = a['data-site-path'];
      if (sp !== undefined && ok) {
        const arUrl = new URL(sp + '?lang=ar', base + pagePath);
        const { status: ast } = await fetchStatus(base + arUrl.pathname + arUrl.search);
        note = `AR: ${sp}?lang=ar ${ast}`;
        ok = ast === 200;
      }
      rows.push({ page: pagePath, kind: 'internal', href: raw, status: st, note, ok });
      if (st === 200 && tb && !seen.has(url.pathname)) queue.push(url.pathname);
    }
  }

  // Report.
  const kinds = ['internal', 'app', 'external', 'mailto', 'tel'];
  for (const kind of kinds) {
    const list = rows.filter((r) => r.kind === kind);
    const unique = new Map();
    for (const r of list) {
      const key = r.href + ' | ' + r.status + ' | ' + (r.note || '');
      if (!unique.has(key)) unique.set(key, { ...r, pages: new Set() });
      unique.get(key).pages.add(r.page);
    }
    console.log(`\n## ${kind} (${unique.size} unique, ${list.length} total)`);
    for (const r of unique.values()) {
      const flag = kind === 'internal' ? (r.ok ? 'OK ' : 'BAD') : '   ';
      console.log(`${flag} ${String(r.status).padEnd(4)} ${r.href}${r.note ? '  [' + r.note + ']' : ''}  <- ${[...r.pages].join(', ')}`);
    }
  }
  const bad = rows.filter((r) => r.kind === 'internal' && !r.ok);
  const unknownApp = rows.filter((r) => r.kind === 'app' && r.note.startsWith('UNKNOWN'));
  const policy = rows.filter((r) => r.kind === 'policy');
  console.log(`\nPages crawled: ${[...pages.keys()].join(', ')}`);
  try {
    console.log('\n_redirects (applied on Netlify only):\n' + (await readFile(path.join(ROOT, '_redirects'), 'utf8')).trim());
  } catch {}
  console.log(`\nBroken internal links: ${bad.length}. App links to unknown routes: ${unknownApp.length}.`);
  // A page that a forced, query-less rule redirects away is never served on
  // Netlify, so links on it can't be followed; list those apart.
  const hidden = await forcedRedirectSources();
  const policyServed = policy.filter((r) => !hidden.has(r.page));
  const policyHidden = policy.filter((r) => hidden.has(r.page));
  const pagesOf = (list) => [...new Set(list.map((r) => r.page))].join(', ');
  console.log(
    `Links to the web app's placeholder /terms or /privacy on served pages: ${policyServed.length} (must be 0)` +
      (policyServed.length ? ` — on: ${pagesOf(policyServed)}` : '') + '.',
  );
  if (policyHidden.length) {
    console.log(
      `  (plus ${policyHidden.length} on pages Netlify never serves because a forced 301 redirects them: ${pagesOf(policyHidden)})`,
    );
  }
  if (server) server.close();
  process.exit(bad.length || policyServed.length ? 1 : 0);
}

/** Paths a forced ("!"), query-less rule in _redirects sends elsewhere. */
async function forcedRedirectSources() {
  const out = new Set();
  let text = '';
  try { text = await readFile(path.join(ROOT, '_redirects'), 'utf8'); } catch { return out; }
  for (const line of text.split(/\r?\n/)) {
    const parts = line.replace(/#.*/, '').trim().split(/\s+/).filter(Boolean);
    if (parts.length < 3) continue;
    const hasQuery = parts.slice(1, -1).some((p) => !p.startsWith('http') && p.includes('='));
    if (!hasQuery && parts.at(-1).endsWith('!')) out.add(parts[0]);
  }
  return out;
}

main();
