<p align="center">
  <img src="docs/images/banner.webp" alt="Rope Team: the morning questions, the team on the mountain, and the analysis of one member" width="100%">
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-0b1626?logo=nextdotjs">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-1c3558?logo=react">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Neon-3fae78?logo=postgresql&logoColor=white">
  <img alt="English and Hindi" src="https://img.shields.io/badge/language-English%20%2B%20%E0%A4%B9%E0%A4%BF%E0%A4%82%E0%A4%A6%E0%A5%80-f3a93c">
</p>

# Rope Team · रोप टीम

Climbers on one rope move together. **Rope Team** is a private web app for 15 to 20 people who want to keep three habits for a whole year: **sleep on time, wake on time, and Sandhya** (a short morning ritual). Every member sees everyone's entries, and the whole team climbs one mountain from 2 January 2027 to 1 January 2028.

- **Three taps a day.** The app opens on this morning's questions. The rest opens once they are answered.
- **Everyone together.** One board, a "well done" button, a word to the team before a late night, and no ranking.
- **Honest analysis.** Averages and patterns for each member and for the team, by 7 days, month or year.
- **Made for the phone.** English and Hindi, and it can be added to the Home Screen like an app.

## A look inside

| Morning questions | The team | My analysis |
|:---:|:---:|:---:|
| <img src="docs/images/questions.webp" width="240" alt="When did you fall asleep last night? with one-tap times"> | <img src="docs/images/board.webp" width="240" alt="The 3D mountain with the team on a rope, and today's entries"> | <img src="docs/images/analysis-me.webp" width="240" alt="Average sleep on a colour scale, with goals and times"> |
| **Everyone's averages** | **Who slept how much** | **The year** |
| <img src="docs/images/analysis-team.webp" width="240" alt="A table with every member's average sleep, bedtime, wake-up and Sandhya"> | <img src="docs/images/sleep-map.webp" width="240" alt="Members by days, coloured by hours of sleep"> | <img src="docs/images/journey.webp" width="240" alt="All 365 days and the twelve monthly camps"> |

<sub>All names and numbers in the pictures are made up.</sub>

## How it works

| Topic | Rule |
|---|---|
| Goals | Each member chooses a bedtime and a wake-up time. The admin decides who has Sandhya as a goal |
| Sleep | 7 hours is the team's ideal and 6 to 8 is fine. The colour is green at 7, turns yellow and red when shorter, blue and violet when longer |
| Late nights | Asleep after midnight needs a reason. "Private" is a reason too, and then no words are stored |
| Sandhya | Red in the analysis when it was not done by 9:00 AM |
| Editing | Members fill in or change only today and yesterday. An admin can do it for any member and any day of the year so far; the team sees "Filled by admin" and the earlier values are kept in the database |
| Monthly camp | Reached when the team meets 95% of its goals and every member at least 60% |
| Exam days | A member sets them aside on the "Exam days" page. Filling is optional then, and for that member the days do not exist in any count, chart, run of days or camp. They can be added or taken back from yesterday onwards |
| Time zones | Every member's day follows the clock where they live, daylight saving included |
| Start | The first entry is the night of 1 January and the morning of 2 January 2027. Nothing earlier is shown or counted. The year has 365 days and ends on 1 January 2028 |

Each rule lives in one place in the code. The [handbook (Hindi)](docs/handbook.hi.md) says where, and why.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.9 or newer and a Postgres database. With Docker, the database is one command:

```bash
docker run -d --name rope-db -p 127.0.0.1:5432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=rope_team postgres:17
```

Copy `.env.example` to `.env.local`, then:

```bash
npm install
npm run migrate
npm run dev
```

Open http://localhost:3000.

**With sample data:** remove the `#` before `APP_NOW` in `.env.local`, run `npm run seed -- 2027-03-04`, start the app and sign in as `demo2` with `demo-pass-1`. `demo1` is the admin.

**With your own data:** set a `SETUP_TOKEN` of at least 24 characters in `.env.local`, start the app and create the first admin at `/setup`.

## Put it online (Vercel + Neon)

1. Push this repository to GitHub and import it in [Vercel](https://vercel.com/new). The first build stops because there is no database yet. That is expected.
2. In the Vercel project open **Storage**, add **Neon** and connect it. Choose the **Singapore** region, to match `vercel.json`.
3. Under **Settings → Environment Variables** add `SETUP_TOKEN`, at least 24 random characters.
4. Redeploy. The tables are created during the build.
5. Open `/setup` and create the first admin. Then delete `SETUP_TOKEN` and redeploy, which closes `/setup`.
6. On the Admin page add each member and send them their private link. Make a second admin too.

> [!IMPORTANT]
> On Vercel's free plan a **private** repository deploys only commits whose author owns the Vercel account ([docs](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)). A public repository has no such limit.

A message you can send to the members, in Hindi and English, is in [docs/member-guide.md](docs/member-guide.md).

## Look after the data

Neon's free plan can go back only 6 hours, so take your own backup once a week. Put the database's unpooled URL in `.env.local` as `DATABASE_URL`, then:

| Command | What it does |
|---|---|
| `npm run backup` | Saves the whole database to `backup-YYYY-MM-DD.json` |
| `npm run restore -- backup-2027-01-08.json` | Fills a new, empty database. Run `npm run migrate` on it first. It refuses a database that already has data |

> [!WARNING]
> A backup holds password hashes and private reasons. Git ignores these files. Do not share them.

The Admin page also has a CSV export for Excel.

## What is where

```text
src/app/          pages: board, entry, analysis (member and report), journey, settings, admin
src/components/   what the pages are made of; mountain.ts draws the 3D mountain in plain WebGL2
src/lib/          rules, dates, statistics, database queries and all texts (i18n.ts)
migrations/       database tables, applied in order
scripts/          migrate, seed, backup, and the tools that made the mountain
tests/            unit, database and browser tests
docs/             handbook, message for members, pictures, ready-made GitHub checks
```

There is no separate login service: passwords are hashed with scrypt, and sessions are kept in Postgres. Averages are never stored. They are worked out from the entries, so a corrected entry corrects every number.

## Tests

| Command | What it checks |
|---|---|
| `npm run typecheck` | Types |
| `npm test` | Rules and statistics, with every minute of sleeping against every minute of waking, and every day of the year |
| `npm run crawl` | Every page on 11 tricky dates, for 5 kinds of member, in both languages. Needs a finished `npm run build` |

The database tests run only when `DATABASE_URL` is set in the terminal and its database name contains `test`, because **they empty that database**. To let GitHub run everything on each push, browser tests included, copy [docs/ci.yml](docs/ci.yml) to `.github/workflows/ci.yml`.
