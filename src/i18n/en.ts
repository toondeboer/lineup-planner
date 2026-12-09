import { ENGLISH_ROTATION_TEXT, ENGLISH_SHARE_TEXT, type Rating, type Role } from '../core';
import { ENGLISH_SEEN_TEXT } from '../sync/helpers';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Every text the app shows, in English. The other languages have the same shape (`Strings`), so a
 * missing translation is a type error. Texts with numbers or names are functions.
 */
export const en = {
  /** BCP 47 tag, for dates and sorting. */
  locale: 'en',
  /** The language's own name, shown in the language setting. */
  name: 'English',

  common: {
    ok: 'OK',
    cancel: 'Cancel',
    save: 'Save',
    remove: 'Remove',
    continue: 'Continue',
    privacyLink: 'Privacy: what is shared',
    settings: 'Settings',
    /** "Anna, Bo and Cas" */
    list: (items: string[]) =>
      items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`,
  },

  screens: {
    squad: 'Squad',
    match: 'Match',
    plan: 'Plan',
    share: 'Share',
    player: 'Player',
    team: 'Team',
    join: 'Join team',
    privacy: 'Privacy',
    settings: 'Settings',
    played: 'After the match',
    stats: 'Stats',
  },

  roles: {
    GK: 'Goalkeeper',
    LB: 'Left back',
    CB: 'Centre back',
    RB: 'Right back',
    DM: 'Defensive mid',
    CM: 'Central mid',
    AM: 'Attacking mid',
    LM: 'Left mid',
    RM: 'Right mid',
    LW: 'Left wing',
    RW: 'Right wing',
    ST: 'Striker',
  } as Record<Role, string>,

  ratings: { 0: 'No', 1: 'Emergency', 2: 'OK', 3: 'Preferred' } as Record<Rating, string>,

  /** Formation names that differ from the core's (by formation id). */
  formations: {} as Record<string, string>,

  squad: {
    intro: 'Add your players and rate how well they play each position.',
    teamButton: 'Team & invite link',
    shareWithCoaches: 'Share with your coaches',
    lostAccess: "You're no longer in the shared team. The squad stays on this phone as your own copy.",
    demoActive: "You're trying the app with the demo team. Remove it to start with your own players.",
    removeDemo: 'Remove demo team',
    empty: 'No players yet. Add your first player to get started, or try the app with a demo team.',
    loadDemo: 'Load demo team (15 players)',
    addPlayer: 'Add player',
    guests: 'Guests',
    guestsEmpty: 'People who play now and then. Save them once, then pick them on the Match tab when they join.',
    guestsHint: 'Pick them on the Match tab when they join.',
    addGuest: 'Add guest',
    edit: (name: string) => `Edit ${name}`,
    demo: 'demo',
    noPositions: 'No positions yet',
    sync: {
      off: 'Shared with your coaches',
      synced: 'Shared with your coaches · up to date',
      saving: 'Saving changes…',
      offline: "Offline · changes are saved when you're back online",
      error: "Some changes couldn't be saved",
    },
  },

  match: {
    whoIsPlaying: 'Who is playing?',
    addPlayersFirst: 'Add players on the Squad tab first.',
    everyone: 'Everyone',
    nobody: 'Nobody',
    guests: 'Guests',
    guestsEmpty: 'Add the people who join now and then. They are saved, so next time you only tap their name.',
    guestsPick: 'Tap the guests who join this match.',
    addGuest: 'Add guest',
    tempRatings: 'Ratings for this match',
    tempRatingsHint: 'Set on the Plan tab to fill an open position. They only count for this match.',
    clearAll: 'Clear all',
    formation: 'Formation',
    goalkeeper: 'Goalkeeper',
    keepersPicked: 'Pick two keepers to share the match, a half each.',
    keepersAuto: (names: string) => `Chosen automatically: ${names || 'nobody yet'}. Tap players to choose yourself.`,
    substitutions: 'Substitutions',
    swapsHint:
      'A teammate may shift position at a substitution when that keeps players in their preferred positions for longer. Choose like-for-like if the substitute must always take the exact position of the player going off.',
    mayShift: 'Teammates may shift',
    likeForLike: 'Like-for-like only',
    playerCount: (n: number) => plural(n, 'player', 'players'),
    rotation: ENGLISH_ROTATION_TEXT,
  },

  plan: {
    making: 'Making the plan…',
    updating: 'Updating the plan…',
    selectAtLeast: (n: number) => `Select at least 11 players on the Match tab (now ${n}).`,
    failed: (reason: string) => `Couldn't make a plan: ${reason}`,
    fullMatch: 'Full match',
    legend:
      'Colours and letters show rotation groups; the bench shows who starts there and when they come on. Tap two players to swap them, or drag one onto another. A player you move to the bench starts there.',
    whoStartsAt: (position: string) => `Who starts at ${position}?`,
    swapHint: 'Or tap another player on the pitch or the bench to swap.',
    benchSelected: (name: string) => `Tap a player on the pitch to swap ${name} in.`,
    backToAutomatic: 'Back to automatic',
    headsUp: 'Heads up',
    notRatedAsKeeper: (name: string) => `${name} is not rated as a goalkeeper`,
    anotherPlan: 'Show another equally good plan',
    onlyBest: 'This is the only best plan for this squad.',
    shareLineup: 'Share lineup',
    afterHeading: 'After the match',
    afterHint: 'Confirm who played how long, so the minutes count for the season.',
    confirmMinutes: 'Confirm the minutes',
    seasonChoice: (name: string, owed: number) => `Chosen for the season: ${name} is owed ${owed} minutes.`,
    resetLineup: 'Reset to automatic lineup',
    minutesPlayed: 'Minutes played',
    minutes: (n: number) => `${n} min`,
    fit: {
      heading: 'Position fit',
      summary: (preferred: string, ok: string, emergency: string, unsuited: string) =>
        `${preferred} preferred · ${ok} OK · ${emergency} emergency · ${unsuited} not suited`,
      optimal: 'Best plan: every rotation was checked, and no other line-up fits better.',
      notOptimal: 'Best plan found in the time available. It may not be the very best.',
      emergencyHint: 'Some minutes are in emergency positions. Rating players for more positions on the Squad tab may help.',
    },
    open: {
      title: (position: string) => `${position} is open`,
      body: (role: string, spells: string) =>
        `Nobody rated for ${role} is free to play there ${spells}. Who can cover it in this match?`,
      plannedHere: (rating: string) => `Planned here now · ${rating}`,
      thisMatch: ' (this match)',
      showEveryone: 'Show everyone',
      footer: 'The rating only counts for this match; you can remove it on the Match tab.',
    },
    whole: {
      heading: 'Whole match',
      plays: (names: string, count: number) => `${names} ${count === 1 ? 'plays' : 'play'} the whole match.`,
      pick: (count: number) =>
        count === 1
          ? 'Tap a player to choose who plays the whole match.'
          : `Tap players to choose who play the whole match (${count}).`,
      equallyGood: 'As good as the best plan:',
      others: 'Others (the plan may get a bit less good):',
      chosen: 'Your choice. The plan is the best one with this choice.',
    },
    subs: {
      heading: 'Substitutions',
      none: 'No substitutions.',
      halfTime: (minute: number) => `Half-time · ${minute}'`,
      comesOn: (position: string) => ` comes on · ${position}`,
      goesOff: ' goes off',
      goesOffFrom: (position: string) => ` goes off · ${position}`,
      moves: (from: string, to: string) => ` moves ${from} → ${to}`,
    },
  },

  pitch: {
    benchPlayer: (name: string) => `On the bench: ${name}`,
    bench: 'Bench',
    offAt: (minute: number) => `off ${minute}'`,
    onAt: (minute: number) => `on ${minute}'`,
    benchLabel: (names: string) => `Bench at kick-off: ${names}`,
    fullMatch: 'Plays the full match',
    group: (letter: string) => `Group ${letter}`,
  },

  share: {
    makeFirst: 'Make a plan first.',
    startingLineup: 'Starting lineup',
    imageTitle: (formation: string) => `Starting lineup · ${formation}`,
    message: 'Message',
    shareBoth: 'Share image and text',
    shareText: 'Share text only',
    copyText: 'Copy text',
    openWhatsApp: 'Open WhatsApp with the text',
    textCopied: 'Text copied.',
    imageSaved: 'Image saved. Add it to the chat, then paste the text.',
    textCopiedPaste: 'The text is copied too: paste it into the chat with the image.',
    hintAndroid: 'Android shares only the image, so the text is copied at the same time: paste it into the chat.',
    imageNotReady: 'The image is not ready yet',
    imageFailed: 'Could not create the image',
    dialogTitle: 'Share lineup',
    text: ENGLISH_SHARE_TEXT,
  },

  player: {
    name: 'Name',
    playerName: 'Player name',
    guestName: 'Guest name',
    guest: 'Guest',
    guestOn: 'Guests play now and then. They are listed separately on the Match tab, so you can pick them when they join.',
    guestOff: 'Turn on for someone who only plays now and then.',
    positions: 'Positions',
    ratingHint: 'Preferred = best position, OK = comfortable, Emergency = only if needed, No = avoid.',
    removeGuest: 'Remove guest',
    removePlayer: 'Remove from squad',
  },

  team: {
    unavailable: "Sharing a team isn't available in this version of the app.",
    privacyWarning: 'Anyone with the link can see and edit the squad, including the ratings. Share it with coaches only.',
    shareSquad: 'Share this squad with your coaches',
    shareSquadBody: (players: number) =>
      `Your ${plural(players, 'player', 'players')} and the match setup go to a shared team. You get a link to send to the other coaches; everyone who opens it can edit the squad and make line-ups.`,
    teamName: 'Team name, e.g. JO17-1',
    yourName: 'Your name',
    creating: 'Creating…',
    create: 'Create shared team',
    gotInvite: 'Got an invite link?',
    gotInviteBody: 'Open it on this phone, or paste it here.',
    inviteField: 'Invite link or code',
    sharedBody: 'Shared team. Changes by any coach are saved for everyone.',
    inviteLink: 'Invite link',
    inviteMessage: (team: string, app: string, link: string) =>
      `Join ${team} in ${app} to edit the squad and line-ups: ${link}`,
    shareLink: 'Share link',
    copyLink: 'Copy link',
    linkCopied: 'Link copied.',
    resetLink: 'Reset link',
    resetConfirm: 'Tap again: the old link stops working',
    linkReset: 'New link made. The old one no longer works; coaches already in the team stay.',
    coaches: 'Coaches',
    loading: 'Loading…',
    you: (name: string) => `${name} (you)`,
    lastSeen: (when: string) => `Last seen ${when}`,
    removeConfirm: 'Remove?',
    removed: (name: string) => `${name} was removed.`,
    leave: 'Leave team',
    leaveConfirm: 'Tap again to leave (the squad stays on this device)',
    deleteOpen: 'Delete team for everyone…',
    deleteHeading: 'Delete team for everyone',
    deleteBody: (team: string) =>
      `This removes the shared squad and match for all coaches. Each coach keeps the copy on their own phone. Type "${team}" to confirm.`,
    deleteField: 'Team name',
    delete: 'Delete team',
    seen: ENGLISH_SEEN_TEXT,
  },

  join: {
    incomplete: "This invite link isn't complete. Ask the coach to send it again.",
    alreadyInTeam: (team: string) =>
      `This phone is already in ${team}. To join another team, first leave ${team} on its team screen.`,
    title: (team: string) => `Join ${team}`,
    body: (players: number, coaches: number) =>
      `${plural(players, 'player', 'players')}, ${plural(coaches, 'coach', 'coaches')}. You'll be able to edit the squad and make line-ups together.`,
    replaces: (players: number) =>
      `The ${plural(players, 'player', 'players')} on this phone will be replaced by the team's squad.`,
    joining: 'Joining…',
    join: 'Join team',
    checking: 'Checking the invite…',
    goToSquad: 'Go to the squad',
  },

  errors: {
    generic: 'Something went wrong. Try again.',
    offline: "Couldn't reach the server. Check your connection and try again.",
    lostAccess: "You're no longer in this team. The squad stays on this device.",
    inviteNotFound: "This invite link doesn't work any more. Ask a coach for a new one.",
    nameMismatch: "That's not the team's name.",
    memberNotFound: 'That coach has already left the team.',
    server: 'The server had a problem. Try again in a moment.',
    code: (code: string) => `Something went wrong (${code}).`,
  },

  settings: {
    language: 'Language',
    phoneSetting: (name: string) => `Phone setting (${name})`,
    languageHint: 'The app and the lineup message you share use this language.',
  },

  played: {
    heading: 'How did the match go?',
    date: 'Played on',
    earlier: 'A day earlier',
    later: 'A day later',
    score: 'Score',
    us: 'Us',
    them: 'Them',
    notEntered: 'Not entered',
    less: (side: string) => `${side}: one goal less`,
    more: (side: string) => `${side}: one goal more`,
    goalsHeading: 'Goals',
    whoScored: (n: number) => `Who scored goal ${n}?`,
    whoAssisted: (n: number, scorer: string) => `Assist for goal ${n} (${scorer})?`,
    ownGoal: 'Own goal (opponent)',
    unknown: "Don't know",
    noAssist: 'No assist',
    goalLine: (n: number, scorer: string, assist: string | null) => `Goal ${n}: ${scorer}${assist ? ` (assist ${assist})` : ''}`,
    change: 'Change',
    minutesQuestion: 'Playing time',
    asPlanned: 'As planned',
    different: 'Something went differently',
    replaces: 'This replaces the match already saved for this day.',
    noPlan: 'There is no plan to confirm yet. Pick at least 11 players on the Match tab.',
    changesHeading: 'What went differently?',
    noChanges: 'Nothing yet. Add what went differently, or correct the minutes below.',
    addSub: 'A substitution went differently',
    addLeft: 'Someone left the pitch early',
    addAbsent: "Someone didn't play",
    whichSub: 'Which substitution?',
    subLabel: (minute: number, on: string, off: string) => `${minute}' ${on} for ${off}`,
    when: 'When did it happen?',
    never: "Didn't happen",
    atMinute: 'At minute',
    whoLeft: 'Who left the pitch? (injury, red card)',
    whoAbsent: "Who didn't play?",
    whoOn: 'Who came on?',
    whoInstead: 'Who played instead?',
    nobody: 'Nobody',
    add: 'Add',
    remove: 'Remove',
    describeSub: (minute: number, on: string, off: string, at: number | null) =>
      at === null ? `${on} didn't come on for ${off} (${minute}')` : `${on} came on for ${off} at ${at}' instead of ${minute}'`,
    describeLeft: (name: string, minute: number, by: string | null) =>
      by ? `${name} left at ${minute}', ${by} came on` : `${name} left at ${minute}', nobody came on`,
    describeAbsent: (name: string, by: string | null) => (by ? `${name} didn't play; ${by} played instead` : `${name} didn't play`),
    minutesHeading: 'Minutes',
    minutesHint: 'Correct anyone with − and +.',
    played: (n: number) => `${n} min`,
    planned: (n: number) => `plan ${n}`,
    fewer: (name: string) => `${name}: 5 minutes less`,
    extra: (name: string) => `${name}: 5 minutes more`,
    save: 'Save the match',
  },

  stats: {
    heading: 'Players',
    since: (date: string) => `Counting matches since ${date}.`,
    all: 'Counting every saved match.',
    none: 'No matches saved yet. After a match, tap "Confirm the minutes" on the Plan tab.',
    player: 'Player',
    sortBy: (column: string) => `Sort by ${column}`,
    columns: {
      matches: ['MP', 'Matches played'],
      played: ['Min', 'Minutes played'],
      bench: ['Bench', 'Minutes on the bench'],
      share: ['%', 'Share of the available minutes on the pitch'],
      perMatch: ['Min/MP', 'Minutes per match'],
      owed: ['Owed', "Minutes owed (outfield; keepers don't count)"],
      benchStarts: ['BKO', 'On the bench at kick-off'],
      keeper: ['GK', 'Minutes in goal'],
      goals: ['G', 'Goals'],
      assists: ['A', 'Assists'],
      involvement: ['G+A/MP', 'Goals and assists per match'],
    } as Record<string, [string, string]>,
    explain:
      "Owed: a fair share of the outfield minutes a player was there for, minus the minutes they played. When plans are equally good, whoever is owed most gets the extra minutes, and whoever started on the bench least often starts there.",
    record: 'Results',
    recordLine: (played: number, won: number, drawn: number, lost: number) =>
      `${plural(played, 'match', 'matches')}: ${won} won · ${drawn} drawn · ${lost} lost`,
    goalsLine: (scored: number, conceded: number) => `Goals ${scored}–${conceded}`,
    matches: 'Saved matches',
    matchLine: (players: number, score: string | undefined) => `${score ? `${score} · ` : ''}${plural(players, 'player', 'players')}`,
    delete: 'Delete',
    deleteConfirm: 'Tap again to delete',
    newSeason: 'Start a new season today',
    newSeasonConfirm: 'Tap again: earlier matches stop counting',
    countAll: 'Count every saved match again',
  },

  backup: {
    heading: 'Backup',
    intro:
      'Save a backup file of your squad and the ratings, to keep them safe or to move them to a new phone or browser. Keep the file in Files, iCloud Drive or a chat with yourself.',
    save: 'Save a backup',
    dialogTitle: 'Save the squad backup',
    restore: 'Restore from a backup',
    restoreHint: 'Players from the backup are added, and players with the same name get the ratings from the backup. Nobody is removed.',
    noPlayers: 'Add players first; there is nothing to back up yet.',
    restored: (added: number, updated: number) =>
      [added > 0 ? `${plural(added, 'player', 'players')} added` : '', updated > 0 ? `${plural(updated, 'player', 'players')} updated` : '']
        .filter(Boolean)
        .join(', ') + '.',
    unchanged: 'Your squad already matches this backup.',
    skipped: (n: number) => `${plural(n, 'player', 'players')} in the file could not be read and ${n === 1 ? 'was' : 'were'} left out.`,
    notBackup: "That file isn't a squad backup from Bench Logistics.",
    newer: 'This backup was made by a newer version of the app. Update the app and try again.',
    empty: 'This backup has no players in it.',
    tooMany: (max: number) => `This backup has more than ${max} players, the most a squad can have.`,
    failed: "Couldn't read that file.",
    saveFailed: "Couldn't save the backup.",
  },

  privacy: {
    withoutHeading: 'Without sharing',
    without: [
      "Your squad, ratings and match setup are stored only on this phone (or in this browser). Nothing is sent anywhere. Clearing the app's data or the browser's site data removes them.",
    ],
    sharedHeading: 'When you share a team',
    shared: [
      "The team is stored on a server so that its coaches can work on it together. It holds: the team name, the names you give the coaches who join, when each coach last opened the app, the players' names and position ratings, and the setup of the upcoming match (availability, guests, formation, keepers).",
      'There are no accounts, email addresses or passwords. Each phone gets a secret key when it joins; the server keeps only a scrambled form of it. The server does not track you and keeps no record of what you change, only the current team.',
      'The server runs on Amazon Web Services in Frankfurt, Germany, so the data stays in the EU. Technical logs contain no names and are deleted after 14 days.',
    ],
    whoHeading: 'Who can see it',
    who: [
      'Everyone who joined with the invite link can see and change the whole team, including the ratings. Share the link with coaches only, not in a group with players or parents. You can make a new link at any time; the old one then stops working.',
      'For youth teams, consider using first names or nicknames for the players.',
    ],
    removingHeading: 'Removing it',
    removing: [
      'On the team screen, "Delete team for everyone" removes the team from the server straight away. When the last coach leaves, the team is removed too. A coach who leaves or is removed is taken off the coaches list. Each phone keeps its own copy of the squad until you remove it there.',
    ],
    updated: 'Last updated: 25 November 2026.',
  },
};

export type Strings = typeof en;
