/**
 * Alivic Financial Investments -- public investor page, served from your own Render account.
 * Fetches AGGREGATE-ONLY totals from your Google Sheet's web app (no investor names, no logins,
 * no per-account detail -- just company-wide demo/live balance, return % and max drawdown),
 * caches them briefly, and renders them into site.html.
 *
 * Env vars (set these in Render > your service > Environment):
 *   FEED_URL        - your sheet's web app URL, e.g. https://script.google.com/macros/s/XXXX/exec
 *   FEED_KEY        - the value of ALIVIC_PUBLIC_KEY from the sheet's Settings tab
 *   CACHE_SECONDS   - optional, how long to reuse the last fetch before asking the sheet again (default 300)
 *   SITE_USER       - optional: if set (with SITE_PASS), the page asks for a username/password before showing
 *   SITE_PASS       - optional, see above. Leave both unset to keep the page open to anyone with the link.
 *   PORT            - set automatically by Render
 *
 * No dependencies beyond Node itself (Node 18+, for global fetch). Nothing to `npm install`.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const FEED_URL = process.env.FEED_URL || '';
const FEED_KEY = process.env.FEED_KEY || '';
const CACHE_SECONDS = Number(process.env.CACHE_SECONDS || 300);
const SITE_USER = process.env.SITE_USER || '';
const SITE_PASS = process.env.SITE_PASS || '';

const TEMPLATE_PATH = path.join(__dirname, 'site.html');

let cache = { at: 0, data: null, error: null };

function fetchFeed() {
  const now = Date.now();
  if (cache.data && (now - cache.at) < CACHE_SECONDS * 1000) {
    return Promise.resolve(cache);
  }
  if (!FEED_URL || !FEED_KEY) {
    cache = { at: now, data: null, error: 'FEED_URL / FEED_KEY not set' };
    return Promise.resolve(cache);
  }
  const url = FEED_URL + (FEED_URL.indexOf('?') >= 0 ? '&' : '?') + 'alivicPublic=1&key=' + encodeURIComponent(FEED_KEY);
  return fetch(url, { redirect: 'follow' })
    .then(function (res) { return res.text(); })
    .then(function (text) {
      let json;
      try { json = JSON.parse(text); } catch (e) { throw new Error('feed did not return JSON'); }
      if (!json.ok) throw new Error(json.error || 'feed refused the request');
      cache = { at: now, data: json, error: null };
      return cache;
    })
    .catch(function (err) {
      // keep the last good data if we have it; only clear on first-ever failure
      cache = { at: now, data: cache.data, error: String(err && err.message || err) };
      return cache;
    });
}

function fmtMoney(n) {
  if (typeof n !== 'number' || !isFinite(n)) return '--';
  return 'USD ' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
function fmtPct(n) {
  if (typeof n !== 'number' || !isFinite(n)) return '--';
  return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function render(feed) {
  const tpl = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const d = feed.data;
  const haveData = !!d;
  const demo = (d && d.demo) || {};
  const live = (d && d.live) || {};
  const asOf = d && d.at ? new Date(d.at).toLocaleString('en-GB', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' }) + ' (Nairobi time)' : '';

  const vars = {
    STATUS_BANNER: haveData ? '' :
      '<div class="status-warn">Live figures are temporarily unavailable' + (feed.error ? ' (' + esc(feed.error) + ')' : '') + '. Showing the page without current numbers.</div>',
    DEMO_BALANCE: haveData ? fmtMoney(demo.balance) : '--',
    DEMO_RETURN: haveData ? fmtPct(demo.returnPct) : '--',
    DEMO_DD: haveData && typeof demo.maxDrawdownPct === 'number' ? demo.maxDrawdownPct.toFixed(2) + '%' : '--',
    DEMO_ACCOUNTS: haveData ? String(demo.accounts || 0) : '--',
    LIVE_BALANCE: haveData ? fmtMoney(live.balance) : '--',
    LIVE_RETURN: haveData ? fmtPct(live.returnPct) : '--',
    LIVE_DD: haveData && typeof live.maxDrawdownPct === 'number' ? live.maxDrawdownPct.toFixed(2) + '%' : '--',
    LIVE_ACCOUNTS: haveData ? String(live.accounts || 0) : '--',
    LIVE_BLOCK_STYLE: haveData && live.accounts > 0 ? '' : 'display:none',
    AS_OF: asOf || 'not yet available',
  };

  return tpl.replace(/\{\{(\w+)\}\}/g, function (_, key) {
    return Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : '';
  });
}

function needsAuth(req) {
  if (!SITE_USER || !SITE_PASS) return false;
  const h = req.headers['authorization'] || '';
  if (h.indexOf('Basic ') !== 0) return true;
  const decoded = Buffer.from(h.slice(6), 'base64').toString('utf8');
  const i = decoded.indexOf(':');
  const u = i >= 0 ? decoded.slice(0, i) : decoded;
  const p = i >= 0 ? decoded.slice(i + 1) : '';
  return !(u === SITE_USER && p === SITE_PASS);
}

const server = http.createServer(function (req, res) {
  if (req.url === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }

  if (needsAuth(req)) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Alivic"', 'Content-Type': 'text/plain' });
    res.end('Authentication required.');
    return;
  }

  if (req.method !== 'GET') { res.writeHead(405); res.end('Method not allowed'); return; }

  fetchFeed().then(function (feed) {
    const html = render(feed);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
  }).catch(function (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Server error: ' + (err && err.message || err));
  });
});

server.listen(PORT, function () {
  console.log('Alivic site listening on port ' + PORT);
  if (!FEED_URL || !FEED_KEY) console.log('WARNING: FEED_URL and/or FEED_KEY not set -- the page will show without live numbers until you set them.');
});
