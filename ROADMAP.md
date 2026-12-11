# Roadmap

Open work for Bench Logistics, split into product (what coaches get) and technical (how the code holds up).
Each item has a rough **value** (H/M/L) and **effort** (S/M/L). Tick items off here as they land.

_Last reviewed: 2026-12-10._

## Where we are

A working, tested MVP for one amateur team (5 v 5 to 11 v 11) with unlimited substitutions:

- **Squad**: players rated 0–3 for each of 12 positions, stored on the device (AsyncStorage, or localStorage on web).
- **Match setup**: availability, saved guests picked per match, 14 formations, choosing keepers
  manually or automatically, and a like-for-like / teammates-may-shift switch.
- **Planner** (`src/core`, pure TypeScript): the best possible plan, not a heuristic. Priorities: most equal
  playing time → fewest minutes at "no" → at "emergency" → minutes at "OK" against position shifts (a shift costs
  as much as 15 OK-minutes). Search: branch and bound over rotation templates, with an exact
  Hungarian assignment of players per template (`src/core/solver.ts`). Also pinned starters, "show another
  equally good plan", temporary per-match ratings for open positions, and a position-fit summary.
- **Plan screen**: pitch with group colours, a tap to pin a starter, substitutions, bench at kick-off and minutes per player.
- **Sharing**: PNG of the starting XI plus a WhatsApp-formatted message (Web Share API, native share sheet, `wa.me`).
- **Quality**: 143 unit tests on the core, a Playwright smoke test of the web build, CI (typecheck, tests, e2e)
  and a static Vercel deploy.

Since then:

- **Shared teams** are live (no accounts; invite links; AWS backend).
- **Design system**: tokens, light and dark mode, Inter, a new name (Bench Logistics) and icon; see
  [docs/design-system.md](docs/design-system.md).
- **iOS app**: on TestFlight for internal testing, checked on an iPhone. External testers are parked; Android
  hasn't started. See [docs/release.md](docs/release.md).

Still open from the README status table: image sharing on a phone, and everything on Android.

---

## Product roadmap

### Now: make match day reliable

