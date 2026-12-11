// Smoke test of the exported web app: plan, override a starter, share image download.
// Run with `npm run e2e` (exports the web build first).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const root = path.resolve('dist');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
let server, browser, base;

before(async () => {
  server = http.createServer((req, res) => {
    let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, 'index.html');
    res.setHeader('content-type', types[path.extname(p)] ?? 'application/octet-stream');
    res.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROMIUM_PATH });
});

after(async () => {
  await browser?.close();
  server?.close();
});

const names = ['Jan', 'Piet', 'Klaas', 'Henk', 'Sven', 'Tim', 'Rob', 'Bram', 'Daan', 'Luuk', 'Joost', 'Mees', 'Noud', 'Stijn'];
const roles = ['LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'LW', 'ST', 'RW', 'CB', 'CM', 'LB', 'ST'];
const squad = [
  { id: 'gk', name: 'Gerrit', ratings: { GK: 3 } },
  ...names.map((name, i) => ({ id: `p${i}`, name, ratings: { [roles[i]]: 3 } })),
];
const saved = {
  state: {
    squad,
    match: { availableIds: squad.map((p) => p.id), guests: [], formationId: '433', goalkeeperIds: [], pinned: {} },
  },
  version: 1,
};

async function open(route, state = saved) {
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/`);
  await page.evaluate((s) => localStorage.setItem('lineup-planner', JSON.stringify(s)), state);
  await page.goto(`${base}${route}`);
  return { page, errors };
}

test('plan shows 11 starters, the bench and substitutions per moment', async () => {
  const { page, errors } = await open('/plan');
  await page.waitForSelector('[aria-label^="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 11);
  // 14 outfield players: four start on the bench
  const bench = await page.locator('[aria-label^="Bench at kick-off: "]').getAttribute('aria-label');
  assert.equal(bench.split(': ')[1].split(', ').length, 4);
  assert.ok(await page.getByText('Substitutions').count());
  assert.ok(await page.getByText('Half-time · 45\'').count());
  assert.equal(await page.getByText(/ comes on · /).count(), await page.getByText(/ goes off/).count());
  assert.ok((await page.getByText(/ comes on · /).count()) >= 4);
  // 14 outfield players on 10 places don't split evenly: the plan says who plays longer and why
  await page.getByText('Why these minutes?').waitFor();
  await page.getByText(/^14 outfield players on 10 places: /).waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('shows position fit and another equally good plan', async () => {
  const { page, errors } = await open('/plan');
  await page.getByText('Position fit').waitFor();
  await page.getByText(/^Best plan/).waitFor();
  const another = page.getByRole('button', { name: 'Show another equally good plan' });
  if (await another.count()) {
    await another.click();
    await page.getByText('Position fit').waitFor();
  } else {
    await page.getByText('This is the only best plan for this squad.').waitFor();
  }
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 11);
  assert.deepEqual(errors, []);
  await page.close();
});

test('an open position can be covered with a rating for this match', async () => {
  // nobody is rated for LW
  const noWinger = squad.map((p) => (p.ratings.LW ? { ...p, ratings: { RW: 3 } } : p));
  const { page, errors } = await open('/plan', { ...saved, state: { ...saved.state, squad: noWinger } });
  await page.getByText('LW is open').waitFor();
  await page.getByText('Planned here now · No').first().waitFor();
  await page.getByRole('button', { name: 'OK', exact: true }).first().click();
  await page.getByRole('tab', { name: 'Match' }).click();
  await page.getByText('Ratings for this match').waitFor();
  await page.getByText(/· Left wing: OK$/).waitFor();
  // the plan is made again with it
  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.getByText('Position fit').waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('a guest is saved apart from the squad and picked per match', async () => {
  const { page, errors } = await open('/match');
  await page.getByText('Guests').first().waitFor();
  await page.getByRole('button', { name: 'Add guest' }).click();
  await page.getByLabel('Guest name').fill('Gast');
  await page.getByRole('button', { name: 'Save' }).click();
  // picked for this match straight away; tapping the chip takes the guest out again
  await page.getByText('16 players').waitFor();
  await page.getByRole('button', { name: 'Gast', exact: true }).first().click();
  await page.getByText('15 players').waitFor();
  await page.getByRole('tab', { name: 'Squad' }).click();
  await page.getByRole('button', { name: 'Edit Gast' }).waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('forcing a starter recalculates the plan', async () => {
  const { page } = await open('/plan');
  await page.click('[aria-label^="Slot ST"]');
  await page.getByRole('button', { name: 'Tim', exact: true }).click();
  // wait for the comparison with the best plan, which adds a legend and moves the buttons down
  await page.getByText(/^Your changes /).waitFor();
  await page.getByRole('button', { name: 'Reset to automatic lineup' }).waitFor();
  await page.getByRole('button', { name: 'Reset to automatic lineup' }).click();
  assert.equal(await page.getByRole('button', { name: 'Reset to automatic lineup' }).count(), 0);
  await page.close();
});

test('share downloads a lineup image', async () => {
  const { page } = await open('/share');
  await page.waitForSelector('[aria-label^="Slot GK"]');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByRole('button', { name: 'Share image and text' }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'lineup.png');
  const file = await download.path();
  assert.deepEqual([...fs.readFileSync(file).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  await page.close();
});

test('an empty squad can load the demo team, plan with it and remove it', async () => {
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/`);
  await page.getByRole('button', { name: 'Load demo team (15 players)' }).click();
  await page.getByRole('button', { name: 'Edit Sam' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Edit / }).count(), 15);
  // the button only shows for an empty squad
  assert.equal(await page.getByRole('button', { name: 'Load demo team (15 players)' }).count(), 0);
  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.waitForSelector('[aria-label^="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 11);

  await page.getByRole('tab', { name: 'Squad' }).click();
  await page.getByRole('button', { name: 'Remove demo team' }).click();
  await page.getByRole('button', { name: 'Load demo team (15 players)' }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Edit / }).count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('the language setting switches the app to Dutch and back', async () => {
  const { page, errors } = await open('/plan');
  await page.waitForSelector('[aria-label^="Slot GK"]');
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.getByRole('button', { name: 'Nederlands', exact: true }).click();
  await page.getByRole('heading', { name: 'Taal' }).waitFor();
  // the choice is kept after a reload
  await page.reload();
  await page.getByRole('heading', { name: 'Taal' }).waitFor();
  await page.goto(`${base}/plan`);
  await page.getByRole('tab', { name: 'Selectie' }).waitFor();
  await page.getByText('Wissels').first().waitFor();
  await page.getByRole('button', { name: 'Opstelling delen' }).click();
  await page.getByRole('button', { name: 'Afbeelding en tekst delen' }).waitFor();
  assert.ok(await page.getByText(/⚽ \*Opstelling\*/).count());

  await page.goto(`${base}/settings`);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('heading', { name: 'Language' }).waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('14 players: substitutions at 22, 45 and 67, and the coach picks who plays the whole match', async () => {
  const fourteen = { ...saved, state: { ...saved.state, squad: squad.slice(0, 14), match: { ...saved.state.match, availableIds: squad.slice(0, 14).map((p) => p.id) } } };
  const { page, errors } = await open('/plan', fourteen);
  await page.getByRole('heading', { name: 'Whole match' }).waitFor();
  assert.equal(await page.getByText(/^18'$/).count(), 0);
  await page.getByText("22'").first().waitFor();
  const before = await page.getByText(/plays the whole match\.$/).first().textContent();
  // the whole-match card comes after any open-position cards
  await page.getByRole('button', { name: 'Show everyone' }).last().click();
  // pick someone who is not playing the whole match now
  const other = names.slice(0, 13).find((n) => !before.startsWith(`${n} `));
  await page.getByRole('button', { name: other, exact: true }).last().click();
  await page.getByText(`${other} plays the whole match.`).first().waitFor();
  await page.getByRole('button', { name: 'Back to automatic' }).click();
  await page.getByText(before).first().waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('a squad backup can be saved and restored on an empty app', async () => {
  const { page, errors } = await open('/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByRole('button', { name: 'Save a backup' }).click(),
  ]);
  assert.match(download.suggestedFilename(), /^bench-logistics-squad-\d{4}-\d{2}-\d{2}\.json$/);
  // read it now: Playwright deletes downloads when the page closes
  const json = fs.readFileSync(await download.path());
  const backup = JSON.parse(json.toString('utf8'));
  assert.equal(backup.squad.length, squad.length);
  assert.equal(JSON.stringify(backup).includes('token'), false);
  await page.close();

  const empty = await open('/settings', { state: { squad: [], match: saved.state.match }, version: 1 });
  const [chooser] = await Promise.all([
    empty.page.waitForEvent('filechooser'),
    empty.page.getByRole('button', { name: 'Restore from a backup' }).click(),
  ]);
  await chooser.setFiles({ name: download.suggestedFilename(), mimeType: 'application/json', buffer: json });
  await empty.page.getByText(`${squad.length} players added.`).waitFor();
  await empty.page.goto(`${base}/`);
  await empty.page.getByText('Gerrit').first().waitFor();
  assert.deepEqual([...errors, ...empty.errors], []);
  await empty.page.close();
});

test('a damaged save still opens with the usable players', async () => {
  const damaged = {
    state: { squad: [...squad, { name: 'no id' }, 'junk'], match: { ...saved.state.match, formationId: 'gone', seed: 'x' } },
    version: 1,
  };
  const { page, errors } = await open('/plan', damaged);
  await page.waitForSelector('[aria-label^="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 11);
  assert.deepEqual(errors, []);
  await page.close();
});

test('after the match: score, scorers, minutes, and the Stats tab', async () => {
  const fourteen = { ...saved, state: { ...saved.state, squad: squad.slice(0, 14), match: { ...saved.state.match, availableIds: squad.slice(0, 14).map((p) => p.id) } } };
  const { page, errors } = await open('/plan', fourteen);
  await page.waitForSelector('[aria-label^="Slot GK"]');
  await page.getByRole('button', { name: 'Confirm the minutes' }).click();
  await page.getByText('How did the match go?').waitFor();
  // 2-1: who scored and who assisted, one question at a time
  await page.getByRole('button', { name: 'Us: one goal more' }).click();
  await page.getByRole('button', { name: 'Us: one goal more' }).click();
  await page.getByRole('button', { name: 'Them: one goal more' }).click();
  await page.getByText('Who scored goal 1?').waitFor();
  await page.getByRole('button', { name: 'Jan', exact: true }).click();
  await page.getByText('Assist for goal 1 (Jan)?').waitFor();
  await page.getByRole('button', { name: 'Piet', exact: true }).click();
  await page.getByText('Who scored goal 2?').waitFor();
  await page.getByRole('button', { name: 'Own goal (opponent)' }).click();
  await page.getByText('Goal 1: Jan (assist Piet)').waitFor();
  await page.getByText('Goal 2: Own goal (opponent)').waitFor();
  await page.getByRole('button', { name: 'Save the match' }).click();

  await page.getByRole('tab', { name: 'Stats' }).click();
  await page.getByText('Saved matches').waitFor();
  await page.getByText('1 match: 1 won · 0 drawn · 0 lost').waitFor();
  await page.getByText('2–1 · 14 players').waitFor();
  // keepers don't count: 900 outfield minutes over 13 players, 69.2 each. The whole-match player
  // played 90 (-21), the others 67 or 68 (+1 or +2), the keeper 0
  assert.equal(await page.getByText('-21', { exact: true }).count(), 1);
  assert.equal(await page.getByText(/^\+[12]$/).count(), 12);
  // every column header is readable in full: nothing cut off
  const clipped = await page.$$eval('[aria-label^="Sort by "]', (headers) =>
    headers.filter((h) => [...h.querySelectorAll('div')].some((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)).map((h) => h.textContent),
  );
  assert.deepEqual(clipped, []);
  assert.equal(await page.locator('[aria-label^="Sort by "]').count(), 17);
  // sort by goals: Jan first
  await page.getByRole('button', { name: 'Sort by Goals', exact: true }).click();
  const firstName = await page.locator('text=Jan').first().boundingBox();
  const gerrit = await page.locator('text=Gerrit').first().boundingBox();
  assert.ok(firstName.y < gerrit.y);

  // a goal saved without its scorer can be filled in later
  await page.getByText('Saved matches').waitFor();
  await page.goto(`${base}/played`);
  await page.getByText('This replaces the match already saved for this day.').waitFor();
  await page.getByRole('button', { name: 'Us: one goal more' }).click();
  await page.getByRole('button', { name: 'Them: one goal more' }).click();
  await page.getByRole('button', { name: "Don't know" }).click();
  await page.getByRole('button', { name: 'Save the match' }).click();
  await page.goto(`${base}/stats`);
  await page.getByText('1 goal without a scorer').waitFor();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByText('Who scored goal 1?').waitFor();
  await page.getByRole('button', { name: 'Piet', exact: true }).click();
  await page.getByRole('button', { name: 'No assist' }).click();
  await page.getByText('Goal 1: Piet').waitFor();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('1–1 · 14 players').waitFor();
  assert.equal(await page.getByText('1 goal without a scorer').count(), 0);

  // the same day again, now with an injury: it replaces the saved match
  await page.goto(`${base}/played`);
  await page.getByText('This replaces the match already saved for this day.').waitFor();
  await page.getByRole('button', { name: 'Something went differently' }).click();
  await page.getByRole('button', { name: 'Someone left the pitch early' }).click();
  await page.getByRole('button', { name: 'Jan', exact: true }).click();
  await page.getByPlaceholder('At minute').fill('10');
  await page.getByRole('button', { name: 'Nobody', exact: true }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText("Jan left at 10', nobody came on").waitFor();
  await page.getByRole('button', { name: 'Save the match' }).click();
  assert.deepEqual(errors, []);
  await page.close();
});

test('the lineup can be changed by tapping two players or dragging one onto another', async () => {
  const { page, errors } = await open('/plan');
  await page.waitForSelector('[aria-label^="Slot ST"]');
  const label = (selector) => page.locator(selector).getAttribute('aria-label');
  // "Slot ST: Bram, moved, a bit worse": the name is between ': ' and the first ','
  const nameIn = async (slot) => (await label(`[aria-label^="Slot ${slot}:"]`)).split(': ')[1].split(',')[0];
  const holds = (slot, name) =>
    page.waitForFunction(
      ([s, n]) => document.querySelector(`[aria-label^="Slot ${s}:"]`)?.getAttribute('aria-label')?.split(': ')[1].split(',')[0] === n,
      [slot, name],
    );

  // tap, tap: the striker and a centre back swap places. Each is only rated for their own position,
  // so the plan gets worse: red dots, and the position fit says so
  const st = await nameIn('ST');
  const cb = await nameIn('CB1');
  await page.click('[aria-label^="Slot ST:"]');
  await page.getByText(`Rings show where ${st} fits.`).waitFor();
  await page.click('[aria-label^="Slot CB1:"]');
  await holds('ST', cb);
  assert.equal(await nameIn('CB1'), st);
  await page.locator('[aria-label^="Slot ST:"][aria-label$="moved, at a position not suited"]').waitFor();
  await page.getByText('Your changes make the plan fit less well than the best plan:').waitFor();
  await page.getByText('Dots: players you moved.').waitFor();
  assert.equal(await page.getByText('Best plan: every rotation was checked, and no other line-up fits better.').count(), 0);
  assert.equal(await page.getByText(/ is open$/).count(), 0);

  // swapping them back: no dots, no changes left
  await page.click('[aria-label^="Slot ST:"]');
  await page.click('[aria-label^="Slot CB1:"]');
  await holds('ST', st);
  await page.getByText('Best plan: every rotation was checked, and no other line-up fits better.').waitFor();
  assert.equal(await page.locator('[aria-label*="moved"]').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Reset to automatic lineup' }).count(), 0);

  // drag a bench player onto a starter: they swap, and the starter now starts on the bench
  const bench = page.locator('[aria-label^="On the bench: "]').first();
  const benchName = (await bench.getAttribute('aria-label')).split(': ')[1].split(',')[0];
  const target = await nameIn('RW');
  const from = await bench.boundingBox();
  const to = await page.locator('[aria-label^="Slot RW:"]').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 - 10, { steps: 3 });
  await page.getByText(`Rings show where ${benchName} fits.`).waitFor();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await holds('RW', benchName);
  await page.locator(`[aria-label^="On the bench: ${target}"]`).waitFor();
  await page.getByRole('button', { name: 'Back to the best plan' }).click();
  await holds('RW', target);
  assert.deepEqual(errors, []);
  await page.close();
});

test('8 v 8 in quarters: set in Settings, formations for the size, and breaks named after the quarters', async () => {
  // a keeper and 9 outfield players
  const ten = { ...saved, state: { ...saved.state, match: { ...saved.state.match, availableIds: squad.slice(0, 10).map((p) => p.id) } } };
  const { page, errors } = await open('/match', ten);
  await page.getByText('Need at least 11 players (have 10).').waitFor();
  // the format lives in Settings; the Match tab shows it in one line
  await page.getByText('11 v 11 · 4-3-3 · 2 × 45 min · Teammates may shift').waitFor();
  await page.getByRole('button', { name: 'Change' }).click();
  await page.getByRole('button', { name: '8 v 8' }).click();
  // only 8 v 8 formations, the first one chosen
  await page.getByRole('button', { name: '3-3-1' }).waitFor();
  assert.equal(await page.getByRole('button', { name: '4-3-3' }).count(), 0);
  await page.getByRole('button', { name: '4 quarters' }).click();
  await page.getByText('4 × 25 min · 100 min').waitFor();
  await page.getByRole('button', { name: 'Shorter' }).click();
  await page.getByRole('button', { name: 'Shorter' }).click();
  await page.getByText('4 × 15 min · 60 min').waitFor();
  await page.goBack();
  await page.getByText('8 v 8 · 3-3-1 · 4 × 15 min · Teammates may shift').waitFor();
  await page.getByText('2 rotation groups: 2 × 4 (¾), 1 full match.').waitFor();

  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.waitForSelector('[aria-label^="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 8);
  await page.getByText("After Q1 · 15'").waitFor();
  await page.getByText("Half-time · 30'").waitFor();
  await page.getByText("After Q3 · 45'").waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('10 players at 5 v 5: more than twice the places, so several rest at once', async () => {
  const ten = { ...saved, state: { ...saved.state, match: { ...saved.state.match, availableIds: squad.slice(0, 10).map((p) => p.id) } } };
  const { page, errors } = await open('/settings', ten);
  await page.getByRole('button', { name: '5 v 5' }).click();
  await page.goto(page.url().replace(/\/settings$/, '/match'));
  // a keeper and 9 outfield players on 4 places, 2 × 45: everyone plays 4/9, a swap every 10 minutes
  await page.getByText('1 rotation group: 1 × 9 (4/9).').waitFor();
  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.waitForSelector('[aria-label^="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 5);
  assert.equal(await page.locator('[aria-label^="On the bench: "]').count(), 5);
  await page.getByText("10'", { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('a player who arrives at half-time: set on the Match tab, on the bench at kick-off, on at 45', async () => {
  const { page, errors } = await open('/match');
  await page.getByText('Late, early or limited').waitFor();
  // Sven's chips: who is playing, limits, goalkeeper
  await page.getByRole('button', { name: 'Sven', exact: true }).nth(1).click();
  await page.getByRole('heading', { name: 'Arrives late' }).waitFor();
  await page.getByRole('button', { name: 'Half-time' }).first().click();
  await page.getByText("Arrives at 45'").waitFor();
  // a late arriver can't start
  await page.getByText('A player who arrives late is on the bench until they come on.').waitFor();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: "Sven · from 45'" }).waitFor();

  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.waitForSelector('[aria-label^="Slot GK"]');
  const bench = await page.locator('[aria-label^="Bench at kick-off: "]').getAttribute('aria-label');
  assert.ok(bench.includes('Sven'), bench);
  await page.getByText(/Sven comes on/).first().waitFor();
  assert.deepEqual(errors, []);
  await page.close();
});

test('whole match: after choosing someone, only the equally good choices and yours show until "Show everyone"', async () => {
  // a keeper and 13 outfield players: three groups of 4 and one whole-match player, chosen by the coach
  const fourteen = { ...saved, state: { ...saved.state, match: { ...saved.state.match, availableIds: squad.slice(0, 14).map((p) => p.id), fullTimeIds: ['p0'] } } };
  const { page, errors } = await open('/plan', fourteen);
  await page.getByText('Your choice. The plan is the best one with this choice.').waitFor();
  const card = page.getByText('Whole match', { exact: true }).locator('..');
  await card.getByText('As good as the best plan:').waitFor();
  const few = await card.getByRole('button').count();
  assert.ok(few < 8, `only a few choices before "Show everyone", got ${few}`);
  await card.getByRole('button', { name: 'Show everyone' }).click();
  // 13 players, Back to automatic, and no Show everyone any more
  assert.equal(await card.getByRole('button').count(), 14);
  assert.deepEqual(errors, []);
  await page.close();
});

test('several teams on one phone: add one with the demo players, switch, and each keeps its own squad', async () => {
  const { page, errors } = await open('/');
  await page.getByRole('button', { name: 'Edit Jan' }).waitFor();
  await page.getByRole('button', { name: 'Team: My team. Switch team' }).click();
  // the open team's name field comes first, the new team's second
  await page.getByLabel('Name on this phone').nth(1).fill('JO9');
  await page.getByRole('button', { name: 'Add with demo players' }).click();
  await page.locator('[aria-label="Team: JO9. Switch team"]').first().waitFor();
  await page.getByRole('button', { name: 'Edit Noah' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Edit Jan' }).count(), 0);

  // its own match too: the plan is for the demo players
  await page.getByRole('tab', { name: 'Plan' }).click();
  await page.waitForSelector('[aria-label^="Slot GK"]');
  await page.getByText(/^14 outfield players on 10 places/).first().waitFor();

  // back to the first team: its squad is as it was
  // every visited tab keeps its header in the page: the Plan tab's comes last
  await page.locator('[aria-label="Team: JO9. Switch team"]').last().click();
  await page.getByText('15 players · only on this phone').first().waitFor();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await page.locator('[aria-label="Team: My team. Switch team"]').first().waitFor();
  await page.getByRole('tab', { name: 'Squad' }).click();
  await page.getByRole('button', { name: 'Edit Jan' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Edit Noah' }).count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
});
