import { test, expect } from '@playwright/test';

test('run, inspect, rewind, export and reopen an experiment', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/simulator');
  await page.getByLabel('Private car restriction value').fill('80');
  await page.getByText('Advanced assumptions & execution').click();
  await page.getByLabel('Residents', {exact:true}).fill('100');
  await page.getByLabel('runs', {exact:true}).fill('4');
  await page.getByLabel('days', {exact:true}).fill('7');
  await page.getByRole('button',{name:'Run simulation'}).click();
  await expect(page.getByText('SAVED LOCALLY')).toBeVisible({timeout:30000});
  await expect(page.locator('.metric-value').first()).not.toHaveText('—');
  await page.getByRole('button',{name:'Rewind',exact:true}).click();
  await expect(page.getByText('Day 00', {exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Next day',exact:true}).click();
  await expect(page.getByText('Day 01', {exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Toggle 2D map'}).click();
  await expect(page.getByRole('img',{name:/Synthetic city map/})).toBeVisible();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export CSV'}).click();
  expect((await downloading).suggestedFilename()).toBe('butterfly-results.csv');
  await page.getByRole('button',{name:'Toggle 2D map'}).click();
  await page.getByText('Advanced assumptions & execution').click();
  await page.waitForTimeout(500);
  await page.screenshot({path:'test-results/simulator-desktop.png',fullPage:true});
  const id = new URL(page.url()).searchParams.get('id');
  await page.getByRole('link',{name:'My experiments'}).click();
  await page.locator(`a[href="/simulator?id=${id}"]`).click();
  await expect(page.getByText('SAVED LOCALLY')).toBeVisible();
  await expect(page.getByLabel('Private car restriction value')).toHaveValue('80');
  expect(errors).toEqual([]);
});

for (const [name,width,height] of [['desktop',1440,1000],['laptop',1280,800],['tablet',768,1024],['mobile',390,844]] as const) {
  test(`layout fits ${name}`, async ({page}) => {
    await page.setViewportSize({width,height});
    for (const route of ['/','/simulator']) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      await page.waitForTimeout(1200);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
      await page.screenshot({path:`test-results/${route === '/' ? 'landing' : 'workspace'}-${name}.png`,fullPage:true});
    }
  });
}
