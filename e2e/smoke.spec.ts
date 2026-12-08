import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PACK = fileURLToPath(new URL('./fixtures/test-pack.json', import.meta.url));

/** Fail the test on any uncaught error in the page. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function importPack(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Backup and import' }).click();
  await page.setInputFiles('input[type=file]', PACK);
  await expect(page.getByRole('status')).toContainText('Loaded "Test table"');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
}

async function startSession(page: Page, names: string[], mode?: string) {
  await page.getByRole('button', { name: 'Start a session' }).click();
  for (const n of names) await page.getByRole('button', { name: new RegExp(`^${n.slice(0, 2).toUpperCase()}\\s*${n}`) }).click();
  await page.getByRole('button', { name: 'Next: the game' }).click();
  if (mode) await page.getByRole('button', { name: new RegExp(`^${mode}`) }).click();
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByText(/^Hand \d+$/)).toBeVisible();
}

/** Play by checking or calling; answer any checkpoint with whatever's selected. Returns how many reveals were seen. */
async function play(page: Page, steps: number): Promise<number> {
  let reveals = 0;
  for (let i = 0; i < steps; i++) {
    const dialog = page.getByRole('dialog');
    if (await dialog.count()) {
      const text = await dialog.innerText();
      if (text.includes('HOW YOU DID')) {
        reveals++;
        await page.getByRole('button', { name: 'Play on' }).click();
      } else {
        if (text.includes('holding here')) await page.getByRole('button', { name: /^One pair/ }).click();
        if (/What mode|What kind/.test(text)) await dialog.locator('.grid button').first().click();
        await dialog.getByRole('button', { name: /^(Next|Done, back to the hand)$/ }).click();
      }
    } else if (await page.getByRole('button', { name: 'Next hand' }).count()) {
      await page.getByRole('button', { name: 'Next hand' }).click({ timeout: 1000 }).catch(() => {});
    } else {
      const act = page.getByRole('button', { name: /^(Check|Call \$\d+)$/ });
      if ((await act.count()) && (await act.first().isEnabled({ timeout: 500 }).catch(() => false))) await act.first().click({ timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(100);
  }
  return reveals;
}

test('plays a read-check session end to end and gets an assessment', async ({ page }) => {
  const errors = watchErrors(page);
  await importPack(page);
  await startSession(page, ['Caller', 'Sharp', 'Moody'], 'Read-check');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Every' }).click();
  await page.mouse.click(195, 20);
  let reveals = await play(page, 220);
  // Finish any checkpoint that's still open before leaving the table.
  for (let i = 0; i < 10 && (await page.getByRole('dialog').count()); i++) reveals += await play(page, 1);
  expect(reveals).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'End session and see results' }).click();
  await expect(page.getByText('HOW YOU PLAYED')).toBeVisible();
  await expect(page.getByText('Getting better?')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('LIFETIME')).toBeVisible();
  expect(errors).toEqual([]);
});

test('open mode shows every hand face up with equity', async ({ page }) => {
  const errors = watchErrors(page);
  await importPack(page);
  await startSession(page, ['Caller', 'Sharp'], 'Open');
  await expect(page.locator('text=/\\$\\d+ · \\d+%/').first()).toBeVisible();
  await play(page, 30);
  expect(errors).toEqual([]);
});

test('rules talk gets corrected and counted', async ({ page }) => {
  const errors = watchErrors(page);
  await importPack(page);
  await startSession(page, ['Stickler', 'Caller'], 'Blind');
  for (let k = 1; k <= 2; k++) {
    await page.getByRole('button', { name: 'Quick chat' }).click();
    await page.getByRole('button', { name: 'Rules talk' }).click();
    await expect(page.getByRole('status').filter({ hasText: `#${k}` })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('works offline after the first load', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByText('LIFETIME')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(1000);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start a session' })).toBeVisible();
});

test('losing everything shows game over, and starting over works', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('LIFETIME')).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => {
    const r = indexedDB.open('garage-game');
    r.onsuccess = () => {
      const tx = r.result.transaction('settings', 'readwrite');
      tx.objectStore('settings').put({ key: 'bankroll', value: { sock: 0, bank: 0, houseLeft: 0, lifetime: -751000, settled: [], gameOver: true, guestUnlocked: false, history: [] } });
      tx.oncomplete = () => { r.result.close(); resolve(); };
    };
  }));
  await page.reload();
  await expect(page.getByText('Empty pockets.')).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByText('LIFETIME')).toBeVisible();
  await expect(page.getByText('$1,000')).toBeVisible();
});

