import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PACK = fileURLToPath(new URL('./fixtures/test-pack.json', import.meta.url));

async function importPack(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Backup and import' }).click();
  await page.setInputFiles('input[type=file]', PACK);
  await expect(page.getByRole('status')).toContainText('Loaded "Test table"');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
}

test('create a player, edit him, and see the change in his history', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Players/ }).click();
  await page.getByRole('button', { name: 'New player' }).click();
  await page.getByLabel('Name').fill('Testy');
  await page.getByRole('button', { name: 'Raise Looseness' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: /^TE\s*Testy/ }).click();
  await expect(page.getByLabel('6 out of 10').first()).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Raise Aggression' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: /^TE\s*Testy/ }).click();
  await expect(page.getByText('Aggression 5 → 6')).toBeVisible();
  expect(errors).toEqual([]);
});

test('log a real hand and accept a suggested change', async ({ page }) => {
  await importPack(page);
  await page.getByRole('button', { name: 'Log a real hand' }).click();
  await page.getByRole('button', { name: 'Stickler' }).click();
  await page.getByRole('button', { name: 'Bluffed and showed it (or got caught)' }).click();
  await page.getByLabel('Note').fill('Fired three barrels with nothing');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Suggested changes')).toBeVisible();
  await page.getByRole('button', { name: /^Bluffing:/ }).click();
  await page.getByRole('button', { name: 'Apply 1' }).click();
  await expect(page.getByText(/Updated Stickler: bluffing/)).toBeVisible();
});

test('mirror seat joins the table, and the luck ledger opens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await importPack(page);
  await page.getByRole('button', { name: 'Start a session' }).click();
  await page.getByRole('button', { name: /^CA\s*Caller/ }).click();
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Next: the game' }).click();
  await page.getByRole('button', { name: /^Blind/ }).click();
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByText('Mirror', { exact: true })).toBeVisible();
  for (let i = 0; i < 60; i++) {
    const next = page.getByRole('button', { name: 'Next hand' });
    if (await next.count()) await next.click({ timeout: 1000 }).catch(() => {});
    else {
      const act = page.getByRole('button', { name: /^(Check|Call \$\d+)$/ });
      if ((await act.count()) && (await act.first().isEnabled({ timeout: 500 }).catch(() => false))) await act.first().click({ timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'End session and see results' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /^Players/ }).click();
  await page.getByRole('button', { name: 'Luck ledger' }).click();
  await expect(page.getByRole('heading', { name: 'Luck ledger' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('remove the stand-in players after importing a real table', async ({ page }) => {
  await importPack(page);
  await page.getByRole('button', { name: /^Players/ }).click();
  await expect(page.getByRole('button', { name: /^AL\s*Alex/ })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Remove the stand-in players' }).click();
  await expect(page.getByRole('button', { name: /^AL\s*Alex/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^ST\s*Stickler/ })).toBeVisible();
  // Delete one real player too.
  await page.getByRole('button', { name: /^CA\s*Caller/ }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete Caller' }).click();
  await expect(page.getByRole('button', { name: /^CA\s*Caller/ })).toHaveCount(0);
});
