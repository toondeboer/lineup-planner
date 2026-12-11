# Roadmap

Open work for Bench Logistics, split into the first App Store version, the product after that, and technical
work. Each item has a rough **value** (H/M/L) and **effort** (S/M/L). Tick items off here as they land.

_Last reviewed: 2026-12-11._

## Where we are

A complete planner for amateur and youth football, on the web (lineup.toondeboer.com) and on iOS (TestFlight,
internal testing; build 8). Everything below is built, tested and live:

- **Squad**: players rated 0–3 for 12 positions, saved guests, a demo team, backup and restore of the squad.
- **Several teams on one phone**: the team name at the top of every tab opens Teams (switch, add, rename,
  remove, join). Each team has its own squad, match, settings and season.
- **Match**: availability, guests, goalkeepers (one, or two for a half each), temporary ratings for one match,
  and per-player limits: arrives late, leaves early, at most N minutes, on the pitch or on the bench at kick-off.
- **Team settings** (Settings → Team): match format 5 v 5 to 11 v 11, halves or quarters of 5–60 minutes,
  3–14 formations per size, like-for-like substitutions or shifts, the season start.
- **Planner** (`src/core`, pure TypeScript): the best possible plan, not a heuristic. Most equal playing time
  (rotation groups, rolling groups for big squads, whole-match players), then position fit, then fewest shifts;
  branch and bound with an exact assignment per template. Pins, bench moves, whole-match choice, "another
  equally good plan", and "Why these minutes?" explaining who plays longer and why.
- **Plan screen**: pitch with group colours, tap or drag to change the lineup (with the effect on the plan),
  substitutions per moment, bench at kick-off, minutes per player.
- **After the match**: score, scorers and assists, minutes as planned or corrected; a season of minutes owed
  that breaks ties between equally good plans; a Stats tab with a sortable table and the results.
- **Shared teams**: invite link, no accounts, background sync, admins, history of played matches; AWS backend
  (Lambda + DynamoDB in Frankfurt) within the free allowances.
- **Sharing**: lineup image plus a WhatsApp message; English and Dutch; light and dark mode.
- **Quality**: 610 unit and server tests, 18 browser smoke tests and a two-coach sharing test in CI, a
  performance budget test, ESLint with design-system rules, Vercel previews per pull request.

---

## First App Store version

The goal: a first store version that feels complete, including a way to earn money. Grouped by what has to
happen first.

### Decisions for the owner

