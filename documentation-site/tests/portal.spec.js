import { expect, test } from '@playwright/test';

test('home, search, nested guides and downloads work', async ({ page, request }, testInfo) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'INOS Documentation', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Browse topics' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
  if (process.env.INOS_SCREENSHOTS)
    await page.screenshot({ path: testInfo.outputPath('homepage.png'), fullPage: true });
  const search = page.getByRole('search', { name: 'Search documentation' }).locator('input');
  await search.fill('WireGuard');
  const result = page.getByRole('option', { name: /NAS Remote Access/i }).first();
  await expect(result).toBeVisible();
  if (testInfo.project.name === 'desktop') {
    await search.press('ArrowDown');
    await search.press('Enter');
  } else await result.click();
  await expect(page.getByRole('heading', { level: 1, name: /NAS Remote Access/i })).toBeVisible();

  await page.goto('/search/search-documentation/search-api/');
  await expect(page.getByRole('heading', { level: 1, name: 'Search API Specification' })).toBeVisible();
  await expect(page.locator('.theme-doc-breadcrumbs')).toBeVisible();
  if (testInfo.project.name === 'desktop') {
    await expect(page.locator('.theme-doc-sidebar-menu')).toBeVisible();
    await expect(page.locator('.theme-doc-toc-desktop')).toBeVisible();
    const theme = page.locator('html');
    const mode = await theme.getAttribute('data-theme');
    await page.getByRole('button', { name: /switch between dark and light mode/i }).click();
    await expect(theme).not.toHaveAttribute('data-theme', mode);
  } else {
    await page.getByRole('button', { name: /toggle navigation bar/i }).click();
    await expect(page.locator('.navbar-sidebar')).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );

  await page.goto('/resources/');
  const pdfs = page.locator('a[download]');
  await expect(pdfs).toHaveCount(4);
  const response = await request.get(await pdfs.first().getAttribute('href'));
  expect(response.ok()).toBeTruthy();
  expect((await response.body()).subarray(0, 4).toString()).toBe('%PDF');
  expect(errors).toEqual([]);
});

test('renders the source Mermaid diagram', async ({ page }) => {
  await page.goto('/platform/architecture-notes/');
  await expect(page.locator('svg[id^="mermaid"]').first()).toBeVisible();
});
