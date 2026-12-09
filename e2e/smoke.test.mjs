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
  await page.waitForSelector('[aria-label="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 11);
  // 14 outfield players: four start on the bench
  const bench = await page.locator('[aria-label^="Bench at kick-off: "]').getAttribute('aria-label');
  assert.equal(bench.split(': ')[1].split(', ').length, 4);
  assert.ok(await page.getByText('Substitutions').count());
  assert.ok(await page.getByText('Half-time · 45\'').count());
  assert.equal(await page.getByText(/ comes on · /).count(), await page.getByText(/ goes off/).count());
  assert.ok((await page.getByText(/ comes on · /).count()) >= 4);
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
  await page.click('[aria-label="Slot ST"]');
  await page.getByRole('button', { name: 'Tim', exact: true }).click();
  await page.getByRole('button', { name: 'Reset to automatic lineup' }).waitFor();
  await page.getByRole('button', { name: 'Reset to automatic lineup' }).click();
  assert.equal(await page.getByRole('button', { name: 'Reset to automatic lineup' }).count(), 0);
  await page.close();
});

test('share downloads a lineup image', async () => {
  const { page } = await open('/share');
  await page.waitForSelector('[aria-label="Slot GK"]');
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
  await page.waitForSelector('[aria-label="Slot GK"]');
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
  await page.waitForSelector('[aria-label="Slot GK"]');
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
  await page.waitForSelector('[aria-label="Slot GK"]');
  assert.equal(await page.locator('[aria-label^="Slot "]').count(), 11);
  assert.deepEqual(errors, []);
  await page.close();
});

test('after the match: save the minutes, see the season, and record what went differently', async () => {
  const fourteen = { ...saved, state: { ...saved.state, squad: squad.slice(0, 14), match: { ...saved.state.match, availableIds: squad.slice(0, 14).map((p) => p.id) } } };
  const { page, errors } = await open('/plan', fourteen);
  await page.waitForSelector('[aria-label="Slot GK"]');
  await page.getByRole('button', { name: 'Confirm the minutes' }).click();
  await page.getByText('How did the match go?').waitFor();
  await page.getByRole('button', { name: 'As planned: save the minutes' }).click();

  await page.getByRole('button', { name: 'Season minutes' }).click();
  await page.getByText('Saved matches').waitFor();
  // 990 minutes over 14 players: 70.7 each. The keeper and the whole-match player played 90 (−19),
  // the other twelve 67 or 68 (segments of 22 and 23 minutes): +3 or +4
  assert.equal(await page.getByText('-19 min', { exact: true }).count(), 2);
  assert.equal(await page.getByText(/^\+[34] min$/).count(), 12);

  // the same day again, now with an injury: it replaces the saved match
  await page.goto(`${base}/played`);
  await page.getByText('This replaces the match already saved for this day.').waitFor();
  await page.getByRole('button', { name: 'Something went differently' }).click();
  await page.getByRole('button', { name: 'Someone left the pitch early' }).click();
  await page.getByRole('button', { name: 'Gerrit', exact: true }).click();
  await page.getByPlaceholder('At minute').fill('30');
  await page.getByRole('button', { name: 'Nobody', exact: true }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText("Gerrit left at 30', nobody came on").waitFor();
  await page.getByText('plan 90').waitFor();
  await page.getByRole('button', { name: 'Save the minutes' }).click();

  await page.goto(`${base}/season`);
  await page.getByText('Saved matches').waitFor();
  assert.equal(await page.getByText(/^1 match · /).count(), 14);
  assert.ok(await page.getByText('1 match · 30 min played · 0 min bench · 0× bench at kick-off').count());
  assert.deepEqual(errors, []);
  await page.close();
});