- [ ] **Monetization model** (H). Apple requires in-app purchases for digital features in the app. Options:
  1. **Pro subscription per coach** (recommended): yearly (for example €9.99/year, about one season) with a
     free trial of a month. Free: one team with the whole planner, limits, sharing the lineup and a shared team
     with co-coaches (that's how the app spreads). Pro: several teams, the season (Stats tab, minutes owed, played
     match history) and future extras (timeline, PDF team sheet). Recurring income; needs subscription terms
     (Apple's standard EULA is fine) and "restore purchases".
  2. **One-time Pro unlock** (for example €14.99): the same split, simplest to build and to explain; no
     recurring income.
  3. **Tip jar** (pay what you want, nothing locked): least friction, least income.
  Also to decide: whether the web app stays free in full (good for word of mouth, but anyone can avoid paying
  there) or gets the free tier only; and how Pro works in a shared team (recommended: per coach, so a free
  co-coach still sees the shared squad and plans, but not the Pro screens).
- [ ] **Platforms for v1** (H). iOS only first (ready, on TestFlight), or iOS and Android together (Android has
  not been built or tested yet: a Google Play developer account, a Play Console app, testing on a phone).
- [ ] **Contact address** (H). Needed for the privacy screen, the support URL and the App Store listing.
- [ ] **iPad** (M). `supportsTablet` is on, which means iPad screenshots and an iPad check. Recommended: turn it
  off for v1 (the app still runs on iPads in iPhone mode).

### Must have

- [ ] **In-app purchases** (H / M). After the decision above: RevenueCat (`react-native-purchases`, works with
  EAS builds, not Expo Go) or `expo-iap`; products in App Store Connect; a paywall screen in English and Dutch;
  "restore purchases" in Settings; the Pro features gated in one place (`usePro()`), also on the web; the Paid
  Apps agreement, tax and bank details in App Store Connect; sandbox testing on TestFlight.
- [ ] **Privacy and legal** (H / S). The privacy screen is up to date (2026-12-11) apart from the contact
  address. Add: the contact address, what the purchase provider receives, and a terms-of-use link for
  subscriptions. The web privacy page (`/privacy`) is the privacy policy URL for the store.
- [ ] **App Privacy label** (H / S). Data linked to no one: team and player names and coach names when a team is
  shared (app functionality); purchases (if any); diagnostics (if crash reporting is added). No tracking.
- [ ] **Store listing** (H / M). Name "Bench Logistics", subtitle, description and keywords in English and Dutch,
  category Sports, age rating, support URL, screenshots (iPhone 6.9"; take them from the demo team in light
  mode), review notes (ready in [docs/release.md](docs/release.md)).
- [ ] **Translated planner errors** (H / S). The planner throws English sentences that the app shows as they are,
  so Dutch coaches see English errors. Use error codes with parameters, translated in `src/i18n`.
- [ ] **Crash reporting** (H / S). An `ErrorBoundary` in the route layouts and Sentry (or similar) for native
  crashes, so problems in the field are visible. Mention it in the privacy text.
- [ ] **EAS Update** (H / S). `expo-updates` with channels per build profile, so JavaScript fixes reach installed
  apps without a new store review.
- [ ] **External beta** (H / S). Invite a handful of coaches through TestFlight (texts ready in
  [docs/release.md](docs/release.md)) and run one feedback round before submitting.
- [ ] **Device checks** (H / S). On a real iPhone: share image and text to WhatsApp, time the planner on the
  worst cases (`scripts/bench-planner.mjs` cases in a release build), VoiceOver on the pitch, large text sizes.
- [ ] **Unique IDs** (M / S). `newId` uses `Math.random().toString(36)` (8 characters). Switch to `expo-crypto`'s
  `randomUUID` now that players and matches are synced between phones.

### Should have (makes v1 feel finished)

- [ ] **Quick ratings for squad players** (H / S). Rating 12 positions per player is the slowest part of getting
  started. Offer presets ("defender", "midfielder", "attacker", "keeper", "all-rounder") that set sensible
  ratings in one tap, then fine-tune (`quickRatings` exists for guests).
- [ ] **First-run guide** (M / S). An empty app shows the Squad tab; add a short three-step guide (add players or
  load the demo team → who's playing → the plan) that disappears once there is a plan.
- [ ] **Invite links open the app** (M / M). Universal links (`associatedDomains`) for `lineup.toondeboer.com/join/…`,
  so a coach with the app installed doesn't end up in the browser.
- [ ] **Member key in secure storage** (M / S). Keep the shared-team token in `expo-secure-store` on phones instead
  of AsyncStorage.
- [ ] **Feedback and review prompts** (M / S). "Send feedback" in Settings (mail to the contact address) and a
  store review prompt (`expo-store-review`) after a few confirmed matches.
- [ ] **Confirm before removing a player, then undo** (M / S).
- [ ] **Opponent name per match** (M / S), shown in the Stats tab's match list.

---

## After the first release

### Product

- [ ] **Time-line view** (M / M). A row per player showing their positions over the match (Gantt-style), plus a
  slider to view the pitch at any minute (`lineupAt` already supports this). A Pro candidate.
- [ ] **Printable team sheet / PDF** (L / S) for the dressing room or the referee. A Pro candidate.
- [ ] **Collect availability from players** (M / L). Share a link in the team WhatsApp; players tap "in" or "out",
  and the Match tab fills itself.
- [ ] **Club tier** (M / L). One purchase for every coach of a club or a shared team; needs purchases checked on
  the server.
- [ ] **Better warnings** (M / S). Surface "emergency" minutes per player (not only "no"). Suggest the single rating
  change that would remove a warning ("rate Bram OK at RB to fix 2 warnings").
- [ ] **Squad editing** (M / S): search and sort when the squad grows past about 20; copy players to another team.
- [ ] **Web app as an installable app that works offline** (M / S). Pitch-side reception is often poor.
- [ ] **More languages** (M / S each). Add a file in `src/i18n/` and the locale to `supportedLocales` in app.config.ts.
- [ ] **Planner extras** (L–M / S–M): arriving late *and* leaving early (a stretch in the middle), limits for
  goalkeepers, substitutions that land on quarter breaks, pinning a whole rotation group, more formations on request.
- [ ] **Background sync of teams that aren't open** (L / M). Today a shared team catches up when it's opened.
- [ ] **Backup as a share link** and a reminder to back up a team that isn't shared (L / S).

### Done (for reference)

After the match and season minutes; match history, Stats tab, goals and assists; admins and history in shared
teams; match format 5 v 5 to 11 v 11 with rolling groups; per-player limits and the kick-off choice; Settings →
Team; "Why these minutes?"; several teams per phone; Dutch; backup and restore; cloud sync and shared squads;
drag and drop on the pitch; dark mode and the design system; the exact planner running in slices.

---

## Technical roadmap

### Testing

- [ ] **Property-based tests for the planner** (H / S). `fast-check` with random squads, ratings, pins, limits and
  formations: every slot filled at every minute, minutes match the group shares, pins and limits honoured, strict
  mode never moves a teammate, a seed never makes the fit worse.
- [ ] **Component tests** (M / M). React Native Testing Library for the screens (`jest-expo` for UI only, or vitest
  with a React Native preset).
- [ ] **Wider e2e** (M / S). The flow from an empty app (add players → availability → plan), and Maestro for native
  flows once purchases exist.

### Code quality and architecture

- [ ] **Split `generate.ts`** (M / S): move the derived stats (minutes, fit, warnings) to `planStats.ts`.
- [ ] **Split the Plan screen** (M / S): `plan.tsx` into `FitSummary`, `WhyMinutes`, `WholeMatch`,
  `SubstitutionList`, `MinutesList` and `PinPicker` under `src/ui/plan/`.
- [ ] **Prettier** (L / S), run in CI next to ESLint.
- [ ] **Routing details** (L / S). New players open `/player/<random id>`, so any deep link creates a player. Use
  `/player/new`, and show "not found" for unknown IDs.
- [ ] **Saved plan snapshots** (L / M). Played matches keep minutes, not the plan they came from; keep the plan too
  if a "replay the match" view is wanted.

### Platform and delivery

- [ ] **Android** (if not in v1): development build, Play Console, internal testing, dark mode and icon check on
  an Android phone, the share intent (image plus clipboard text).
- [ ] **Accessibility** (M / S). Done: tab icons, 44 pt touch targets, contrast tested in CI, group letters next to
  the colours. Open: the pitch slots' labels on native screen readers (SVG elements, verified on web only) and font
  scaling on the pitch text.
- [ ] **CI** (L / S). Cache the Playwright browsers, run e2e only after unit tests pass, add `expo-doctor`.
- [ ] **Persistence**: builds up to 4 (no `migrate` yet) would drop a save from a newer version; only matters for
  testers going back that far.

---

## Suggested order

1. Owner decisions: monetization, platforms, contact address, iPad.
2. Translated errors, unique IDs, crash reporting, EAS Update (small, and needed whatever the decisions).
3. In-app purchases and the paywall; privacy text and label.
4. Quick ratings and the first-run guide.
5. External TestFlight beta with a few coaches; fix what they find.
6. Store listing and screenshots; submit for review.
