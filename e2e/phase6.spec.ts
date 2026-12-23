import { test, expect, type Page } from '@playwright/test';

function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Answer whatever drill is on screen with something. */
async function answerOne(page: Page) {
  // Wait until the question is on screen (it loads the review queue first).
  await page.locator('[role=group][aria-label=Choices], button:text-is("Check"), button:text-is("Open")').first().waitFor();
  const open = page.getByRole('button', { name: 'Open', exact: true });
  if (await open.count()) return open.click();
  const choices = page.getByRole('group', { name: 'Choices' }).getByRole('button');
  if (await choices.count()) await choices.first().click();
  const check = page.getByRole('button', { name: 'Check', exact: true });
  if (await check.count()) await check.click();
}

test('every drill type can be answered, and misses are queued', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Drills' }).click();
  for (const name of ['Outs flash', 'Pot odds flash', "What's the nuts?", 'What beats me?', 'Range vs. board', 'Open or fold?']) {
    await page.getByRole('button', { name: new RegExp(`^${name.replace(/[?.]/g, '\\$&')}`) }).click();
    await answerOne(page);
    await expect(page.getByText(/^(Right\.|Not quite\.)$/)).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Lesson: positions' }).click();
  await expect(page.getByText('Under the gun', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('hand history lists hands and replays one step by step', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start a session' }).click();
  await page.getByRole('button', { name: /^AL\s*Alex/ }).click();
  await page.getByRole('button', { name: /^JO\s*Jordan/ }).click();
  await page.getByRole('button', { name: 'Next: the game' }).click();
  await page.getByRole('button', { name: /^Blind/ }).click();
  await page.getByRole('button', { name: 'Take a seat' }).click();
  // Play until at least two hands are done (not a fixed number of steps: bot speed varies by machine).
  let finished = 0;
  for (let i = 0; i < 400 && finished < 2; i++) {
    const next = page.getByRole('button', { name: 'Next hand' });
    if (await next.count()) { if (await next.click({ timeout: 1000 }).then(() => true).catch(() => false)) finished++; }
    else {
      const act = page.getByRole('button', { name: /^(Check|Call \$\d+)$/ });
      if ((await act.count()) && (await act.first().isEnabled({ timeout: 500 }).catch(() => false))) await act.first().click({ timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Pause and go home' }).click();
  await page.getByRole('button', { name: 'Hand history' }).click();
  await page.getByRole('listitem').first().getByRole('button').click();
  await expect(page.getByText(/^Blinds are in\./)).toBeVisible();
  await page.getByRole('button', { name: 'Forward one step' }).click();
  await page.getByRole('button', { name: 'Last' }).click();
  await page.getByText("Show everyone's cards").click();
  await expect(page.getByRole('button', { name: 'Last' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('the leak report opens from progress', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Your progress' }).click();
  await page.getByRole('button', { name: 'Leak report' }).click();
  await expect(page.getByRole('heading', { name: 'Leak report' })).toBeVisible();
  await expect(page.getByText('HOW THE TABLE SEES YOU')).toBeVisible();
  expect(errors).toEqual([]);
});

async function playUntilVerdict(page: Page) {
  // Fold every hand until a verdict shows up.
  const verdict = page.locator('button[role=status]');
  for (let i = 0; i < 300 && !(await verdict.count()); i++) {
    const next = page.getByRole('button', { name: 'Next hand' });
    if (await next.count()) await next.click({ timeout: 1000 }).catch(() => {});
    else {
      const fold = page.getByRole('button', { name: 'Fold', exact: true });
      // Once you've folded, don't wait out the bots (at normal speed two of them can take longer than the steps allow).
      const skip = page.getByRole('button', { name: 'Skip to the end of the hand' });
      if (await fold.count()) await fold.click({ timeout: 1000 }).catch(() => {});
      else if (await skip.count()) await skip.click({ timeout: 1000 }).catch(() => {});
      else {
        const check = page.getByRole('button', { name: 'Check', exact: true });
        if (await check.count()) await check.click({ timeout: 1000 }).catch(() => {});
      }
    }
    await page.waitForTimeout(100);
  }
  await expect(verdict.first()).toBeVisible();
}

test('instant feedback shows a verdict as you act, and bad spots can be replayed', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Drills' }).click();
  await page.getByRole('button', { name: /^Replay your bad spots/ }).click();
  await expect(page.getByText(/Nothing to replay yet/)).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Start a session' }).click();
  await page.getByRole('button', { name: /^AL\s*Alex/ }).click();
  await page.getByRole('button', { name: /^JO\s*Jordan/ }).click();
  await page.getByRole('button', { name: 'Next: the game' }).click();
  await page.getByRole('button', { name: /^Open/ }).click();
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await playUntilVerdict(page);
  expect(errors).toEqual([]);
});

for (const mode of ['Blind', 'Read-check']) {
  test(`instant feedback works in ${mode} mode with checkpoints off`, async ({ page }) => {
    const errors = watch(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Start a session' }).click();
    await page.getByRole('button', { name: /^AL\s*Alex/ }).click();
    await page.getByRole('button', { name: /^JO\s*Jordan/ }).click();
    await page.getByRole('button', { name: 'Next: the game' }).click();
    await page.getByRole('button', { name: new RegExp(`^${mode}`) }).click();
    await page.getByRole('button', { name: 'Take a seat' }).click();
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Off', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: /^Instant feedback/ })).toBeChecked();
    await page.mouse.click(5, 5);
    await playUntilVerdict(page);
    expect(errors).toEqual([]);
  });
}

test('combo count and range filter drills run start to finish', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Drills' }).click();

  await page.getByRole('button', { name: /^Combo count/ }).click();
  const choices = page.getByRole('group', { name: 'Choices' }).getByRole('button');
  await page.getByRole('button', { name: 'Check' }).waitFor();
  if (await choices.count()) for (let i = 0; i < 3; i++) await choices.nth(i).click();
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText(/^(Right\.|Not quite\.)$/)).toBeVisible();
  await expect(page.getByText(/combos?/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  await page.getByRole('button', { name: /^Range filter/ }).click();
  await page.getByRole('button', { name: 'First action' }).click();
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(/points per group/)).toBeVisible();
    const done = page.getByRole('button', { name: 'See the summary' });
    if (await done.count()) { await done.click(); break; }
    await page.getByRole('button', { name: 'Next action' }).click();
  }
  await expect(page.getByText('SAME BET, DIFFERENT PLAYER')).toBeVisible();
  await expect(page.getByText(/^(Right\.|Not quite\.)$/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a season: tourney night, end the night, standings move on to the next month', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Tourney nights' }).click();
  await page.getByRole('button', { name: 'Start a season' }).click();
  await page.getByRole('button', { name: /^Blind$/ }).click();
  await page.getByRole('button', { name: "Play January's night" }).click();
  await expect(page.getByText(/^Level 1 · \$1\/\$2$/)).toBeVisible();
  for (let i = 0; i < 30; i++) {
    const next = page.getByRole('button', { name: 'Next hand' });
    if (await next.count()) await next.click({ timeout: 1000 }).catch(() => {});
    else {
      const fold = page.getByRole('button', { name: 'Fold', exact: true });
      // Once you've folded, don't wait out the bots (at normal speed two of them can take longer than the steps allow).
      const skip = page.getByRole('button', { name: 'Skip to the end of the hand' });
      if (await fold.count()) await fold.click({ timeout: 1000 }).catch(() => {});
      else if (await skip.count()) await skip.click({ timeout: 1000 }).catch(() => {});
      else { const c = page.getByRole('button', { name: 'Check', exact: true }); if (await c.count()) await c.click({ timeout: 1000 }).catch(() => {}); }
    }
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'End the night: everyone cashes out' }).click();
  await expect(page.getByRole('heading', { name: 'January night' })).toBeVisible();
  await expect(page.getByText('STANDINGS').first()).toBeVisible();
  await page.getByRole('button', { name: 'Full standings' }).click();
  await expect(page.getByRole('button', { name: "Play February's night" })).toBeVisible();
  expect(errors).toEqual([]);
});

/** A season with all 12 nights played, written straight into the app's storage. You're last in the standings. */
async function plantFinishedSeason(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start a session' })).toBeVisible();
  await page.evaluate(async () => {
    const regs = ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey', 'ph_riley', 'ph_morgan', 'ph_taylor', 'ph_jamie'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const nights = months.map((month, i) => {
      const lineup = regs.filter((_, k) => (k + i) % 4 !== 0).slice(0, 6);
      const net: Record<string, number> = Object.fromEntries(lineup.map((id, k) => [id, (k + 1) * 10]));
      net.hero = -210;
      return { month, lineup, sessionId: `planted_${i}`, playedAt: '2026-01-01', net, rake: 90, winner: null, endedLevel: 20, bustOrder: [] };
    });
    const season = { id: 'season_planted', name: '2026 season', startedAt: '2026-01-01', seed: 1, regulars: regs, nights };
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('garage-game');
      req.onsuccess = () => {
        const tx = req.result.transaction('settings', 'readwrite');
        tx.objectStore('settings').put({ key: 'season', value: season });
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
  await page.reload();
}

test('after 12 nights the final table plays out without you and the pot is split', async ({ page }) => {
  const errors = watch(page);
  await plantFinishedSeason(page);
  await page.getByRole('button', { name: 'Season: the final table' }).click();
  await expect(page.getByText('FINAL TABLE').first()).toBeVisible();
  await page.getByRole('button', { name: 'Play out the final table' }).click();
  await expect(page.getByRole('heading', { name: 'Final table' })).toBeVisible();
  await expect(page.getByText(/wins? the final table\./)).toBeVisible();
  await expect(page.getByText(/toward a casino buy-in/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Season wrap-up' }).click();
  await expect(page.getByText('SEASON COMPLETE')).toBeVisible();
  await expect(page.getByText(/1st · /)).toBeVisible();
  // Your lifetime money didn't move: the final table is played for the trip.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByText('$0', { exact: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('the casino: your share of the pot buys a seat, the field plays down, and you get a finish and a payout', async ({ page }) => {
  const errors = watch(page);
  await plantFinishedSeason(page);
  // Add the final table and a prize with your share to the planted season.
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      const req = indexedDB.open('garage-game');
      req.onsuccess = () => {
        const tx = req.result.transaction('settings', 'readwrite');
        const store = tx.objectStore('settings');
        const get = store.get('season');
        get.onsuccess = () => {
          const s = get.result.value;
          s.finalTable = { sessionId: 'x', playedAt: '2026-12-01', order: ['hero', 'ph_alex'], winner: 'hero', endedLevel: 9, simulated: false };
          s.prize = { pool: 1080, seasonWinner: 'ph_alex', finalWinner: 'hero', shares: { ph_alex: 540, hero: 540 } };
          store.put({ key: 'season', value: s });
        };
        tx.oncomplete = () => { req.result.close(); resolve(); };
      };
    });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Season: your casino trip' }).click();
  await page.getByRole('button', { name: 'Go to the casino' }).click();
  await expect(page.getByRole('heading', { name: 'The Daily Deepstack' })).toBeVisible();
  await page.getByRole('button', { name: 'Take your seat' }).click();
  await expect(page.getByText(/^36 left · 5 paid$/)).toBeVisible();
  for (let i = 0; i < 25; i++) {
    const next = page.getByRole('button', { name: 'Next hand' });
    if (await next.count()) await next.click({ timeout: 1000 }).catch(() => {});
    else {
      const fold = page.getByRole('button', { name: 'Fold', exact: true });
      // Once you've folded, don't wait out the bots (at normal speed two of them can take longer than the steps allow).
      const skip = page.getByRole('button', { name: 'Skip to the end of the hand' });
      if (await fold.count()) await fold.click({ timeout: 1000 }).catch(() => {});
      else if (await skip.count()) await skip.click({ timeout: 1000 }).catch(() => {});
      else { const c = page.getByRole('button', { name: 'Check', exact: true }); if (await c.count()) await c.click({ timeout: 1000 }).catch(() => {}); }
    }
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Leave: the event finishes without you' }).click();
  await expect(page.getByRole('heading', { name: 'The casino' })).toBeVisible();
  await expect(page.getByText(/^The Daily Deepstack: \d+(st|nd|rd|th) of 36/)).toBeVisible();
  expect(errors).toEqual([]);
});

/** Fold or check through a few hands. */
async function foldThrough(page: Page, steps: number) {
  for (let i = 0; i < steps; i++) {
    const next = page.getByRole('button', { name: 'Next hand' });
    if (await next.count()) await next.click({ timeout: 1000 }).catch(() => {});
    else {
      const fold = page.getByRole('button', { name: 'Fold', exact: true });
      // Once you've folded, don't wait out the bots (at normal speed two of them can take longer than the steps allow).
      const skip = page.getByRole('button', { name: 'Skip to the end of the hand' });
      if (await fold.count()) await fold.click({ timeout: 1000 }).catch(() => {});
      else if (await skip.count()) await skip.click({ timeout: 1000 }).catch(() => {});
      else { const c = page.getByRole('button', { name: 'Check', exact: true }); if (await c.count()) await c.click({ timeout: 1000 }).catch(() => {}); }
    }
    await page.waitForTimeout(100);
  }
}

test('closing the app mid-session: it offers to resume and picks up where you were', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start a session' }).click();
  await page.getByRole('button', { name: /^AL\s*Alex/ }).click();
  await page.getByRole('button', { name: /^JO\s*Jordan/ }).click();
  await page.getByRole('button', { name: 'Next: the game' }).click();
  await page.getByRole('button', { name: /^Blind/ }).click();
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await foldThrough(page, 40);
  const handNow = Number((await page.getByText(/^Hand \d+$/).innerText()).split(' ')[1]);
  expect(handNow).toBeGreaterThan(1);
  await page.reload(); // as if iOS cleared the app from memory
  const resume = page.getByRole('button', { name: /^Resume: Your session, hand \d+$/ });
  await expect(resume).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start a session' })).toHaveCount(0);
  await resume.click();
  const handAfter = Number((await page.getByText(/^Hand \d+$/).innerText()).split(' ')[1]);
  expect(handAfter).toBe(handNow); // the hand that was cut off is dealt again
  expect(errors).toEqual([]);
});

test('a tourney night ended from the home screen is recorded in the season', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Tourney nights' }).click();
  await page.getByRole('button', { name: 'Start a season' }).click();
  await page.getByRole('button', { name: /^Blind$/ }).click();
  await page.getByRole('button', { name: "Play January's night" }).click();
  await foldThrough(page, 30);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Resume: January tourney night, level \d+$/ })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'End it here instead' }).click();
  await expect(page.getByRole('heading', { name: 'January night' })).toBeVisible();
  await page.getByRole('button', { name: 'Full standings' }).click();
  await expect(page.getByRole('button', { name: "Play February's night" })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the casino survives the app being closed: resume puts you back at your table', async ({ page }) => {
  const errors = watch(page);
  await plantFinishedSeason(page);
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      const req = indexedDB.open('garage-game');
      req.onsuccess = () => {
        const tx = req.result.transaction('settings', 'readwrite');
        const store = tx.objectStore('settings');
        const get = store.get('season');
        get.onsuccess = () => {
          const s = get.result.value;
          s.finalTable = { sessionId: 'x', playedAt: '2026-12-01', order: ['hero', 'ph_alex'], winner: 'hero', endedLevel: 9, simulated: false };
          s.prize = { pool: 1080, seasonWinner: 'ph_alex', finalWinner: 'hero', shares: { ph_alex: 540, hero: 540 } };
          store.put({ key: 'season', value: s });
        };
        tx.oncomplete = () => { req.result.close(); resolve(); };
      };
    });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Season: your casino trip' }).click();
  await page.getByRole('button', { name: 'Go to the casino' }).click();
  await page.getByRole('button', { name: 'Take your seat' }).click();
  await foldThrough(page, 25);
  await page.reload();
  const resume = page.getByRole('button', { name: /^Resume: The Daily Deepstack: \d+ left$/ });
  await expect(resume).toBeVisible();
  await resume.click();
  await expect(page.getByText(/^\d+ left · 5 paid$/)).toBeVisible();
  await expect(page.getByText(/^Back at table \d+\./)).toBeVisible();
  expect(errors).toEqual([]);
});
