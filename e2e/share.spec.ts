import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const PACK = fileURLToPath(new URL('./fixtures/test-pack.json', import.meta.url));

test('share your group: house game and players go out, the receiver picks who they are', async ({ browser }) => {
  // The sender: imports a table, sets the house game, shares.
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await a.getByRole('button', { name: 'Backup and import' }).click();
  await a.setInputFiles('input[type=file]', PACK);
  await expect(a.getByText('Which one is you?')).toBeVisible();
  await a.getByRole('button', { name: "I'm not in it" }).click();
  await a.getByRole('button', { name: 'Back', exact: true }).click();
  await a.getByRole('button', { name: 'Start a session' }).click();
  await a.getByRole('button', { name: /^CA\s*Caller/ }).click();
  await a.getByRole('button', { name: 'Next: the game' }).click();
  await a.locator('label', { hasText: 'Blinds' }).first().locator('select').selectOption('2/5');
  await a.getByRole('button', { name: 'Back', exact: true }).click();
  await a.getByRole('button', { name: 'Back', exact: true }).click();
  await a.getByRole('button', { name: 'Backup and import' }).click();
  await expect(a.getByText('$2/$5 · $250 buy-in')).toBeVisible();
  await a.getByRole('button', { name: 'What to share, what to keep private' }).click();
  await expect(a.getByText(/Never folds aces, even when the board is scary/)).toBeVisible();
  const [dl] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Share with the group' }).click()]);
  const file = await dl.path();
  const pack = JSON.parse(readFileSync(file, 'utf8'));
  expect(pack.version).toBe(2);
  expect(pack.house.rules.bb).toBe(5);
  expect(pack.profiles.length).toBeGreaterThan(0);

  // The receiver: imports it, says which player they are, and gets the house game.
  const b = await (await browser.newContext()).newPage();
  await b.goto('/');
  await b.getByRole('button', { name: 'Backup and import' }).click();
  await b.setInputFiles('input[type=file]', file);
  await expect(b.getByRole('status')).toContainText('House game: $2/$5');
  const me = pack.profiles[0].name as string;
  await b.getByRole('button', { name: me, exact: true }).click();
  await expect(b.getByText('Which one is you?')).toBeHidden();
  await b.getByRole('button', { name: 'Back', exact: true }).click();
  await b.getByRole('button', { name: 'Start a session' }).click();
  await expect(b.getByRole('button', { name: new RegExp(`^${me.slice(0, 2).toUpperCase()}\\s*${me}`) })).toHaveCount(0);
  const other = pack.profiles[1].name as string;
  await b.getByRole('button', { name: new RegExp(`^${other.slice(0, 2).toUpperCase()}\\s*${other}`) }).click();
  await b.getByRole('button', { name: 'Next: the game' }).click();
  await expect(b.locator('label', { hasText: 'Blinds' }).first().locator('select')).toHaveValue('2/5');
});
