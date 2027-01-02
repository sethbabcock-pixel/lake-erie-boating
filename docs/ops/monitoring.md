# Monitoring: uptime, Worker errors and the cron heartbeat (SIB-4)

Owner: devops-sre · Cost: $0 (GitHub Actions on a public repo + Workers free tier)

## What exists

| Signal | How it's produced | Where you see it | How you're alerted |
|---|---|---|---|
| **Cron heartbeat** | Every hourly run (sent mail, skipped, or threw) writes KV `ops:cron`: last run, ok/error, counts (alerts, digests, failures), last error, last failed send | `/admin` → Settings → **Cron heartbeat**; `/admin` Overview "Needs attention" when stale or errored | Uptime workflow opens an issue when `/api/health` is 503 |
| **Cron exception** | `withHeartbeat()` in `functions/heartbeat.js` catches the throw | Same panel, "Last cron error" | Email to the admin notice recipients (Settings → Admin notifications), at most once per 6 h |
| **Worker request errors** | `worker.js` catches uncaught errors: answers a plain 500 and writes KV `ops:worker-error` (path + message, at most one write per 10 min per isolate, 7-day TTL) | Settings → Cron heartbeat → "Last Worker error"; full stack in Workers Logs | None yet (see "Not covered") |
| **Launch summary refresh** | Once turned on (ticket `turn-on-the-launch-summary-refresh`), a second cron at :05, :15 … :55 builds every launch's call and stores it in KV `summary:all`. A failed build, or one missing marine text, advisories or more than 1 in 10 forecasts, isn't stored and writes `ops:worker-error` with path `cron: launch summary`. Pages build their own (about 10 s) when the copy is over 15 min old or was made by another version, so the first minutes after a deploy are slower | `updatedAt` in `/marine/conditions?summary`; "Last Worker error" | None: the site keeps working, only slower |
| **Uptime** | `.github/workflows/uptime.yml`, every 15 min: home page 200, `/marine/conditions?spot=sandusky` 200, `/api/health` 200 | Actions → Uptime | One open issue labeled `uptime` (GitHub emails you), a new comment only when the set of failing checks or their HTTP codes changes, closes itself on recovery |
| **Feed health** | `.github/workflows/feed-health.yml` runs `scripts/check-feeds.mjs` every 3 h: NWS, NDBC, Windy and the freshness of our own verdicts. Failures are tried again after 10 min | Actions → Feed health | One open issue labeled `feed-health`, closes itself on recovery. Owners per feed: `docs/ONTOLOGY.md` |

### `/api/health` (public)

`200 {"ok":true,"cron":{"state":"ok","lastRun":"…","ageMin":12}}`, or **503** when
`state` is `stale` (no run for over 135 min, so one missed hour is tolerated), `error`
(the last run threw), `kv_error` (the heartbeat can't be read), `email_failing` (the run finished but every email send failed, e.g. a
revoked Brevo key; a run with nothing to send keeps the previous verdict) or `never` (no heartbeat yet). `never` is a grace state: the first health
check that sees no heartbeat records `ops:cron-missing-since`, and 135 min later it reads as
`stale`, so a cron that never fires after a deploy still alerts. It contains no counts, messages or
user data, is edge-cached for 30 s (at most one KV read per 30 s per location) and never calls NWS. The uptime workflow treats `never` as a
warning, because it's expected for up to an hour after the first deploy.

`GET /api/admin/health` (admin-only) returns the full record for the Settings panel.

## Make sure you get the alerts

1. GitHub → your avatar → Settings → **Notifications**: keep email on for *Issues* on repos you watch (owners watch their repos by default). The issue is the alert you can count on. GitHub's own email for a failed scheduled run goes to whoever last edited the workflow's `cron:` line, which may not be you.
2. `/admin` → Settings → **Admin notifications**: your address is in the recipients, or the list is blank, which means the owner account.
3. GitHub runs schedules on a best-effort basis: a run can be delayed well past its slot or dropped when GitHub is busy, so expect gaps between runs. The monitor may notice an outage 15–30+ minutes late.
4. GitHub auto-disables scheduled workflows after 60 days without repo activity. If **Uptime** shows as disabled, enable it again under Actions.