- [x] **After the match** (H / M). The app is used before the match to plan and after it to confirm: "As planned"
  saves the minutes in one tap; "Something went differently" asks what (a substitution at another minute or not
  at all, someone leaving injured or sent off, someone who didn't play) and lets the coach correct any player.
  Deliberately **not** planned: a live match mode (clock, alerts) or re-planning during the match; the app stays a
  before-and-after tool.
- [x] **Per-player constraints** (H / M): arrives at 30', leaves at 60', at most N minutes, starts (Match tab →
  "Late, early or limited"). A limited player plays one stretch of at most a fair share and doesn't count for
  minutes owed. "Plays the whole match" was already there. Still open: arriving late *and* leaving early (a
  stretch in the middle), and limits for goalkeepers.
- [x] **Backup and restore** (H / S). Settings → Backup saves the squad as a JSON file and restores it (adds and
  updates, never removes). Still open: a share link instead of a file, and a reminder to back up a squad that
  isn't in a shared team.
- [ ] **Finish the native share device test** (M / S). iOS now shares image and text in one share sheet (fixed
  the image drawn small in the top-left corner); check it with WhatsApp on a TestFlight build. Android untested.

### Next: fairness across a season and a wider audience

- [x] **Match history and season minutes** (H / M). Played matches are saved with the score, scorers and assists
  (and shared with the team). The Stats tab has a sortable table per player (minutes, bench, owed, ratios, goals,
  assists) and the team's results; goalkeepers' minutes don't count for minutes owed. Among
  equally good plans the planner gives the extra minutes to whoever is owed most, then starts on the bench whoever
  did so least often. Saved matches can be edited (scorers, minutes) with earlier versions and admins in shared
  teams. Still open: an opponent name per match.
- [x] **Configurable match format** (H / M). Team sizes 5 v 5 to 11 v 11 with 3–4 formations each, halves or
  quarters of 5 to 60 minutes (at most 120 in all), breaks named after the quarter, and stats per full match
  instead of per 90. Squads with more than twice as many outfield players as places rotate in rolling groups
  (several rest at once, each part at least 5 minutes). Still open: substitutions that land on quarter breaks when a group's even split doesn't
  (a group of 3 in 4 × 15 swaps at 20' and 40'), and more formations on request.
- [x] **Dutch translation** (H / S–M). App, share message and errors in English and Dutch, with a language
  setting. Next: more languages (add a file in `src/i18n/` and to `supportedLocales` in app.config.ts).
- [ ] **Time-line view** (M / M). A row per player showing their positions over 90 minutes (Gantt-style), plus a
  slider to view the pitch at any minute (`lineupAt` already supports this).
- [ ] **Squad editing UX** (M / S):
  - quick-rating presets for squad players (reuse `quickRatings`) instead of 12 × 4 taps
  - confirm before removing a player, then undo
  - [x] edit a guest's ratings and promote a guest to the squad afterwards (guests are saved squad members)
  - search and sort when the squad grows past about 20
- [ ] **Better warnings** (M / S). Surface "emergency" minutes per player (not only "no"). Suggest the single rating
  change that would remove a warning ("rate Bram OK at RB to fix 2 warnings").
- [ ] **Install as an app on the web (PWA) and work offline** (M / S). Pitch-side reception is often poor, and most
  coaches will start with the Vercel URL on their phone.

### Later: teams, clubs, distribution

- [x] **Multiple teams per coach** (M / M), e.g. a coach who runs both the first team and a youth team. The team
  name at the top of every tab opens Teams: switch, add, rename, remove, join. Only the open team syncs. Still
  open: copying players from one team to another, and background sync of teams that aren't open.
- [x] **Cloud sync and shared squads** (M / L). Built without accounts: a secret invite link, member tokens,
  background sync with polling, on AWS (DynamoDB + Lambda) within the free allowances, plus an in-app privacy
  screen. See [docs/plans/shared-teams.md](docs/plans/shared-teams.md). Live since 2026-11-25 and tested on an iPhone
  against the web app. Still to do: test on Android, and add a contact address to the privacy screen before a
  wider release.
- [ ] **Collect availability from players** (M / L). Share a link in the team WhatsApp; players tap "in" or "out",
  and the match tab fills itself.
- [ ] **Printable team sheet / PDF** (L / S) for the dressing room or the referee.
- [x] **Drag and drop on the pitch** to swap starters, or a starter with a bench player (tap two players works
  too). Still open: pin a whole rotation group.
- [ ] **App Store / Play Store release** (M / M). Done: bundle ID and package name, `eas.json`, export
  compliance, iOS TestFlight (internal). Parked: external TestFlight testers (texts ready in
  [docs/release.md](docs/release.md)). Still open: Android and Play Console, store listing, screenshots, privacy
  label and EAS Update channels.
- [ ] **Business model** (to decide). Free for one team; a paid "club" tier (many teams, sync, season stats) once
  cloud sync exists.

---

## Technical roadmap

### Performance (do first; it affects every screen)

- [x] **Take plan generation off the critical render path** (H / M). `usePlan` now:
  - caches plans by input, so the Plan tab and the Share modal share one computation
  - no longer replans on an unfocused screen, so the Plan tab stays idle while the Match tab is edited
  - makes the plan in a deferred render (`useDeferredValue`) and shows "Updating the plan…" meanwhile

- [x] **Performance budget test** (M / S). `src/core/performance.test.ts` fails when a worst-case squad (11–20
  outfield players, pins, recalculate) takes more than 1 s or doesn't finish its search. Tighten the budget once
  the planner is faster.
- [x] **Make the "equal" rotation faster** (M / M). Pinning three starters with 12 outfield players went from
  ~1.1 s to ~190 ms, 12 outfield players from ~390 ms to ~80 ms, and the per-line rotation from up to 58 ms to
  up to 38 ms (Node on Apple silicon, JIT). Plan quality is unchanged: on 972 reference squads the playing
  minutes, minutes per rating level and position changes are identical; a few plans pick a different one of
  equally good arrangements. Done by:
  - reusing the strict solver's memo tables between calls instead of allocating ~100 KB per group
  - skipping the second (position-change) search when no group can change positions, e.g. two groups of 6
  - skipping candidate swaps whose cheap lower bound shows they cannot improve the plan, for groups that are
    solved exactly
- [x] **Exact planner, never blocking** (H / L). The planner now finds the optimum (branch and bound + Hungarian
  algorithm) and runs in slices from `usePlan`, so the UI stays responsive. On a laptop the worst case is
  ~200 ms. With `node --jitless scripts/bench-planner.mjs` (close to Hermes) the demo squad is ≤ ~550 ms in every
  formation, and random squads with many "no" ratings reach ~2 s.
- [ ] **Time the planner on a phone** (M / S). Run the bench cases in a dev build on a mid-range iPhone and Android
  device. If the worst cases are still slow, tighten the lower bounds for the "utility player" patterns of groups of 5
  and 6.

### Code quality and architecture

- [ ] **Lint and format** (M / S). ESLint is set up (`npm run lint`, in CI) with the design-system rules. Still
  open: add Prettier and run it in CI.
- [x] **Remove hard-coded 11-a-side**. The outfield places come from the formation (`slots` in the group
  sizing); `OUTFIELD_SLOTS = 10` is only the default.
- [ ] **Split `generate.ts`** (M / S). The search moved to `solver.ts`; `generate.ts` still holds goalkeeper choice,
  validation and plan assembly with derived stats. Move the stats to `planStats.ts` (minutes, fit, warnings).
- [ ] **Split the Plan screen** (M / S). The pitch markers are shared now (`pitchMarkers` in `src/ui/Pitch.tsx`,
  `pitch.fullTime` token). Still open: split `plan.tsx` into `FitSummary`, `SubstitutionList`, `MinutesList` and
  `PinPicker` under `src/ui/plan/`.
- [ ] **Typed planner errors** (M / S). The core throws English strings that the UI shows as they are
  (`usePlan` → `error`). Use error codes with parameters so the UI can explain them, suggest a fix, and translate them.
- [x] **Persistence migrations and validation** (H / S). `PERSIST_VERSION` with a step per version in
  `MIGRATIONS`, a repair of the loaded squad and match on every load, and saves from newer versions kept
  rather than thrown away. Builds up to 4 (no `migrate` yet) would still drop a save from a newer version.
- [ ] **Store shape for the future** (M / M). Today there is one `squad` and one `match`. Plan for
  `teams[] → squad, matches[]` (with saved plan snapshots) before building history or multiple teams.
- [ ] **IDs** (L / S). `newId` uses `Math.random().toString(36)` (8 chars). Switch to `expo-crypto`'s
  `randomUUID` before IDs are synced or shared between devices.
- [ ] **Routing details** (L / S). New players open `/player/<random id>`, so any deep link creates a player. Use
  `/player/new`, and show "not found" for unknown IDs.
- [ ] **Dependency hygiene** (L / S). On SDK 58 now, and `npx expo-doctor` passes all checks. Still open: add
  `expo-doctor` to CI.

### Testing

- [ ] **Property-based tests for the planner** (H / S). Use `fast-check` with random squads, ratings, pins and
  formations, and check these invariants:
  - every slot is filled at every minute
  - minutes match the group shares
  - pins are honoured
  - strict mode never moves a teammate
  - a seed never makes the fit worse

  These invariants are what users trust, and the search code is the riskiest part of the codebase.
- [ ] **Store tests** (M / S). Unit-test the Zustand actions (pin dedupe, `withoutPlayer`, guest save,
  migrations) without React.
- [ ] **Component tests** (M / M). Add React Native Testing Library for the screens. The project uses vitest for the
  core, so decide between `jest-expo` for UI only or vitest with a React Native preset.
- [ ] **Wider e2e** (M / S). The smoke test seeds localStorage and covers Plan and Share only. Add the flow from an
  empty app: add players → select availability → see the plan. Consider Maestro for native flows.

### Platform and delivery

- [ ] **EAS setup** (M / S). Done: `eas.json` (development, simulator, preview, production), bundle ID and
  package (`com.toondeboer.benchlogistics`, `.dev` for development builds), `expo-dev-client`. Also done: `eas init`,
  EAS environment variables, an iPhone development build and the first production build on TestFlight. Still
  open: Android builds and EAS Update channels.
- [ ] **Error reporting** (M / S). Export an `ErrorBoundary` from the route layouts and add crash reporting (e.g.
  Sentry) before a store release.
- [x] **Dark mode**. Light and dark themes follow the device setting; see `docs/design-system.md`. Checked on an
  iPhone (splash, icons in light, dark and tinted). Still to do: the same on an Android phone.
- [ ] **Accessibility** (M / S). Done: tab icons, 44 pt touch targets, contrast tested in CI, group letters next to
  the colours and a white ring on pitch markers. Still open: check that the pitch slots' labels reach native screen
  readers (they are SVG `G` elements, verified on web only) and font scaling on the pitch text.
- [ ] **CI speed** (L / S). Cache the Playwright browsers, and run the e2e job only after unit tests pass.

---

## Suggested order

1. Lint, and time the planner on a real phone (the "equal" rotation first).
2. ~~Backup and restore, plus persistence migrations~~ (done).
3. ~~After-the-match confirmation and season minutes~~ (done; no live match mode).
4. ~~Configurable match format and Dutch translation~~ (done). ~~Per-player constraints~~ (done).
5. ~~Multiple teams~~ (done) and a store release.
