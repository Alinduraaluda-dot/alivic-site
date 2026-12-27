# Alivic investor site

A tiny Node server (no dependencies) that shows the Alivic one-page investor
site with **live, aggregate-only** numbers pulled from your Google Sheet:
total balance, cumulative return %, and max drawdown, split demo vs live.
No investor names, logins or per-account detail ever leave the sheet.

## 1. Turn on the feed in the sheet

1. In Apps Script, replace `Code.gs` with the updated version (adds the
   `ALIVIC_PUBLIC_KEY` setting and the `alivicPublic_` read-only endpoint).
2. Reload the sheet and run **Investor Fund > 1. Set up / repair sheets**
   once, so the key gets generated.
3. Open **Settings** and copy the value of **ALIVIC_PUBLIC_KEY**.
4. Also copy **WEBAPP_URL** (ends in `/exec`) if you don't have it already.

## 2. Deploy this folder to Render

1. Push this folder to its own GitHub repo (e.g. `alivic-site`), separate
   from the Alindura hospital repo.
2. In Render: **New > Web Service**, connect that repo.
3. Build command: leave blank (nothing to install). Start command: `node server.js`.
4. Under **Environment**, add:
   - `FEED_URL` = your sheet's web app URL (the `/exec` link)
   - `FEED_KEY` = the `ALIVIC_PUBLIC_KEY` value from Settings
   - optionally `CACHE_SECONDS` (default 300 = 5 minutes)
   - optionally `SITE_USER` and `SITE_PASS` to put a simple username/password
     on the page (recommended, since this will be a public URL on the internet
     even though it's meant only for people you invite)
5. Deploy. Render gives you a URL like `https://alivic-site.onrender.com`.

## 3. Share the link

Send that URL only to people you're personally inviting, the same as the
pitch document and the social media plan. If you set `SITE_USER`/`SITE_PASS`,
give those to each person separately (e.g. by WhatsApp), not in the same
message as the link.

## If the numbers don't show

- The page shows a small warning banner and falls back to "--" if it can't
  reach the sheet (wrong key, sheet not deployed, or a temporary Google
  outage) rather than crashing.
- Check Render's logs for the service — a wrong `FEED_KEY` shows as
  `"bad key"` in the warning banner.
- The feed is cached for `CACHE_SECONDS` (default 5 minutes) so a change in
  the sheet won't show instantly; this keeps you well under Google's request
  limits.

## Changing what's shown

All the page text lives in `site.html`; the numbers are the `{{PLACEHOLDER}}`
tokens that `server.js` fills in. To stop showing the live-accounts block
entirely until you have one, it already hides itself automatically when
there are 0 live accounts.