## When an `uptime` issue opens

| Failing check | First moves |
|---|---|
| Home page | Cloudflare status page; Workers → lake-erie-boating → Deployments (roll back the last deploy if it lines up); Workers Logs |
| Conditions API | Usually NWS (api.weather.gov) being slow or down; check Workers Logs for upstream errors. The site should already show "data unavailable", never GO, on missing data |
| Cron heartbeat stale | Settings → Triggers lists `0 * * * *`? (That exact text is what the Worker matches to send email.) A deploy that dropped `triggers` in `wrangler.jsonc`? Cloudflare → Worker → Logs filtered to *scheduled* events |
| Cron heartbeat error | Read "Last cron error" on `/admin` Settings, fix, and watch the next hourly run clear it |
| Cron heartbeat `email_failing` | Brevo: `BREVO_API_KEY` set and valid (Settings → Integrations), account not over quota or suspended; `/admin` email log shows the `emailError` |

**Rolling back to `9a997065` or any older version** (code from before the launch summary refresh, January 2, 2027): `wrangler rollback` and a revert both leave the cron list in place for a while, and that old code runs the email job on every cron. Members could get the morning digest (10:00 UTC) and the Thursday weekend outlook (22:00 UTC) seven times.
1. Worker → Settings → Triggers: if `5,15,25,35,45,55 * * * *` is listed, delete it.
2. Wait 15 minutes for that to take effect. Don't let the wait or the rollback span 10:00 or Thursday 22:00 UTC.
3. Roll back, or merge the revert, then check that only `0 * * * *` is listed. A revert must take the extra cron out of `wrangler.jsonc` too.

To turn off only the stored summary, do step 1 and take the cron out of `wrangler.jsonc`: pages go back to building their own. To clear wrong calls, do that first, then delete the KV key `summary:all` (gone everywhere within a couple of minutes).

Note the incident in `docs/ops/incidents/` if users were affected (missed NO-GO alerts count).

## Free Cloudflare options (optional, not configured by this change)

- **Workers Logs:** add `"observability": { "enabled": true }` to `wrangler.jsonc` to keep searchable logs, including the `worker error` lines and cron invocations. The free plan includes a daily log quota. This is a deploy config change, so open it as a separate ticket.
- **Cloudflare Notifications** (Dashboard → Notifications): the account-level alerts available on the free plan vary. Health Checks and Workers error-rate alerts need a paid plan, which is why uptime runs in GitHub Actions.

## Not covered yet

- `email_failing` clears only on the next run that actually sends an email. In a quiet stretch (no NO-GO, no digest subscribers) it can stay set after Brevo is fixed; check the email log, or send yourself a test email, to confirm.

- An email for Worker request errors. Today they show on `/admin` only. A threshold alert (for example, more than N 5xx in 15 min) needs counting, which costs KV writes, or a paid Cloudflare alert. Tracked as a follow-up ticket.
- Brevo deliverability (bounces, spam placement). See the Brevo dashboard.

### When a `feed-health` issue opens
1. **"SEV1" or `site-false-go`:** the site shows GO on missing or old data. `marine-data-scientist` looks first, and the owner decides on a rollback.
2. **`probe`:** the check crashed or timed out, so nothing is being watched. Read the run log and fix the script.
3. **Any `nws-*` or `ndbc`:** run `node scripts/ontology.mjs --feed <id>` for the owner and what boaters see. Usually it's an outage at NWS or NDBC: confirm the site shows CAUTION or NO DATA, not GO, and wait.
4. **`site-*` with the NWS checks healthy:** the problem is on our side. Check the last deploy first.
