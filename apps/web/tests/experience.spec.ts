import { test, expect } from '@playwright/test';

test('hero demonstration switches real engine outcomes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.getByText(/PRECOMPUTED ENGINE DEMONSTRATION/)).toBeVisible();
  await page.getByRole('tab', { name: 'Baseline city' }).click();
  await expect(page.locator('.hero-demo-metrics')).toContainText('735.8');
  await page.getByRole('tab', { name: 'Transit & active corridors' }).click();
  await expect(page.locator('.hero-demo-metrics')).toContainText('305.8');
  expect(errors).toEqual([]);
});

test('run, inspect district, toggle ghost overlay, rewind, export, search and reopen', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/simulator');
  await page.getByLabel('Private car restriction value').fill('80');
  await page.getByText('Advanced assumptions & execution').click();
  await page.getByLabel('Residents', { exact: true }).fill('100');
  await page.getByLabel('runs', { exact: true }).fill('4');
  await page.getByLabel('days', { exact: true }).fill('7');
  await page.getByRole('button', { name: 'Run simulation' }).click();
  await expect(page.getByText('SAVED LOCALLY')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.metric-value').first()).not.toHaveText('—');

  await page.getByRole('button', { name: 'Toggle Ghost City baseline traffic' }).click();
  await expect(page.getByText(/Ghost City: coral markers/)).toBeVisible();

  await page.getByRole('button', { name: 'Rewind', exact: true }).click();
  await expect(page.getByText('Day 00', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await expect(page.getByText('Day 01', { exact: true })).toBeVisible();

  await page.getByLabel('Visualization layer').selectOption('emissions');
  await page.getByRole('button', { name: 'Toggle 2D map' }).click();
  await expect(page.getByRole('img', { name: /Synthetic city 2D map/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/simulator-map-desktop.png', fullPage: true });

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await downloading).suggestedFilename()).toBe('butterfly-results.csv');

  await page.getByRole('button', { name: 'Toggle 2D map' }).click();
  await page.getByText('Advanced assumptions & execution').click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/simulator-desktop.png', fullPage: true });

  const id = new URL(page.url()).searchParams.get('id');
  await page.getByRole('link', { name: 'My experiments' }).click();
  await expect(page.getByLabel('Search experiments')).toBeVisible();
  await page.locator(`a[href="/simulator?id=${id}"]`).click();
  await expect(page.getByText('SAVED LOCALLY')).toBeVisible();
  await expect(page.getByLabel('Private car restriction value')).toHaveValue('80');

  // Fork timeline -> Reality Split -> Branch Tree -> Ripple Mode
  await page.getByRole('button', { name: 'Rewind', exact: true }).click();
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await page.getByRole('button', { name: 'Fork timeline' }).click();
  await expect(page.getByRole('dialog', { name: 'Fork timeline' })).toBeVisible();
  await page.getByLabel(/Transit capacity/).fill('900');
  await page.getByRole('button', { name: /Create branch/ }).click();
  await expect(page).toHaveURL(/\/compare\?left=/, { timeout: 15000 });
  await expect(page.getByText('REALITY A · LEFT')).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('Differences at Day')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/compare-desktop.png', fullPage: true });

  await page.getByRole('link', { name: 'Branch tree' }).click();
  await expect(page.getByText('ROOT EXPERIMENT')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/timeline-desktop.png', fullPage: true });

  await page.getByRole('link', { name: 'Ripple graph' }).click();
  await expect(page.getByRole('heading', { name: /Ripple Mode/ })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Private car restriction').first()).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/ripple-desktop.png', fullPage: true });

  expect(errors).toEqual([]);
});

test('mobile drawer opens intervention controls cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/simulator');
  await page.getByRole('button', { name: 'Controls' }).click();
  await expect(page.getByLabel('Private car restriction value')).toBeVisible();
  await page.getByRole('button', { name: 'Close controls drawer' }).click();
  await page.goto('/settings');
  await expect(page.getByRole('radiogroup', { name: 'Rendering quality' })).toBeVisible({ timeout: 15000 });
});

for (const [name, width, height] of [
  ['desktop', 1440, 1000],
  ['laptop', 1280, 800],
  ['tablet', 768, 1024],
  ['mobile', 390, 844],
] as const) {
  test(`layout fits ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const route of ['/', '/simulator']) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      await page.waitForTimeout(1200);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBeTruthy();
      await page.screenshot({
        path: `test-results/${route === '/' ? 'landing' : 'workspace'}-${name}.png`,
        fullPage: true,
      });
    }
  });
}
