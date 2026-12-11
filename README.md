# Bench Logistics

Football lineup and substitution planner for amateur and youth teams with unlimited substitutions.
Goal: everyone plays roughly equal time, over the match and over the season, while respecting preferred
positions. Teams from 5 v 5 to 11 v 11, guests, players who arrive late or leave early, several teams per phone,
and teams shared between coaches. One Expo (TypeScript) codebase for web, iOS and Android; live on the web
(lineup.toondeboer.com) and on TestFlight for iOS. What's next: [ROADMAP.md](ROADMAP.md).

## Status

| Area | State |
|---|---|
| Planner: formations 5 v 5 to 11 v 11, rotation and rolling groups, exact search | done |
| Squad, match setup, guests, per-player limits, kick-off choice | done |
| Plan screen: pitch, tap and drag changes with their effect, substitutions, "Why these minutes?" | done |
| After the match, season minutes owed, Stats tab, goals and assists | done |
| Several teams per phone; Settings → Team | done |
| Shared teams (invite link, sync, admins, history; AWS backend) | live since 2026-11-25 |
| Sharing the lineup (image + WhatsApp text) | done; image to WhatsApp still to check on an iPhone, Android untested |
| English and Dutch | done |
| Design system: tokens, dark mode, Inter, app icon ([docs](docs/design-system.md)) | done (checked on iPhone; Android open) |
| Tests: 610 unit and server, 18 browser smoke tests, two-coach sharing test, all in CI | done |
| iOS app on TestFlight ([release docs](docs/release.md)) | internal testing (build 8); external testers parked |
| App Store release, monetization | open: see [ROADMAP.md](ROADMAP.md#first-app-store-version) |
| Android app | not started |

## How the rotation works

- Any team size from 5 v 5 to 11 v 11, in 2 halves or 4 quarters (Settings → Team → Match format; 11 v 11 and
  2 × 45 by default). The formation sets the team size: 11-a-side formations keep their ids (`433`), smaller
  ones start with the size (`8-331`, see `SMALL_SIDED_FORMATIONS` in `src/core/formations.ts`). The goalkeeper is
  fixed and not part of the rotation (two keepers play a half each), so in 11 v 11 10 outfield places rotate
  (4 in 5 v 5).
- The examples below are for 11 v 11 and 2 × 45; the same rules hold for every size and length. In quarters,
  substitutions at the end of a quarter are named after it ("After Q1 · 15'").
- Outfield players are bundled into groups of 3 or 4 (sometimes 2, or up to 6 for small squads).
  A group of size `g` covers `g - 1` places, so one member is always on the bench and everyone
  plays `(g - 1) / g` of the match: ½, ⅔, ¾ (or 4/5, 5/6 for small squads).
- With N outfield players and P outfield places there are N − P groups. Mixed sizes are fine (14 players =
  4+4+3+3).
- More than 2P outfield players (10 at 5 v 5 is normal in youth football): then *rolling* groups rest several
  members at once. A group of g on p places cuts the match into g equal parts; each member rests g − p parts
  in a row, and at every cut one comes on for one going off, so each plays p / g. The planner takes the
  fairest split whose rolling parts last at least 5 minutes (`MIN_ROLLING_SEGMENT`): 9 on 4 places in 2 × 20
  is 7 on 3 places plus 2 on 1 (17–18 and 20 minutes); in 2 × 25 all 9 share the 4 places. Up to
  P × (match minutes ÷ 5) outfield players. Squads up to 2P plan exactly as before.
- Substitutions happen at even fractions of the match, rounded down: groups of 4 swap at
  22', 45', 67'; groups of 3 at 30', 60'; groups of 2 at half-time; groups of 6 every 15'.

The squad is always split for the **most equal playing time** (14 players → 4+4+3+3); groups may mix
defence, midfield and attack when that fits the ratings better.

## How positions are assigned

Players carry a rating per position: 3 preferred, 2 OK, 1 emergency, 0 "no". The planner
(`generatePlan` in `src/core/generate.ts`, search in `src/core/solver.ts`) finds the **best possible plan**
for these priorities, in this order:

1. **Playing time.** The squad is split into rotation groups as described above, with substitutions only at
   the fixed windows (15', 22', 30', 45', 60', 67', 75' ...).
2. **Fewest minutes at a position rated "no".**
3. **Fewest minutes at "emergency".**
4. **Most minutes at "preferred", against position shifts.** A teammate who changes position at a
   substitution costs as much as 15 player-minutes at "OK" instead of "preferred". So a shift is made when it
   keeps players in their preferred position for longer than that. Turn shifts off with "Like-for-like only"
   in Settings → Team.

How the search works: a *template* is a split of the 10 outfield slots into rotation groups plus a rotation
pattern per group. A pattern is either like-for-like (whoever comes on takes the place of whoever goes off)
or "fixed positions plus one utility player" (the utility player covers whoever is resting). Once the
template is fixed, deciding which player gets which schedule is an assignment problem, solved exactly with
the Hungarian algorithm. Every template is covered by branch and bound: same-role slots are
interchangeable, and lower bounds come from the same assignment problem with per-position "coverage
prices", so positions nobody can play are accounted for early. The search runs like-for-like first, then
with shifts. Afterwards each group of up to 5 is re-solved with every possible arrangement, which can only
improve it. The plan is deterministic and does not depend on the order of the squad.

The search runs in slices (`planSearch` is a generator), so the app stays responsive. If it ever hits its
time limit, the best plan found so far is used and the Plan tab says so (`plan.optimal`).
`node --jitless scripts/bench-planner.mjs` times worst cases without a JIT, close to Hermes on a phone.

**Show another equally good plan** cycles through plans with exactly the same score; it can never make the
plan worse. When only one best plan exists, the Plan tab says so. Pinned starters are kept.

**Open positions.** When nobody rated for a position is free to play it at some point, the Plan tab says
which position and when. The coach can give a player a temporary "emergency" or "OK" rating for that
position, for this match only (`match.tempRatings`, shared with the team). The Match tab lists these
ratings so they can be removed.

Goalkeepers: players rated 3 for GK (at most two) are the keepers; if nobody is, the best rated
player is. Pass `goalkeeperIds` to choose explicitly.

## Manual overrides

On the Plan tab, tap two players (on the pitch or the bench) to swap them, or drag one onto another. Two
starters swap positions (both pinned); a bench player and a starter swap too, and the starter is then held on
the bench at kick-off (`match.benchIds`, a constraint in the solver like pins). The pitch drawing is SVG; the
touch areas are transparent views on top (`PitchTouch` in `src/ui/Pitch.tsx`) using `PanResponder`, so it works
on phones and in the browser, and the screen stops scrolling while a player is dragged.

While a player is selected or dragged, every position gets a ring in that player's rating colour (green
preferred, yellow OK, orange emergency) and positions they're not suited for fade. After a change, the app also
makes the best plan without the changes (`usePlan({ baseline: true })`) and compares (`src/core/impact.ts`):
Position fit says whether the plan is still as good or what got worse, with a way back. Each player the coach
moved who now starts somewhere else gets a dot: green (as good), yellow (a bit worse), orange (now at an
emergency position), red (now at a position they're not suited for). When every change matches the best plan
again, the changes are cleared. Open-position prompts are hidden while the lineup has manual changes.

`generatePlan({ ..., pinned: { ST: 'p5', CB1: 'p9' } })` forces those players to start in those
slots (pin all 11 slots to force a complete starting XI). The groups, rotation order and
substitution minutes are then recalculated around them: the players you leave out of the
starting XI become the substitutes, one per group. Pinning a slot to a keeper chooses who
starts in goal.

## Whole-match players

Rotation groups of 5 are never used: they substitute at 18', 36', 54' and 72'. With 13 outfield
players that means three groups of 4 (substitutions at 22', 45' and 67') and one player on the
pitch for the whole match. The Plan tab lists who can play the whole match in an equally good
plan; the coach can pick one of them, or anyone else (`match.fullTimeIds`), and the planner makes
the best plan around that choice.

## Late, early and limited players

On the Match tab the coach can give a player a limit for this match (`match.limits`, `src/core/limits.ts`):
arrives at 30', leaves at 60', or plays at most N minutes (fitness, back from injury). It also sets where a
player is at kick-off: the planner decides, on the pitch in any position (`match.startIds`), or on the bench
(`match.benchIds`, the same as moving them there on the Plan tab). A limited player plays **one stretch**: a late arriver comes on once and
stays on, one who leaves early starts and goes off once, and with only a maximum the planner picks whichever
gives the better lineup. They play their fair share, or less when the limit says so, never more.

In the planner a limited player is a fixed member of a rotation group whose segments are fitted around
them: the end player sits out the first segment, the start player the last, and the free members split the
rest. Two limited players can share one place (one leaves at half-time, the other arrives then). The split
search (`limitedSplits`) picks the group sizes that keep everyone else's minutes as equal as possible. Without
substitutes the limits are ignored, and the Plan tab says so. A late arriver's pin and "starts" are dropped.

Season minutes: a limited player's match doesn't count for minutes owed (`PlayedMinutes.limited`); the
others' fair shares are worked out without them, as for goalkeepers.

## After the match and season minutes

After a match, **Plan → Confirm the minutes** (`src/app/played.tsx`) records the score (− and +), then for each of
our goals who scored (a player, an own goal by the opponent, or don't know) and who assisted, one question at a
time. Then the playing time: "As planned", or a few prompts for what went differently (a substitution at another minute or not at all,
someone who left injured or was sent off and who came on, someone who didn't play). The changes are applied per
minute (`playedMinutes` in `src/core/season.ts`), and every player can be corrected by 5 minutes at a time.
Saving clears what was only for that match (forced starters, the whole-match choice, temporary ratings, limits).

**Minutes owed** are about outfield time: the match's goalkeepers (`keeper` in the record) are left out. A
player's fair share is their available minutes (pitch + bench, not after leaving injured) × the outfield minutes
on the pitch ÷ every outfield player's available minutes. With 13 outfield players there all match that is
10 × 90 / 13 ≈ 69.2. Owed = fair share − minutes played, summed over the season (from `match.seasonStart`); the
balances always add up to 0.

The **Stats** tab (`src/app/(tabs)/stats.tsx`) shows the results (won, drawn, lost, goals) and a table per player
that sorts by any column (tap a header; again to reverse): matches, minutes, bench minutes, minutes owed, % of
available minutes on the pitch, minutes per match, bench starts, minutes in goal, goals, assists, and goals,
assists and both per match and per full match on the pitch (`src/core/stats.ts`: a player's minutes divided by
each match's length, added up, so it means per 90 minutes in 2 × 45 and per 60 in 4 × 15). Columns are as wide as their
header, so no label is cut off. **Start a new season** (Settings → Team → Season, admins only in a shared team)
moves the start to today; earlier matches are kept but stop counting.

**Why these minutes?** (Plan tab, `src/core/explain.ts`) appears when players don't all play about as long. It
gives the shares (14 outfield players on 10 places: 8 play 67–68', 6 play 60') and, per longer player, why:
the coach chose the whole match; *needed in their position* (the solver keeps them off the longer tracks and
solves again, and every equally good template gets worse: `shortOptions`); owed minutes this season; or
equally good either way. Players with a limit are listed with their limit.

**Settings → Team** (`src/ui/TeamSettings.tsx`) holds what rarely changes: match format, formation,
substitutions and the season. They are match fields, so a shared team shares them. The Match tab shows them in
one line with a button to change them, and keeps what changes every week.

**In the planner** (`season` in `LineupInput`) the season only breaks ties: among the plans with the best fit, it
picks the assignment that gives the most minutes to whoever is owed most, then the one that puts those who
started on the bench least often on the bench at kick-off. Each rule is an assignment solve restricted to the
pairs that keep the previous rules optimal (tight pairs under the dual values), so it is exact and never makes
the plan worse.

In a shared team, played matches sync like players (`PUT`/`DELETE /played/<id>`, one `PLAYED#<id>` item each)
and the season start with the match.

## Several teams on one phone

The open team's name is at the top of every tab; tapping it opens **Teams** (`src/app/teams.tsx`): open another
team, add one (empty or with the demo players), rename the open one (the name on this phone only), remove it,
or join a shared team with an invite link. Each team has its own squad, match, team settings and season; the
language and backups are per phone. At most `MAX_TEAMS` (10).

The open team lives at the top of the store (`squad`, `match`, `played`, `team`, `sync`), so every screen, the
planner and the sync engine see one team. The others are `otherTeams` (`TeamSlot`, `src/state/persisted.ts`), and
switching swaps one in and the open one out, unsaved shared changes included. Only the open team syncs: a
change made offline stays with its team and is sent when that team is open again. The engine ignores answers
for a team that is no longer open (no version or access change for the wrong team). Joining with a link adds a
new team unless the open one is still empty; leaving a shared team keeps its squad under the team's name.

## Sharing

The Plan tab has a **Share lineup** button. The share screen renders the starting XI as a PNG
(via `react-native-svg`'s `toDataURL`) and builds a WhatsApp message with the substitutions and
their minutes (`formatShareMessage` in `src/core/format.ts`).

- Web on a phone: image and text are shared together through the Web Share API when the browser
  supports sharing files. On desktop the PNG is downloaded and the text can be copied or opened
  in WhatsApp via a `wa.me` link.
- iOS: one **Share image and text** sends the PNG and the message to the share sheet together.
  The PNG is made at the pitch's on-screen size in device pixels: passing a size to `toDataURL`
  on iOS/Android draws the pitch into the corner of a larger empty image.
- Android: the share intent carries the image only, so the message is copied to the clipboard at
  the same time, to paste into the chat.

## Languages

English and Dutch. Texts live in `src/i18n/` (`en.ts` is the source; `nl.ts` must have the same
shape, which the type checker and `strings.test.ts` enforce). By default the app follows the phone's
language; **Settings** (gear in the tab headers) can pick one, stored on the device only. Position
abbreviations (GK, CB, ST…) stay English in every language. Core functions that make text
(`formatShareMessage`, `describeRotation`) take the words as a parameter, English by default.

## Backups and saved data

**Settings → Backup** saves the squad (players, ratings, guests) as a JSON file: through the share sheet
on a phone, as a download in a browser. **Restore from a backup** reads such a file back: players are
added, a player with the same id or name gets the backup's ratings, and nobody is removed, so it is safe
in a shared team too. The file never holds the shared-team membership. Format and checks:
`src/core/backup.ts`; picking and saving files: `src/share/backupFile.ts` (expo-file-system's picker, no
extra native module).

The app's own save (AsyncStorage, key `lineup-planner`) is repaired on every load (`src/core/sanitize.ts`):
damaged players are dropped and damaged match fields reset, instead of crashing the app or being sent to
the shared team. When the saved shape changes, raise `PERSIST_VERSION` in `src/state/persisted.ts` and add
a step to `MIGRATIONS`. A save from a newer version (after going back to an older build) is kept rather
than thrown away.

## Deploying the web app (Vercel)

`vercel.json` is set up for a static deploy: it builds with `npx expo export --platform web --clear`,
serves `dist/`, and rewrites unknown paths to `index.html` so refreshing `/plan` and invite links
(`/join/<code>`) work. `--clear` matters: Metro's cache can keep an `EXPO_PUBLIC_` value from an earlier build.

1. In Vercel choose **Add New > Project** and import this GitHub repository (free Hobby plan).
2. Keep the detected settings (they come from `vercel.json`) and deploy.
3. Every push gets a preview URL; the default branch becomes the production URL.

Or from a terminal: `npx vercel` (preview) / `npx vercel --prod`.

Squad data is stored in the browser's local storage, so each browser starts with an empty squad, unless
the coach joins a shared team (below).

## Shared teams

Coaches can share their squad: **Share with your coaches** on the Squad tab creates a team and an invite link
(`/join/<code>`). Everyone who joins can edit the players, ratings and the upcoming match. There are no
accounts: each phone gets a secret member token when it joins. Edits are saved in the background (offline
edits are kept and saved later) and other coaches' changes arrive within about 15 seconds. The in-app Privacy
screen explains what is stored. Design and decisions: [docs/plans/shared-teams.md](docs/plans/shared-teams.md).

- `server/`: the API, one Lambda function behind a function URL, on one DynamoDB table in eu-central-1, sized
  to stay within the AWS free allowances. Infrastructure: [infra/template.yaml](infra/template.yaml) (AWS SAM).
- `src/sync/`: the app side: API client, the sync engine (`engine.ts`, pure and tested in Node) and its hook.
- Builds without `EXPO_PUBLIC_API_URL` are local-only and hide sharing.

**Admins and history.** The coach who shares the team is its admin (a team from before admins has its
longest-standing coach as admin, see `adminIds` in `src/core/sharing.ts`). Only admins may delete a saved
match, change the season start, remove another coach, make someone admin (never the last one) or delete the
team; the server enforces it (`403 admin_only`) and the app hides those actions for others. Every coach can save
and edit matches and leave. When no admin has used the app for 30 days, any coach can become admin (a lost
phone). Each save of a played match records who and when, and keeps the version it replaces (the last 20);
deleted matches stay restorable for 60 days. That history lives in its own partition (`HISTORY#<team id>`), so
polling the team never reads it; the app loads it on demand (edit a match → earlier versions; Stats → recently
deleted). Restoring is saving that version again.

### Deploy

Needs the AWS CLI and the SAM CLI, signed in as an IAM Identity Center or IAM user (not the root user).

1. Check that no other DynamoDB tables in eu-central-1 use **provisioned** capacity: the free 25 read and
   25 write units are shared by all provisioned tables in a region, and this table takes 5 + 5.
   On-demand tables don't count. `aws dynamodb list-tables --region eu-central-1`
2. Check the account's Lambda concurrency in eu-central-1:
   `aws lambda get-account-settings --region eu-central-1 --query AccountLimit`. If it is 10 (common on
   newer accounts), request the default of 1000 in the Service Quotas console (Lambda, "Concurrent
   executions", eu-central-1; free). Until then deploy with `ReservedConcurrency=0`; afterwards redeploy with
   `ReservedConcurrency=5`, which caps the API and keeps a flood of requests from starving other functions.
3. Build and deploy (the first time with `--guided`, which saves the answers to `infra/samconfig.toml`, gitignored):

   ```bash
   npm --prefix server ci
   npm --prefix server run build
   sam deploy --guided --template-file infra/template.yaml --stack-name lineup-planner \
     --region eu-central-1 --capabilities CAPABILITY_IAM --resolve-s3 --tags app=lineup-planner
   ```

   Parameters: `AlertEmail`, `AlertAmountUsd` (default 1), `AllowedOrigins` (the Vercel URL plus
   `http://localhost:8081`, comma separated), `ReservedConcurrency` (see step 2) and `CreateCostAlert`.
4. Cost alert: the budget only counts resources tagged `app=lineup-planner`. Activate `app` once under
   Billing > Cost allocation tags (it shows up there about a day after the first deploy).
5. Check the live API (creates two test teams and deletes them again):
   `API_URL=<ApiUrl output> ORIGIN=<Vercel URL> node server/scripts/smoke.mjs`
6. Put the `ApiUrl` output in `EXPO_PUBLIC_API_URL`, in a local `.env` and in Vercel's environment variables
   (Expo builds it into the bundle, so Vercel needs it at build time). Without it the app stays local-only
   and hides sharing. For the iOS and Android apps, also set `EXPO_PUBLIC_WEB_URL` to the Vercel URL, so
   invite links they share open in a browser; on the web the site's own address is used.

Later deploys: `npm --prefix server run build && cd infra && sam deploy` (reads `infra/samconfig.toml`, which
sits next to the template). To change one parameter, pass **all** of them in `--parameter-overrides`: the flag
replaces the saved list, and parameters left out fall back to their defaults (`AllowedOrigins` would become
localhost only). The table has deletion protection and is kept if the stack is deleted.

### Local API

```bash
npm --prefix server run dev                     # API on http://localhost:3001, in memory
docker run --rm -p 8000:8000 amazon/dynamodb-local
DYNAMODB_ENDPOINT=http://localhost:8000 npm --prefix server run dev            # ... on DynamoDB Local
TEST_REPO=dynamodb DYNAMODB_ENDPOINT=http://localhost:8000 npx vitest run server  # API tests on DynamoDB Local
```

## Development

```bash
npm install
npm --prefix server install   # the shared-teams server (needed for the typecheck)
npm test            # unit tests for the core module and the server (vitest)
npm run typecheck
npm run lint        # ESLint, including the design-system rules (no raw colours or font sizes in screens)
npm run e2e         # export the web build and run the Playwright smoke test (needs Chromium)
npm run e2e:sharing # two coaches sharing a team in the browser, against the local API
npm run web         # start the Expo dev server for web (also: npm run ios / android)
npm run dev         # start the dev server for a development build (APP_VARIANT=development)
npm run icons       # regenerate the app icon, splash and favicon from the design tokens
```

The planning logic lives in `src/core` and is pure TypeScript with no React or Expo imports.
All styling comes from the design tokens in `src/design`; see [docs/design-system.md](docs/design-system.md).

### Names and identifiers

| What | Value | Where |
|---|---|---|
| Full name (stores, browser tab, in-app copy) | Bench Logistics | `APP_NAME` in `src/config/app.ts`, `NAME` in `app.config.ts` |
| Label under the home-screen icon | Bench Log | `APP_LABEL`, `LABEL` |
| iOS bundle ID / Android package | `com.toondeboer.benchlogistics` (development builds: `….dev`) | `APP_ID` in `app.config.ts` |

The bundle ID and package are permanent once the app is in a store. A unit test keeps `app.config.ts` and
`src/config/app.ts` in sync. The URL scheme, storage key, AWS resources and npm package names stay
`lineup-planner`: changing them would break invite links, lose saved squads or replace the live database.

### Development builds (EAS)

Expo Go can't show the app's own icon or splash screen; a development build can. The profiles are in `eas.json`:

| Profile | Builds | Installs on |
|---|---|---|
| `development` | Debug app with the dev client, bundle ID `….dev`, label "Bench Log Dev" | Registered iPhones (paid Apple Developer account) and any Android phone (APK) |
| `development-simulator` | Same, for the iOS Simulator | This Mac's iOS Simulator |
| `preview` | Release app, internal distribution | Registered iPhones, Android phones |
| `production` | Store build; build numbers are kept by EAS (`appVersionSource: remote`) | App Store / Play Store |

First time (needs your Expo account; run these yourself):

```bash
npx eas-cli@latest login
npx eas-cli@latest init        # creates the EAS project; app.config.ts is dynamic, so if it asks,
                               # add the printed id as extra: { eas: { projectId: '…' } } in app.config.ts
npx eas-cli@latest device:create   # iOS only: register your iPhone (open the link on the phone)
```

Then build and run:

```bash
npx eas-cli@latest build --profile development --platform ios       # or --platform android
npm run dev   # start the dev server, then open the installed "Bench Log Dev" app
```

Rebuild only after a native change (new native package, app config, SDK upgrade); JavaScript changes load
from the dev server.

Sharing settings: each profile names its EAS environment (`development`, `preview`, `production`).
`npm run dev` reads `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL` from your local `.env`; preview and
production builds embed the JavaScript, so they read both from that EAS environment instead. Set them once
(the values end up in the app, so plaintext is right):

```bash
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value <ApiUrl> --visibility plaintext \
  --environment production --environment preview --environment development
npx eas-cli@latest env:set --name EXPO_PUBLIC_WEB_URL --value <web app URL> --visibility plaintext \
  --environment production --environment preview --environment development
npx eas-cli@latest env:list production   # check
```

Without them a build is local-only and hides sharing.

Shipping to TestFlight, the release status and the parked external-tester texts are in
[docs/release.md](docs/release.md).
