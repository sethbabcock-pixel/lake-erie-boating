# Runbook: prove NO-GO alert emails send from the hourly cron (SIB-3)

Owner: devops-sre · Review: marine-data-scientist (verdicts are not touched by this check)

## What is already proven offline

`npm test` (scripts/test-billing.mjs, blocks 48 and 48b) drives the **real cron entry**,
`worker.js` `scheduled()`, with stubbed NWS storm data and a stubbed Brevo API. It asserts:

- a member with NO-GO alerts on and two NO-GO starred ports gets **exactly one** email that names both ports and carries the unsubscribe link;
- nobody else gets mail: no alert preference, `emailOptOut`, unverified address, or no starred ports;
- the next hourly run the same day sends nothing (dedupe keys `alerted:<email>:<port>:<UTC date>`, 36 h TTL), and the next day alerts again, once;
- a failed Brevo send sets no dedupe key, so the next hour retries and then dedupes;
- calm weather sends no NO-GO email, and runs outside 09–23 UTC send nothing;
- every run writes the cron heartbeat (`ops:cron`) with the alert count, and a run that throws emails the admins once.

What offline tests can't prove: that Cloudflare actually fires the cron, that the
production `BREVO_API_KEY` works, and that the mail lands in an inbox. That's the check below.

## Production check: passive, about 10 minutes of your time

No code, no verdict changes, no test data in production KV. It uses a port that is
**really** NO-GO right now, so it sends nothing that wouldn't go out anyway.

1. **Pick a time** inside the alert window: 09:00–23:00 UTC, which is about 5am–7pm ET in summer (EDT) and 4am–6pm ET in winter (EST). Finish setting up before 23:00 UTC. The 23:00 run is the last one of the day, so if you set up at 23:10 you wait until 09:00.
2. **Find a real NO-GO port.** Open shouldiboat.com and note a port that shows NO-GO. In winter there's usually one on Lake Erie. Check that it still shows NO-GO just before the top of the hour, because verdicts can flip.
3. **Set up your own account.** In `/account`, switch on **NO-GO alerts**, confirm your address is verified and not unsubscribed, and star that port. (Free accounts can star 3 ports.)
4. **Wait for the next top of the hour**, plus about 5 minutes.
5. **Check, in order:**
   - **Inbox:** one email, subject `NO-GO alert: <port> · shouldiboat.com`. Check spam too, and that the unsubscribe link is there.
   - **/admin → Settings → Cron heartbeat:** "Last run" is a few minutes ago and shows **≥ 1 NO-GO alert**.
   - **/admin email log:** an `email_run` entry for that hour with `alerts ≥ 1` and `failures: 0`.
6. **Dedupe:** after the following hour's run, confirm you got **no second email** for that port. The heartbeat for that run may still count alerts sent to other members.
7. **Clean up:** unstar the port or turn alerts off if you don't want them.

### If it fails

| Symptom | Likely cause | Where to look |
|---|---|---|
| Heartbeat "never" or stale | Cron trigger missing or not firing | Cloudflare → Workers → lake-erie-boating → Settings → Triggers (should list `0 * * * *`); see `monitoring.md` |
| Heartbeat shows the last run errored | The run threw before sending | Error text on the Settings panel; Workers Logs |
| Heartbeat ok, `alerts: 0`, the port is NO-GO on the site | Your account was skipped (pref off, unverified, opted out, port not starred) or already alerted today | `/admin` → Users → your account |
| `failures ≥ 1` | Brevo rejected the send | `/admin` email log (`emailError`); Brevo dashboard → Transactional → Logs |
| Heartbeat counts the alert, nothing in the inbox | Deliverability | Spam folder; Brevo logs show delivered, bounced or blocked |

Record the result (date, port, pass or fail) on ticket SIB-3 in `/admin#tickets`.

## Optional: a real Brevo send without touching production data

Use this when you need a send on demand and no port is NO-GO. It runs the Worker
locally against **local, empty KV**, so only your seeded test account exists.

> **Never add `--remote`** to these commands. Remote KV holds real members, and the cron would email them.

```sh
# .dev.vars (gitignored; never commit it): BREVO_API_KEY=<your key>
npx wrangler kv key put --binding USERS --local "user:you@yourdomain" \
  '{"email":"you@yourdomain","via":"google","prefs":{"alertEmails":true},"favorites":["<a port that is NO-GO now>"]}'
# The cron also pings IndexNow when it sees new content. Mark it done locally so
# a test run doesn't submit to the real engines (value = CONTENT_UPDATED in functions/seo.js):
npx wrangler kv key put --binding USERS --local "indexnow:submitted" "<CONTENT_UPDATED>"
npx wrangler dev --test-scheduled          # local KV by default
curl "http://localhost:8787/__scheduled?cron=0+*+*+*+*"
```

`__scheduled` uses the current UTC hour, so the 09:00–23:00 UTC window applies here too.
This still needs a port that is really NO-GO, because verdicts come from live NWS data.
To exercise the email path on a calm day, rely on the offline suite (`npm test`), not
on a faked verdict. Per CLAUDE.md rule 1, we don't add switches that force a verdict.
