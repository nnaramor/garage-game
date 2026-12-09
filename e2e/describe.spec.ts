import { test, expect } from '@playwright/test';

test('describe your group: game, names, questions, then play against them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Describe your group' }).click();
  await page.getByPlaceholder('e.g. Thursday garage game').fill('Test night');
  await page.locator('label', { hasText: 'Blinds' }).first().locator('select').selectOption('1/3');
  await page.getByRole('button', { name: 'Next: who plays' }).click();
  for (const n of ['Dana', 'Quinn', 'Avery']) {
    await page.getByLabel('Player name').fill(n);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  await page.getByRole('radiogroup', { name: 'Pronouns for Quinn' }).getByRole('radio', { name: 'She' }).click();
  await page.getByRole('checkbox', { name: 'This is me' }).nth(2).check();
  await page.getByRole('button', { name: 'Next: about each player' }).click();
  // Dana: a tight player who never folds aces.
  await page.getByRole('radio', { name: 'Hardly any: waits for good cards' }).click();
  await page.getByRole('checkbox', { name: 'Never folds aces or kings' }).check();
  await page.getByRole('button', { name: 'Next: Quinn' }).click();
  await expect(page.getByText('Does she bluff?')).toBeVisible();
  await page.getByRole('radio', { name: 'Goes on tilt' }).click();
  await page.getByRole('button', { name: 'Next: Avery' }).click();
  await expect(page.getByText('This is you.')).toBeVisible();
  await page.getByRole('button', { name: 'Next: check and save' }).click();
  await expect(page.getByText(/Rock.*private: 1 quirk/)).toBeVisible();
  await expect(page.getByText(/tilts/)).toBeVisible();
  await page.getByRole('button', { name: 'Save 3 players' }).click();
  await page.getByRole('button', { name: 'Start a session' }).click();
  // You (Avery) aren't offered a seat; the others are.
  await expect(page.getByRole('button', { name: /^AV\s*Avery/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^DA\s*Dana/ }).click();
  await page.getByRole('button', { name: /^QU\s*Quinn/ }).click();
  await page.getByRole('button', { name: 'Next: the game' }).click();
  await expect(page.locator('label', { hasText: 'Blinds' }).first().locator('select')).toHaveValue('1/3');
  await page.getByRole('button', { name: /^Blind/ }).click();
  await page.getByRole('button', { name: 'Take a seat' }).click();
  await expect(page.getByText(/^Hand \d+$/)).toBeVisible();
  expect(errors).toEqual([]);
});
