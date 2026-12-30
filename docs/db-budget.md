# Neon free-tier budget for HariPrep

Neon's free plan gives **100 CU-hours of compute per month**. Neon bills *compute time*: the hours
the database is awake, not the number of queries. A free-plan project runs on a **0.25 CU** compute,
so 100 CU-hours is **400 hours of awake time per month**, about **13 hours a day**.

That is the whole budget. Query tuning makes each wake cheaper and shorter; only letting the
database sleep keeps it inside 100 CU-hours.

## What burned the quota in December

The Postgres pool was created without an idle timeout. One connection opened by the first request
stayed open forever, and Neon never saw an idle database, so it never suspended. Awake 24 hours a
day at 0.25 CU is **6 CU-hours a day**: 100 CU-hours gone in about 17 days, which matches the 27
December outage (quota finished after roughly 20 days).

Two smaller contributors: every cold boot re-ran the whole schema, the seed, the mock-pack sync and
the answer-key repair (hundreds of statements), and every page render queried the database even for
visitors who only look at the same public pages.

## What changed

| Change | Where | Effect |
| --- | --- | --- |
| Pool `max: 5`, `idleTimeoutMillis: 5 s`, `allowExitOnIdle` | `db.js` | Connections close seconds after the last query, so Neon can suspend |
| Pooled (`-pooler`) endpoint preferred, direct host as fallback | `db.js` | Fewer server connections per app instance |
| Schema work behind a `meta` schema version | `db.js` | A boot with the current schema runs **0** DDL statements |
| Seed, pack sync, admin, key repair behind `meta.boot` | `server.js` | One-off work runs once per code version, not on every boot |
| 13 indexes on filter/sort columns | `db.js` | Attempts, questions, tests, posts, articles, papers, sessions, reports |
| Public page cache, 10 minutes, per language | `server.js` | Repeat views of `/`, `/exams`, `/blog`, `/articles`, `/tutorial`, `/current-affairs`, `/previous-year-papers` cost **0 queries** |
| Articles flag cached 10 minutes instead of 20 seconds | `server.js` | Removes a query every 20 s per visitor |
| `/healthz` never touches the database | `server.js` | Health checks cannot wake Neon |

## Measured queries per page

Counted by wrapping `db.get/all/run/exec` around a real request (SQLite build, same code paths):

| Page | First view | Repeat view (cache hit) |
| --- | --- | --- |
| `/` (home) | 8 | 0 |
| `/exams` | 3 | 0 |
| `/blog` | 3 | 0 |
| `/articles` | 3 | 0 |
| `/current-affairs` | 2 | 0 |
| `/todo` (planner) | 2 | 2 (one is the 10-minute articles flag) |

## Monthly estimate after the fix

Assumptions after checking the Neon dashboard on 30 December 2026:

- **The free plan fixes the suspend delay at 5 minutes.** The compute settings show "Scales to zero
  after 5 minutes of inactivity — upgrade your plan to configure this setting", so a 1-minute delay
  is not available on the free tier. Every quiet gap therefore costs 5 minutes of compute.
- **The compute size is now capped at 0.25 CU** (it was 0.25-2 CU autoscaling). A burst can no
  longer multiply the bill: the ceiling is 0.25 CU per awake hour, i.e. 6 CU-hours a day if the
  database were awake around the clock.
- One visit every ~20 minutes during a 10-hour study window (30 wake windows a day), each wake
  costing the 5-minute suspend delay plus a couple of seconds of work.

| Scenario (5-minute suspend, 0.25 CU) | Awake time per day | CU-hours per month |
| --- | --- | --- |
| 30 wake windows/day | ~2.6 h | **~19** |
| 60 wake windows/day (busier day) | ~5.2 h | ~39 |
| 120 wake windows/day | ~10.4 h | ~78 |
| Continuous traffic, 10 h/day | 10 h | 75 |
| Continuous traffic, 24 h/day | 24 h | 180 (over quota) |

Before this change the same traffic cost several times more: no idle timeout meant the database
never suspended at all, and autoscaling to 2 CU could multiply an active hour by eight.

So the free tier holds as long as the database is awake **less than about 13 hours a day** in total.
With 1-minute autosuspend and normal study-hours traffic (a few hundred visitors a day spread over
the day) the estimate is **4-9 CU-hours a month**, roughly a tenth of the quota.

Hard limits to keep in mind:
- Continuous 24/7 traffic cannot fit in the free plan, however the queries are written.
- A wake costs at least the suspend delay, so raising the delay from 1 to 5 minutes multiplies idle
  wake cost by about five.
- The old failure mode (an idle connection that never closes) is what to watch for: if the quota
  starts dropping fast again, check for a held connection before tuning queries.
