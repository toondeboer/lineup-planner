import type { Strings } from './en';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Dutch. Position abbreviations (GK, CB, ST…) stay as in English: they are on the pitch, in the
 * substitutions and in shared messages, and Dutch coaches and players know them from the game.
 */
export const nl: Strings = {
  locale: 'nl',
  name: 'Nederlands',

  common: {
    ok: 'OK',
    cancel: 'Annuleren',
    save: 'Bewaren',
    remove: 'Verwijderen',
    continue: 'Verder',
    privacyLink: 'Privacy: wat wordt er gedeeld',
    settings: 'Instellingen',
    list: (items) =>
      items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} en ${items[items.length - 1]}`,
  },

  screens: {
    squad: 'Selectie',
    match: 'Wedstrijd',
    plan: 'Plan',
    share: 'Delen',
    player: 'Speler',
    team: 'Team',
    join: 'Lid worden van team',
    privacy: 'Privacy',
    settings: 'Instellingen',
  },

  roles: {
    GK: 'Keeper',
    LB: 'Linksback',
    CB: 'Centrale verdediger',
    RB: 'Rechtsback',
    DM: 'Verdedigende middenvelder',
    CM: 'Centrale middenvelder',
    AM: 'Aanvallende middenvelder',
    LM: 'Linkermiddenvelder',
    RM: 'Rechtermiddenvelder',
    LW: 'Linksbuiten',
    RW: 'Rechtsbuiten',
    ST: 'Spits',
  },

  ratings: { 0: 'Nee', 1: 'Noodgeval', 2: 'Prima', 3: 'Voorkeur' },

  formations: { '442d': '4-4-2 ruit' },

  squad: {
    intro: 'Voeg je spelers toe en geef aan hoe goed ze op elke positie spelen.',
    teamButton: 'Team en uitnodigingslink',
    shareWithCoaches: 'Delen met je mede-trainers',
    lostAccess: 'Je zit niet meer in het gedeelde team. De selectie blijft als eigen kopie op deze telefoon.',
    demoActive: 'Je probeert de app met het demoteam. Verwijder het om met je eigen spelers te beginnen.',
    removeDemo: 'Demoteam verwijderen',
    empty: 'Nog geen spelers. Voeg je eerste speler toe, of probeer de app met een demoteam.',
    loadDemo: 'Demoteam laden (15 spelers)',
    addPlayer: 'Speler toevoegen',
    guests: 'Gastspelers',
    guestsEmpty: 'Spelers die af en toe meedoen. Sla ze één keer op en kies ze op het tabblad Wedstrijd als ze er zijn.',
    guestsHint: 'Kies ze op het tabblad Wedstrijd als ze er zijn.',
    addGuest: 'Gastspeler toevoegen',
    edit: (name) => `${name} bewerken`,
    demo: 'demo',
    noPositions: 'Nog geen posities',
    sync: {
      off: 'Gedeeld met je mede-trainers',
      synced: 'Gedeeld met je mede-trainers · bijgewerkt',
      saving: 'Wijzigingen opslaan…',
      offline: 'Offline · wijzigingen worden opgeslagen zodra je weer online bent',
      error: 'Sommige wijzigingen konden niet worden opgeslagen',
    },
  },

  match: {
    whoIsPlaying: 'Wie spelen er?',
    addPlayersFirst: 'Voeg eerst spelers toe op het tabblad Selectie.',
    everyone: 'Iedereen',
    nobody: 'Niemand',
    guests: 'Gastspelers',
    guestsEmpty: 'Voeg de spelers toe die af en toe meedoen. Ze worden bewaard, dus de volgende keer tik je alleen hun naam aan.',
    guestsPick: 'Tik de gastspelers aan die deze wedstrijd meedoen.',
    addGuest: 'Gastspeler toevoegen',
    tempRatings: 'Beoordelingen voor deze wedstrijd',
    tempRatingsHint: 'Ingesteld op het tabblad Plan om een open positie te vullen. Ze gelden alleen voor deze wedstrijd.',
    clearAll: 'Alles wissen',
    formation: 'Formatie',
    goalkeeper: 'Keeper',
    keepersPicked: 'Kies twee keepers die de wedstrijd delen, elk een helft.',
    keepersAuto: (names) => `Automatisch gekozen: ${names || 'nog niemand'}. Tik spelers aan om zelf te kiezen.`,
    substitutions: 'Wissels',
    swapsHint:
      'Een teamgenoot mag bij een wissel van positie veranderen als spelers daardoor langer op hun favoriete positie staan. Kies één-op-één als de invaller altijd precies de positie van de wisselspeler moet overnemen.',
    mayShift: 'Teamgenoten mogen schuiven',
    likeForLike: 'Alleen één-op-één',
    playerCount: (n) => plural(n, 'speler', 'spelers'),
    rotation: {
      wholeMatch: 'hele wedstrijd',
      needAtLeast: (min, have) => `Minstens ${min} spelers nodig (nu ${have}).`,
      tooMany: (max) => `Te veel spelers: er kunnen er maximaal ${max} rouleren.`,
      noSubstitutes: 'Geen wissels: iedereen speelt de hele wedstrijd.',
      fullMatch: (count) => `${count} hele wedstrijd`,
      groups: (count, parts) => `${count} wisselgroep${count === 1 ? '' : 'en'}: ${parts}.`,
    },
  },

  plan: {
    making: 'Plan maken…',
    updating: 'Plan bijwerken…',
    selectAtLeast: (n) => `Kies minstens 11 spelers op het tabblad Wedstrijd (nu ${n}).`,
    failed: (reason) => `Kon geen plan maken: ${reason}`,
    fullMatch: 'Hele wedstrijd',
    legend:
      'Kleuren en letters tonen de wisselgroepen; de bank laat zien wie daar begint en wanneer die erin komt. Tik op een positie om te kiezen wie daar begint.',
    whoStartsAt: (position) => `Wie begint op ${position}?`,
    backToAutomatic: 'Terug naar automatisch',
    headsUp: 'Let op',
    notRatedAsKeeper: (name) => `${name} heeft geen beoordeling als keeper`,
    anotherPlan: 'Toon een ander, even goed plan',
    onlyBest: 'Dit is het enige beste plan voor deze selectie.',
    shareLineup: 'Opstelling delen',
    resetLineup: 'Terug naar automatische opstelling',
    minutesPlayed: 'Speelminuten',
    minutes: (n) => `${n} min`,
    fit: {
      heading: 'Passende posities',
      summary: (preferred, ok, emergency, unsuited) =>
        `${preferred} voorkeur · ${ok} prima · ${emergency} noodgeval · ${unsuited} ongeschikt`,
      optimal: 'Beste plan: elke wisselvolgorde is bekeken en geen andere opstelling past beter.',
      notOptimal: 'Beste plan dat in de beschikbare tijd is gevonden. Het is misschien niet het allerbeste.',
      emergencyHint: 'Sommige minuten staan spelers op een noodpositie. Spelers voor meer posities beoordelen op het tabblad Selectie kan helpen.',
    },
    open: {
      title: (position) => `${position} is open`,
      body: (role, spells) =>
        `Niemand met een beoordeling als ${role.toLowerCase()} is vrij om daar te spelen ${spells}. Wie kan die plek in deze wedstrijd invullen?`,
      plannedHere: (rating) => `Nu hier ingepland · ${rating}`,
      thisMatch: ' (deze wedstrijd)',
      showEveryone: 'Toon iedereen',
      footer: 'De beoordeling geldt alleen voor deze wedstrijd; je kunt hem verwijderen op het tabblad Wedstrijd.',
    },
    whole: {
      heading: 'Hele wedstrijd',
      plays: (names, count) => `${names} ${count === 1 ? 'speelt' : 'spelen'} de hele wedstrijd.`,
      pick: (count) =>
        count === 1
          ? 'Tik op een speler om te kiezen wie de hele wedstrijd speelt.'
          : `Tik op spelers om te kiezen wie de hele wedstrijd spelen (${count}).`,
      equallyGood: 'Net zo goed als het beste plan:',
      others: 'Anderen (het plan kan iets minder goed worden):',
      chosen: 'Jouw keuze. Het plan is het beste plan met deze keuze.',
    },
    subs: {
      heading: 'Wissels',
      none: 'Geen wissels.',
      halfTime: (minute) => `Rust · ${minute}'`,
      comesOn: (position) => ` komt erin · ${position}`,
      goesOff: ' gaat eruit',
      goesOffFrom: (position) => ` gaat eruit · ${position}`,
      moves: (from, to) => ` schuift ${from} → ${to}`,
    },
  },

  pitch: {
    bench: 'Bank',
    offAt: (minute) => `eruit ${minute}'`,
    onAt: (minute) => `erin ${minute}'`,
    benchLabel: (names) => `Bank bij de aftrap: ${names}`,
    fullMatch: 'Speelt de hele wedstrijd',
    group: (letter) => `Groep ${letter}`,
  },

  share: {
    makeFirst: 'Maak eerst een plan.',
    startingLineup: 'Basisopstelling',
    imageTitle: (formation) => `Basisopstelling · ${formation}`,
    message: 'Bericht',
    shareBoth: 'Afbeelding en tekst delen',
    shareText: 'Alleen tekst delen',
    copyText: 'Tekst kopiëren',
    openWhatsApp: 'WhatsApp openen met de tekst',
    textCopied: 'Tekst gekopieerd.',
    imageSaved: 'Afbeelding opgeslagen. Voeg hem toe aan de chat en plak dan de tekst.',
    textCopiedPaste: 'De tekst is ook gekopieerd: plak hem in de chat bij de afbeelding.',
    hintAndroid: 'Android deelt alleen de afbeelding, dus de tekst wordt tegelijk gekopieerd: plak hem in de chat.',
    imageNotReady: 'De afbeelding is nog niet klaar',
    imageFailed: 'Kon de afbeelding niet maken',
    dialogTitle: 'Opstelling delen',
    text: {
      title: 'Opstelling',
      noSubstitutions: 'Geen wissels.',
      substitutions: 'Wissels',
      halfTime: (minute) => `Rust (${minute}')`,
      onFor: (on, off, position) => `🟢 ${on} erin voor 🔴 ${off} (${position})`,
      onAtFor: (on, position, off, offPosition) => `🟢 ${on} erin (${position}) voor 🔴 ${off} (${offPosition})`,
      shift: (name, from, to) => `↔️ ${name}: ${from} → ${to}`,
      benchAtKickOff: (names) => `Bank bij de aftrap: ${names}`,
    },
  },

  player: {
    name: 'Naam',
    playerName: 'Naam speler',
    guestName: 'Naam gastspeler',
    guest: 'Gastspeler',
    guestOn: 'Gastspelers doen af en toe mee. Ze staan apart op het tabblad Wedstrijd, zodat je ze kunt kiezen als ze er zijn.',
    guestOff: 'Zet aan voor iemand die maar af en toe meedoet.',
    positions: 'Posities',
    ratingHint: 'Voorkeur = beste positie, Prima = speelt er goed, Noodgeval = alleen als het moet, Nee = liever niet.',
    removeGuest: 'Gastspeler verwijderen',
    removePlayer: 'Uit selectie verwijderen',
  },

  team: {
    unavailable: 'Een team delen kan niet in deze versie van de app.',
    privacyWarning:
      'Iedereen met de link kan de selectie zien en bewerken, ook de beoordelingen. Deel hem alleen met trainers.',
    shareSquad: 'Deel deze selectie met je mede-trainers',
    shareSquadBody: (players) =>
      `Je ${plural(players, 'speler', 'spelers')} en de wedstrijdinstellingen gaan naar een gedeeld team. Je krijgt een link om naar de andere trainers te sturen; iedereen die hem opent kan de selectie bewerken en opstellingen maken.`,
    teamName: 'Teamnaam, bijv. JO17-1',
    yourName: 'Je naam',
    creating: 'Aanmaken…',
    create: 'Gedeeld team aanmaken',
    gotInvite: 'Een uitnodigingslink gekregen?',
    gotInviteBody: 'Open hem op deze telefoon, of plak hem hier.',
    inviteField: 'Uitnodigingslink of code',
    sharedBody: 'Gedeeld team. Wijzigingen van elke trainer worden voor iedereen opgeslagen.',
    inviteLink: 'Uitnodigingslink',
    inviteMessage: (team, app, link) => `Doe mee met ${team} in ${app} om de selectie en opstellingen te bewerken: ${link}`,
    shareLink: 'Link delen',
    copyLink: 'Link kopiëren',
    linkCopied: 'Link gekopieerd.',
    resetLink: 'Nieuwe link maken',
    resetConfirm: 'Tik nogmaals: de oude link werkt dan niet meer',
    linkReset: 'Nieuwe link gemaakt. De oude werkt niet meer; trainers die al in het team zitten blijven erin.',
    coaches: 'Trainers',
    loading: 'Laden…',
    you: (name) => `${name} (jij)`,
    lastSeen: (when) => `Laatst gezien ${when}`,
    removeConfirm: 'Verwijderen?',
    removed: (name) => `${name} is verwijderd.`,
    leave: 'Team verlaten',
    leaveConfirm: 'Tik nogmaals om te verlaten (de selectie blijft op dit apparaat)',
    deleteOpen: 'Team voor iedereen verwijderen…',
    deleteHeading: 'Team voor iedereen verwijderen',
    deleteBody: (team) =>
      `Dit verwijdert de gedeelde selectie en wedstrijd voor alle trainers. Elke trainer houdt de kopie op de eigen telefoon. Typ "${team}" om te bevestigen.`,
    deleteField: 'Teamnaam',
    delete: 'Team verwijderen',
    seen: {
      today: 'vandaag',
      yesterday: 'gisteren',
      daysAgo: (days) => `${days} dagen geleden`,
    },
  },

  join: {
    incomplete: 'Deze uitnodigingslink is niet compleet. Vraag de trainer om hem opnieuw te sturen.',
    alreadyInTeam: (team) =>
      `Deze telefoon zit al in ${team}. Wil je bij een ander team, verlaat dan eerst ${team} op het teamscherm.`,
    title: (team) => `Lid worden van ${team}`,
    body: (players, coaches) =>
      `${plural(players, 'speler', 'spelers')}, ${plural(coaches, 'trainer', 'trainers')}. Je kunt samen de selectie bewerken en opstellingen maken.`,
    replaces: (players) =>
      `De ${plural(players, 'speler', 'spelers')} op deze telefoon ${players === 1 ? 'wordt' : 'worden'} vervangen door de selectie van het team.`,
    joining: 'Lid worden…',
    join: 'Lid worden',
    checking: 'Uitnodiging controleren…',
    goToSquad: 'Naar de selectie',
  },

  errors: {
    generic: 'Er ging iets mis. Probeer het opnieuw.',
    offline: 'Kon de server niet bereiken. Controleer je verbinding en probeer het opnieuw.',
    lostAccess: 'Je zit niet meer in dit team. De selectie blijft op dit apparaat.',
    inviteNotFound: 'Deze uitnodigingslink werkt niet meer. Vraag een trainer om een nieuwe.',
    nameMismatch: 'Dat is niet de naam van het team.',
    memberNotFound: 'Die trainer heeft het team al verlaten.',
    server: 'De server had een probleem. Probeer het zo opnieuw.',
    code: (code) => `Er ging iets mis (${code}).`,
  },

  settings: {
    language: 'Taal',
    phoneSetting: (name) => `Telefooninstelling (${name})`,
    languageHint: 'De app en het opstellingsbericht dat je deelt gebruiken deze taal.',
  },

  backup: {
    heading: 'Back-up',
    intro:
      'Maak een back-up van je selectie en de beoordelingen, om ze veilig te bewaren of naar een nieuwe telefoon of browser over te zetten. Bewaar het bestand in Bestanden, iCloud Drive of een chat met jezelf.',
    save: 'Back-up maken',
    dialogTitle: 'Back-up van de selectie bewaren',
    restore: 'Back-up terugzetten',
    restoreHint: 'Spelers uit de back-up worden toegevoegd, en spelers met dezelfde naam krijgen de beoordelingen uit de back-up. Er wordt niemand verwijderd.',
    noPlayers: 'Voeg eerst spelers toe; er is nog niets om te bewaren.',
    restored: (added, updated) =>
      [added > 0 ? `${plural(added, 'speler', 'spelers')} toegevoegd` : '', updated > 0 ? `${plural(updated, 'speler', 'spelers')} bijgewerkt` : '']
        .filter(Boolean)
        .join(', ') + '.',
    unchanged: 'Je selectie is al gelijk aan deze back-up.',
    skipped: (n) => `${plural(n, 'speler', 'spelers')} in het bestand ${n === 1 ? 'kon' : 'konden'} niet worden gelezen en ${n === 1 ? 'is' : 'zijn'} overgeslagen.`,
    notBackup: 'Dat bestand is geen back-up van een selectie uit Bench Logistics.',
    newer: 'Deze back-up is gemaakt met een nieuwere versie van de app. Werk de app bij en probeer het opnieuw.',
    empty: 'Er staan geen spelers in deze back-up.',
    tooMany: (max) => `Deze back-up heeft meer dan ${max} spelers, het maximum voor een selectie.`,
    failed: 'Dat bestand kon niet worden gelezen.',
    saveFailed: 'De back-up kon niet worden bewaard.',
  },

  privacy: {
    withoutHeading: 'Zonder delen',
    without: [
      'Je selectie, beoordelingen en wedstrijdinstellingen staan alleen op deze telefoon (of in deze browser). Er wordt niets verstuurd. Als je de gegevens van de app of de sitegegevens van de browser wist, zijn ze weg.',
    ],
    sharedHeading: 'Als je een team deelt',
    shared: [
      'Het team wordt op een server bewaard, zodat de trainers er samen aan kunnen werken. Daarin staan: de teamnaam, de namen die de trainers opgeven als ze lid worden, wanneer elke trainer de app voor het laatst opende, de namen van de spelers en hun beoordelingen per positie, en de instellingen van de komende wedstrijd (wie er zijn, gastspelers, formatie, keepers).',
      'Er zijn geen accounts, e-mailadressen of wachtwoorden. Elke telefoon krijgt een geheime sleutel als hij lid wordt; de server bewaart daarvan alleen een versleutelde vorm. De server volgt je niet en houdt niet bij wat je wijzigt, alleen het huidige team.',
      'De server draait bij Amazon Web Services in Frankfurt, Duitsland, dus de gegevens blijven in de EU. Technische logboeken bevatten geen namen en worden na 14 dagen verwijderd.',
    ],
    whoHeading: 'Wie het kan zien',
    who: [
      'Iedereen die met de uitnodigingslink lid is geworden kan het hele team zien en wijzigen, ook de beoordelingen. Deel de link alleen met trainers, niet in een groep met spelers of ouders. Je kunt altijd een nieuwe link maken; de oude werkt dan niet meer.',
      'Gebruik bij jeugdteams bijvoorbeeld voornamen of bijnamen voor de spelers.',
    ],
    removingHeading: 'Verwijderen',
    removing: [
      'Op het teamscherm verwijdert "Team voor iedereen verwijderen" het team meteen van de server. Als de laatste trainer vertrekt, wordt het team ook verwijderd. Een trainer die vertrekt of wordt verwijderd, gaat van de lijst met trainers af. Elke telefoon houdt een eigen kopie van de selectie totdat je die daar verwijdert.',
    ],
    updated: 'Laatst bijgewerkt: 25 november 2026.',
  },
};