test('peek mode (on by default): cards stay face down until you hold Look, and the table can catch you looking', async ({ page }) => {
  const errors = watchErrors(page);
  await importPack(page);
  await startSession(page, ['Caller', 'Sharp', 'Moody']);

  const cards = page.getByTestId('peek-cards');
  const look = page.getByTestId('peek-button');
  await expect(cards).toBeVisible();
  await expect(cards.locator('.card-face')).toHaveCount(0);
  const hold = async (check?: () => Promise<void>) => {
    const box = (await look.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    if (check) await check();
    await page.mouse.up();
  };
  await hold(async () => { await expect(cards.locator('.card-face')).toHaveCount(2); });
  await expect(cards.locator('.card-face')).toHaveCount(0);

  // Look at your cards on every turn; sooner or later someone catches it after the flop.
  let caught = false;
  for (let i = 0; i < 300 && !caught; i++) {
    if (await look.count() && await page.getByRole('button', { name: /^(Check|Call \$\d+)$/ }).count()) await hold();
    caught = (await page.getByLabel('saw you peek').count()) > 0;
    if (!caught) await play(page, 1);
  }
  expect(caught).toBe(true);
  // Turning it off shows your cards again, and stays off.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByLabel(/Peek mode/).uncheck();
  await page.mouse.click(195, 20);
  await expect(page.getByTestId('peek-button')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: /^Resume:/ }).click();
  await expect(page.getByTestId('peek-button')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('"haven\'t looked": say it once a hand from quick chat, and the table answers', async ({ page }) => {
  const errors = watchErrors(page);
  await importPack(page);
  await startSession(page, ['Caller', 'Sharp', 'Moody']);
  await page.getByRole('button', { name: 'Quick chat' }).click();
  const claim = page.getByRole('button', { name: "Haven't looked" });
  await expect(claim).toBeVisible();
  await claim.click();
  // You say it (a speech bubble), and you can't say it again this hand.
  await expect(page.getByText(/looked|look|blind|Cards\? What cards|No peeking|chances/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Quick chat' }).click();
  await expect(page.getByRole('button', { name: "Haven't looked" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('straddle: when you sit after the big blind you can straddle the next hand, and it\'s off again after', async ({ page }) => {
  const errors = watchErrors(page);
  await importPack(page);
  await startSession(page, ['Caller', 'Sharp', 'Moody']);
  const toggle = page.getByTestId('straddle-toggle');
  const single = page.getByText(/^Straddle next hand/);
  const clear = async () => { for (let k = 0; k < 10 && (await page.getByRole('dialog').count()); k++) await play(page, 1); };
  for (let i = 0; i < 400; i++) {
    await clear();
    if (await single.count()) break;
    await play(page, 1);
  }
  await expect(toggle).toBeVisible();
  await expect(page.getByText(/A straddle is an optional blind bet/)).toBeVisible();
  await toggle.check();
  await page.screenshot({ path: 'test-results/straddle-toggle.png' });
  await page.getByRole('button', { name: 'Next hand' }).click();
  await expect(page.getByText('You straddle $4')).toBeVisible();
  // Next time it's offered it starts off again, and the explanation isn't repeated.
  for (let i = 0; i < 400; i++) {
    await clear();
    if (await toggle.count()) break;
    await play(page, 1);
  }
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText(/A straddle is an optional blind bet|The player before you can straddle/)).toHaveCount(0);
  expect(errors).toEqual([]);
});
