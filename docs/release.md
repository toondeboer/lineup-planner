# Releasing the apps

How Bench Logistics gets from `main` to testers' phones, where it stands, and what is parked.

_Last updated: 2026-12-11._

## Status

| Step | iOS | Android |
|---|---|---|
| EAS project linked (`@toondeboer98/bench-logistics`) | done | done (same project) |
| Development build ("Bench Log Dev") on a phone | done, iPhone | not started |
| Sharing settings in EAS (`eas env:set`, all three environments) | done | done (shared) |
| Production build uploaded | done (App Store Connect record "Bench Logistics"); latest: build 8, 1.0.0 | not started |
| Internal testing (TestFlight) | done: installed, release checklist passed; every build since goes to the internal group automatically | Play Console internal testing: not started |
| External testers (other coaches) | **parked**; texts ready below | not started |
| Store release | not started | not started |

Release checklist that passed on the iPhone (TestFlight build): home-screen label "Bench Log"; icon in
light, dark and tinted; splash and Inter font in light and dark; "Share with your coaches" visible; invite
links start with `https://lineup.toondeboer.com/join/`; squad and line-up work in airplane mode.

## Shipping a new iOS build to TestFlight

Run from the repo root on an up-to-date `main` (you need the Expo and Apple logins):

```bash
npx eas-cli@latest env:list production     # EXPO_PUBLIC_API_URL and EXPO_PUBLIC_WEB_URL must be listed
npx eas-cli@latest build --profile production --platform ios --auto-submit
```

- Build numbers go up automatically (`autoIncrement`, `appVersionSource: remote`). Raise `version` in
  `app.config.ts` for a new marketing version.
- Export compliance is answered in the build (`ios.config.usesNonExemptEncryption: false`); the app uses no
  encryption beyond HTTPS through the system. Revisit this if encryption code is ever added.
- `eas submit` named the App Store Connect app from `submit.production.ios.appName` in `eas.json`, not from
  the home-screen label. `submit.production.ios.ascAppId` (the app's Apple ID, 6843003639) lets
  `--auto-submit` and `eas submit --non-interactive` run without prompts.
- The build shows up in TestFlight 10–15 minutes after the upload. With automatic distribution on, the
  internal group gets it straight away.
- Rebuilding is only needed for native changes or to give testers a new version; JavaScript changes during
  development load from `npm run dev` in the development build.

## Parked: inviting coaches as external testers

Apple reviews the first build for external testing (usually about a day). In App Store Connect →
Bench Logistics → TestFlight:

1. **Test Information**: fill in the fields below.
2. **External Testing** → **+** → a group such as "Coaches" → add the build → **What to Test** → **Submit for
   Review**.
3. After approval, turn on **Public Link** in the group and share it (coaches install TestFlight first), or
   add coaches by email.

| Field | Value |
|---|---|
| Beta App Description | text A |
| Feedback Email | the address that should receive tester feedback |
| Privacy Policy URL | `https://lineup.toondeboer.com/privacy` |
| Marketing URL (optional) | `https://lineup.toondeboer.com` |
| Beta App Review contact | the owner's name, phone and email (only Apple sees them) |
| Sign-in required | No |
| Review notes | text B |

**A. Beta App Description**

> Bench Logistics plans fair playing time for youth football teams. Add your squad, mark who is available,
> and the app builds a line-up with substitutions so every player gets a fair share of minutes. Coaches of
> the same team can share one squad through an invite link, so everyone works from the same plan.

**B. Review notes**

> No account or sign-in is needed. Everything works offline on the device. To try sharing: Squad tab →
> "Share with your coaches" → enter a team name and your name → Create shared team. The invite link opens
> the web version at lineup.toondeboer.com, where a second coach can join. Delete the test team afterwards
> via "Delete team for everyone".

**C. What to Test** (per build)

> First test version. Please try: adding your squad, planning a match line-up, and sharing the team with
> another coach. Tell us anything that is unclear or doesn't work, using "Send Beta Feedback" in TestFlight
> or a screenshot.

The texts are in English like the app; translate them if the coaches prefer Dutch.

## Still open before a store release

The full list, with the owner's decisions first (monetization, platforms, contact address, iPad), is in
[ROADMAP.md → First App Store version](../ROADMAP.md#first-app-store-version). In short:

- **Decisions**: monetization model and prices, iOS only or Android too, the contact address, iPad on or off.
- **Must have**: in-app purchases and a paywall, privacy text and App Privacy label, the store listing and
  screenshots, translated planner errors, crash reporting, EAS Update channels, an external TestFlight round,
  device checks (WhatsApp image share, planner speed, VoiceOver), unique IDs.
- **Should have**: quick ratings for squad players, a first-run guide, invite links that open the app, the
  member key in secure storage, feedback and review prompts.

Before submitting: the Paid Apps agreement, tax and bank details in App Store Connect (only when the app sells
something), and the review notes above (text B), updated for purchases.
