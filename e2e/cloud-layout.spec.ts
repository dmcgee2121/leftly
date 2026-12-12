import { expect, test, type Page } from '@playwright/test'
import { expectPillsLaidOutWell } from './pillLayout'

// Runs against a build with the cloud flag on (see playwright.config.ts), signed out, so the Account and Cloud snapshot cards show.
async function openDataAndBackup(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: /^(Open )?More$/ }).first().click()
  await page.locator('.leftly-more-menu-card:visible', { hasText: 'Data & backup' }).first().click()
  await expect(page.getByRole('heading', { name: 'Backup & recovery' })).toBeVisible()
}

test('Data & backup: Account and Cloud snapshot pills never break mid-word (LFT-088)', async ({ page }) => {
  test.setTimeout(120000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const size of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(size)
    await openDataAndBackup(page)
    const account = page.getByText('Account', { exact: true })
    await account.scrollIntoViewIfNeeded()
    const accountRow = account.locator('xpath=ancestor::div[contains(@class,"flex-wrap")][1]')
    await expect(accountRow.getByText('Signed out', { exact: true })).toBeVisible()
    const snapshotLine = page.getByTestId('cloud-state-line')
    await snapshotLine.scrollIntoViewIfNeeded()
    await expect(snapshotLine).toHaveText('Sign in to manage cloud snapshots')
    // The sentence is a plain line, not a pill, and it wraps only at spaces.
    await expect(page.locator('.leftly-chip', { hasText: 'Sign in to manage cloud snapshots' })).toHaveCount(0)
    await expectPillsLaidOutWell(page, `cloud ${size.width}`)
    const widest = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('body *')).map((el) => el.getBoundingClientRect().right)))
    expect(widest).toBeLessThanOrEqual(size.width + 2)
  }
})
