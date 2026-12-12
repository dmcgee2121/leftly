import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { expectPillsLaidOutWell } from './pillLayout'

const PHONE = { width: 390, height: 700 }
const SHORT_DESKTOP = { width: 1295, height: 656 }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('leftly.offlineReadyNoticeSeen', '1')
      localStorage.setItem('leftly.backupReminderSnoozedUntil', '2099-01-01')
    } catch {
      // storage can be unavailable; the checks below still run
    }
  })
})

/** The Group picker on the Repeating items screen (its label text also contains the option names, so find it by its title). */
function groupSelect(page: Page) {
  return page.locator('label.leftly-field').filter({ has: page.locator('span', { hasText: /^Group$/ }) }).locator('select')
}

/** Waits for the launch splash (it replays after every load) to appear and then leave, so nothing is measured or clicked underneath it. */
async function waitForSplashGone(page: Page) {
  const splash = page.locator('.leftly-intro-glow')
  await splash.waitFor({ state: 'attached', timeout: 3000 }).catch(() => {}) // it mounts a moment after the page loads
  await splash.waitFor({ state: 'detached', timeout: 15000 })
}

/** page.reload() that returns only once the launch splash is gone. */
async function reloadAndSettle(page: Page) {
  await page.reload()
  await waitForSplashGone(page)
}

/** Fails on any serious or critical axe violation (colour contrast is covered by tests/contrast.test.ts, and "needs an h1" is not required). */
async function expectNoSeriousA11yViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).disableRules(['color-contrast', 'page-has-heading-one']).analyze()
  const bad = results.violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
  expect(bad.map((violation) => `${label}: ${violation.id} ${violation.nodes.slice(0, 3).map((node) => node.html.slice(0, 90)).join(' | ')}`)).toEqual([])
}

/** Every visible input, select, textarea and button has a non-empty accessible name (label, aria-label, aria-labelledby, text or title). */
async function expectEveryControlNamed(page: Page, label: string) {
  const unnamed = await page.evaluate(() => {
    const nameOf = (el: HTMLElement) => {
      const labelledBy = el.getAttribute('aria-labelledby')
      const fromIds = labelledBy ? labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : ''
      const labels = 'labels' in el ? Array.from((el as HTMLInputElement).labels ?? []).map((l) => l.textContent ?? '').join(' ') : ''
      return (el.getAttribute('aria-label') ?? '') + fromIds + labels + (el.getAttribute('title') ?? '') + (el instanceof HTMLButtonElement ? el.textContent ?? '' : '')
    }
    return Array.from(document.querySelectorAll<HTMLElement>('input:not([type=hidden]), select, textarea, button'))
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.sr-only') })
      .filter((el) => nameOf(el).trim() === '')
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`)
  })
  expect(unnamed, `${label}: controls without a name`).toEqual([])
}

async function loadDemo(page: Page) {
  await page.goto('/')
  await openMore(page)
  await clickMenu(page, 'Data & backup')
  await page.getByRole('button', { name: 'Load demo data' }).click()
  await page.getByRole('button', { name: 'Load demo and replace local data' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.waitForTimeout(500)
}

/** Today as the app sees it. Asked of the browser, because the browser and this test runner can sit in different time zones. */
async function todayInBrowser(page: Page) {
  return page.evaluate(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
}

async function openMore(page: Page) {
  await page.getByRole('button', { name: /^(Open )?More$/ }).first().click()
}

/** Items demoted from the main More list live one tap deeper, inside Plans extras or More tools. */
const MORE_SUBMENU_FOR: Record<string, string> = {
  Upcoming: 'Plans extras',
  Subscriptions: 'Plans extras',
  Categories: 'Plans extras',
  Accounts: 'More tools',
  'Savings goals': 'More tools',
  'Debt payoff': 'More tools',
  'Trends & habits': 'More tools',
  'Import transactions': 'More tools',
}

async function clickMenu(page: Page, label: string) {
  const submenu = MORE_SUBMENU_FOR[label]
  if (submenu) {
    await page.locator('.leftly-more-menu-card:visible', { hasText: submenu }).first().click()
  }
  await page.locator('.leftly-more-menu-card:visible', { hasText: label }).first().click()
}

async function expectNoSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

/** No element may stick out past the right edge. The page hides sideways scroll, so this is how clipping shows up. */
async function expectNothingWiderThanScreen(page: Page) {
  await expect(page.locator('.leftly-intro-glow')).toHaveCount(0, { timeout: 15000 }) // the launch splash is a full-bleed layer; never measure under it
  const tooWide = await page.evaluate(() => {
    const limit = window.innerWidth + 2
    return Array.from(document.querySelectorAll('body *'))
      .filter((element) => {
        const box = element.getBoundingClientRect()
        return box.width > 0 && box.right > limit
      })
      .slice(0, 3)
      .map((element) => `${element.tagName}.${String(element.className).slice(0, 40)}`)
  })
  expect(tooWide).toEqual([])
}

/** Like expectNothingWiderThanScreen, but ignores rows that scroll sideways on purpose (the filter chips). */
async function expectFitsExceptScrollRows(page: Page) {
  await expect(page.locator('.leftly-intro-glow')).toHaveCount(0, { timeout: 15000 }) // the launch splash is a full-bleed layer; never measure under it
  const tooWide = await page.evaluate(() => Array.from(document.querySelectorAll('body *'))
    .filter((element) => {
      const box = element.getBoundingClientRect()
      if (box.width === 0 || box.right <= window.innerWidth + 2 || element.closest('[class*="leftly-intro"]')) return false
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(parent).overflowX)) return false
      }
      return true
    })
    .slice(0, 3)
    .map((element) => `${element.tagName}.${String(element.className).slice(0, 40)}`))
  expect(tooWide).toEqual([])
}

/**
 * The whole pop-up must sit inside the visible screen. When a screen clips or shifts it (the bug that
 * hid Save and Cancel on the savings goal form) its edges end up outside the window.
 */
async function expectDialogFitsScreen(page: Page) {
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.waitForTimeout(400) // let the open animation finish
  const box = await dialog.boundingBox()
  const viewport = page.viewportSize()!
  expect(box).not.toBeNull()
  expect(box!.y).toBeGreaterThanOrEqual(-1)
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1)
  expect(box!.x).toBeGreaterThanOrEqual(-1)
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1)
}

/** The form's buttons can be scrolled to and tapped. */
async function expectReachable(page: Page, name: string | RegExp) {
  const button = page.getByRole('dialog').getByRole('button', { name, exact: typeof name === 'string' })
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  const viewport = page.viewportSize()!
  expect(box).not.toBeNull()
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
}

test.describe('phone', () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true })

  test('More menu opens a screen from the "More tools" group', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Savings goals')
    await expect(page.getByText('Your goals')).toBeVisible()
    await expectNoSideScroll(page)
  })

  test('savings goal form can be filled in and saved', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Savings goals')
    await page.getByRole('button', { name: 'Add goal' }).first().click()
    const dialog = page.getByRole('dialog')
    await expectDialogFitsScreen(page)
    await dialog.getByLabel('Goal name').fill('Smoke test fund')
    await dialog.getByLabel('Amount to reach').fill('500')
    await expectReachable(page, 'Cancel')
    await expectReachable(page, 'Add goal')
    await dialog.getByRole('button', { name: 'Add goal' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('Smoke test fund')).toBeVisible()
  })

  test('bill form can be filled in and saved, and the notice clears itself', async ({ page }) => {
    await loadDemo(page)
    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    await page.getByRole('button', { name: 'One-time bill' }).first().click()
    const dialog = page.getByRole('dialog')
    await expectDialogFitsScreen(page)
    await dialog.getByLabel('Name', { exact: true }).fill('Smoke bill')
    await dialog.getByLabel('Amount', { exact: true }).fill('12')
    await dialog.getByLabel('Due date').fill('2099-12-05')
    await expectReachable(page, 'Save')
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Bill added.')).toBeVisible()
    await expect(page.getByText('Bill added.')).toHaveCount(0, { timeout: 8000 })
  })

  test('cash flow screen loads without side scroll', async ({ page }) => {
    await loadDemo(page)
    await page.getByRole('button', { name: 'Go to Plans' }).click()
    await page.getByRole('button', { name: 'View cash flow' }).click()
    await expect(page.getByText(/Balance in 4 weeks|Change over 4 weeks/)).toBeVisible()
    await expectNoSideScroll(page)
  })

  test('a very long imported description does not make screens wider than the phone', async ({ page }) => {
    await loadDemo(page)
    const iso = await todayInBrowser(page)
    const longName = `POS DEBIT ${'X'.repeat(120)}`
    const csv = `Date,Description,Amount\n${iso},${longName},-9.99\n`
    await openMore(page)
    await clickMenu(page, 'Import transactions')
    await page.setInputFiles('input[type=file]', { name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(page.getByText('1 spending transaction found')).toBeVisible()
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: /^Import 1/ }).click()
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    await expectNothingWiderThanScreen(page)
    // Small phones too: fonts differ between machines, so test with little room to spare.
    await page.setViewportSize({ width: 320, height: 720 })
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await expectNothingWiderThanScreen(page)
  })

  test('a Repeating item can change how often it repeats, including every pay period', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Repeating items')

    // A monthly bill becomes biweekly.
    await page.getByText('Phone', { exact: true }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Schedule').selectOption('biweekly')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText(/Every other/).first()).toBeVisible()

    // An every-pay-period item keeps that choice when opened, and can be switched to monthly.
    await page.getByText('Gas', { exact: true }).first().click()
    await expect(dialog.getByLabel('Schedule')).toHaveValue('every-pay-period')
    await dialog.getByLabel('Schedule').selectOption('monthly')
    await dialog.getByLabel('Due day').fill('15')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('15th of each month').first()).toBeVisible()
  })

  test('rent paid from set-aside money is not counted twice, and Repeating items form suggests an amount', async ({ page }) => {
    await loadDemo(page)
    // The demo sets aside $600 for a $1,200 rent that is due this pay period.
    await expect(page.getByText(/of bills is paid from money you set aside/)).toBeVisible()
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByText('Rent', { exact: true }).last().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Save up for this bill each paycheck')).toBeChecked()
    await expect(dialog.getByRole('button', { name: '$553.85' })).toBeVisible()
    await expectDialogFitsScreen(page)
  })

  test('form buttons do not float over the fields when the keyboard shrinks the window', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Subscriptions')
    await page.getByRole('button', { name: /Add subscription/ }).first().click()
    await expectDialogFitsScreen(page)
    await page.setViewportSize({ width: 390, height: 480 }) // roughly what is left above an open keyboard
    await page.getByRole('dialog').locator('input').first().focus()
    const footer = page.getByRole('dialog').locator('.leftly-sheet-footer-sticky')
    await expect(footer).toHaveCSS('position', 'static')
    // The buttons come after the last field, so they cannot sit on top of one.
    const lastField = await page.getByRole('dialog').locator('input, select').last().boundingBox()
    const cancel = await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).boundingBox()
    expect(cancel!.y).toBeGreaterThan(lastField!.y)
  })

  test('subscriptions can be added while setting up the first paycheck', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Set up my first paycheck' }).click()
    await page.getByLabel('Paycheck amount').fill('2000')
    await page.getByRole('button', { name: 'Choose pay period dates' }).click()
    await page.getByRole('button', { name: 'Review regular bills' }).click()
    await page.getByRole('button', { name: '+ Add a bill or expense' }).click()
    await page.getByRole('radio', { name: 'Subscription' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Netflix')
    await page.getByLabel('Amount', { exact: true }).fill('15.49')
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Save & finish' }).click()
    await page.getByRole('button', { name: 'Start my first paycheck' }).click()
    await openMore(page)
    await clickMenu(page, 'Subscriptions')
    await expect(page.getByText('Netflix').first()).toBeVisible()
  })

  test('a repeating bill due this pay period counts right away', async ({ page }) => {
    await loadDemo(page)
    const dueDay = await page.evaluate(() => String(new Date().getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Water test')
    await dialog.getByLabel('Amount', { exact: true }).fill('45')
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    await expect(page.getByText(/Added “Water test” to this pay period/)).toBeVisible()
    // It is in this pay period's bills, without tapping Apply repeating items.
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await expect(page.getByText('Water test').first()).toBeVisible()
  })

  test('Overview has one Coming up card, and the 30-day list shows next paycheck bills', async ({ page }) => {
    await loadDemo(page)
    await expect(page.getByText('Coming up', { exact: true })).toHaveCount(1)
    await expect(page.getByText('Due soon', { exact: true })).toHaveCount(0)
    // A repeating bill due 20 days from now falls in the next pay period (the demo period is 14 days).
    const dueDay = await page.evaluate(() => String(new Date(Date.now() + 20 * 86_400_000).getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Water later')
    await dialog.getByLabel('Amount', { exact: true }).fill('45')
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await page.getByRole('button', { name: 'See all upcoming' }).click()
    // Listed ahead of time, marked as the next paycheck's.
    await expect(page.getByRole('listitem').filter({ hasText: 'Water later' }).filter({ hasText: 'Next paycheck' })).toBeVisible()
    await expectNothingWiderThanScreen(page)
  })

  test('Coming up still shows a renewal when there is no active pay period', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', '1')
      const now = new Date()
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
      localStorage.setItem('leftly.subscriptions', JSON.stringify([{ id: 's1', name: 'Streamy', amount: 9.99, cycle: 'monthly', renewsOn: iso, active: true, createdAt: now.toISOString() }]))
      localStorage.setItem('leftly.recurringTemplates', JSON.stringify([{ id: 't1', name: 'Rent', amount: 1200, category: 'Housing', kind: 'bill', frequency: 'monthly', scheduleType: 'monthly', dueDay: 1, isActive: true, createdAt: now.toISOString() }]))
    })
    await page.goto('/')
    await expect(page.getByText('Streamy renews')).toBeVisible()
  })

  test('a bill whose amount changes uses an estimate and asks for the real amount when paid', async ({ page }) => {
    await loadDemo(page)
    const dueDay = await page.evaluate(() => String(new Date().getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Power')
    await dialog.getByLabel('Amount', { exact: true }).fill('120')
    await dialog.getByLabel('Amount changes each time').check()
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    // It lands in this pay period by itself (LFT-058).

    await page.getByRole('button', { name: 'Go to Overview' }).click()
    const row = page.getByRole('article').filter({ hasText: 'Power' }).first()
    await expect(row.getByText('Estimate')).toBeVisible()
    await row.getByRole('button', { name: 'Mark paid' }).click()
    const ask = page.getByRole('dialog')
    await expect(ask.getByText('What was Power?')).toBeVisible()
    await expectDialogFitsScreen(page)
    // Cancelling throws away what was typed: reopening starts from the estimate again.
    await ask.getByLabel('Amount paid').fill('999')
    await ask.getByRole('button', { name: 'Cancel' }).last().click()
    await row.getByRole('button', { name: 'Mark paid' }).click()
    await expect(ask.getByLabel('Amount paid')).toHaveValue('120.00')
    await ask.getByLabel('Amount paid').fill('131.10')
    await ask.getByRole('button', { name: 'Mark paid' }).click()
    await expect(page.getByText('Marked paid: $131.10.')).toBeVisible()

    // The next estimate learned from it.
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: /^Edit Power\./ }).click()
    await expect(page.getByRole('dialog').getByText(/Next estimate: \$131\.10/)).toBeVisible()
  })

  test('marking an estimated bill paid from its edit form confirms the estimate', async ({ page }) => {
    await loadDemo(page)
    const dueDay = await page.evaluate(() => String(new Date().getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Water')
    await dialog.getByLabel('Amount', { exact: true }).fill('40')
    await dialog.getByLabel('Amount changes each time').check()
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    // It lands in this pay period by itself (LFT-058).
    await page.getByRole('button', { name: /^Edit bill Water/ }).click()
    await page.getByRole('checkbox', { name: /^Paid/ }).check()
    await page.getByRole('button', { name: 'Save bill' }).click()
    await page.getByRole('button', { name: /^Edit Water\./ }).click()
    await expect(page.getByRole('dialog').getByText(/Next estimate: \$40\.00 \(from 1 recent bill\)/)).toBeVisible()
  })

  test('editing a Repeating item right after deleting its bill does not let Undo add a second copy', async ({ page }) => {
    await loadDemo(page)
    const dueDay = await page.evaluate(() => String(new Date().getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Gym')
    await dialog.getByLabel('Amount', { exact: true }).fill('30')
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    await page.getByRole('button', { name: /^Edit bill Gym/ }).click()
    await page.getByRole('button', { name: 'Delete bill' }).click()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    // Editing the Repeating item brings its bill back as it is now; the old Undo is withdrawn.
    await page.getByRole('button', { name: /^Edit Gym\./ }).click()
    await dialog.getByLabel('Amount', { exact: true }).fill('35')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Edit bill Gym/ })).toHaveCount(1)
  })

  test('setup can save up for a bill each paycheck, entering the full bill', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Set up my first paycheck' }).click()
    await page.getByLabel('Paycheck amount').fill('2000')
    await page.getByRole('button', { name: 'Choose pay period dates' }).click()
    await page.getByRole('button', { name: 'Review regular bills' }).click()
    await page.getByRole('button', { name: '+ Add a bill or expense' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Rent')
    await page.getByLabel('Full bill amount').fill('1050')
    await page.getByRole('button', { name: /More options/ }).click()
    await page.getByLabel('Save up for this bill each paycheck').check()
    // The suggestion covers the bill on time; Donavan's own choice is $525.
    await expect(page.getByRole('button', { name: '$484.62' })).toBeVisible()
    await page.getByLabel('Set aside from each paycheck').fill('525')
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Save & finish' }).click()
    await page.getByRole('button', { name: 'Start my first paycheck' }).click()
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await expect(page.getByText(/Saving \$525\.00 each paycheck/).first()).toBeVisible()
  })

  test('the Overview sheet shows the math line by line and it adds up, subscriptions included', async ({ page }) => {
    await loadDemo(page)
    // A subscription renewing tomorrow comes out of this paycheck.
    await openMore(page)
    await clickMenu(page, 'Subscriptions')
    await page.getByRole('button', { name: /Add subscription/ }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill('Streamy')
    await dialog.getByLabel('Price each time').fill('9.99')
    const tomorrow = await page.evaluate(() => {
      const date = new Date(Date.now() + 86_400_000)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    })
    await dialog.getByLabel(/Next renewal/).fill(tomorrow)
    await dialog.getByRole('button', { name: 'Add subscription' }).click()
    await page.getByRole('button', { name: 'Go to Overview' }).click()

    const sheet = page.getByTestId('paycheck-sheet')
    const cents = async (id: string) => Math.round(Number((((await sheet.getByTestId(id).textContent()) ?? '').replace(/[^0-9.-]/g, ''))) * 100)
    await expect(sheet.getByRole('group', { name: 'Subscriptions' })).toContainText('9.99')
    expect((await cents('sheet-money-in')) - (await cents('sheet-money-out'))).toBe(await cents('sheet-money-left'))
  })

  test('Money Out lists everything leaving the paycheck, adds up to the Overview, and filters', async ({ page }) => {
    await loadDemo(page)
    const heroOut = Math.round(Number(((await page.getByTestId('sheet-money-out').textContent()) ?? '').replace(/[^0-9.]/g, '')) * 100) / 100

    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    const total = Number(((await page.getByTestId('money-out-total').textContent()) ?? '').replace(/[^0-9.]/g, ''))
    expect(total).toBe(Math.round(heroOut * 100) / 100)
    for (const group of ['Bills', 'Spending']) await expect(page.getByRole('region', { name: group })).toBeVisible()
    await expectNothingWiderThanScreen(page)

    // Bills filter: only bills, each with a Paid tick that works from the list.
    await page.getByRole('button', { name: 'Spending', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Bills' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Bills', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Spending' })).toHaveCount(0)
    const tick = page.getByRole('button', { name: /^Mark .* paid$/ }).first()
    const label = (await tick.getAttribute('aria-label')) ?? ''
    await tick.click()
    await expect(page.getByRole('button', { name: label.replace(/ paid$/, ' unpaid') })).toBeVisible()

    // Search finds a line; an old saved Bills screen opens Money Out.
    await page.getByRole('button', { name: 'All', exact: true }).click()
    await page.getByLabel('Search money out').fill('zzz-nothing')
    await expect(page.getByText('Nothing matches')).toBeVisible()
    await page.setViewportSize({ width: 320, height: 720 })
    await expectNothingWiderThanScreen(page)
    await page.evaluate(() => localStorage.setItem('leftly.activeTab', 'bill'))
    await reloadAndSettle(page)
    await expect(page.getByTestId('money-out-total')).toBeVisible()
  })

  test('starting the next paycheck shows what comes in by date, and nothing unticked or old is copied', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Paycheck')
    const endDate = await page.getByLabel('End date').first().inputValue()
    await page.getByRole('button', { name: 'Start next pay period' }).click()

    // The next paycheck starts the day after this one ends.
    const dayAfter = await page.evaluate((end) => {
      const [y, m, d] = end.split('-').map(Number)
      const date = new Date(y, m - 1, d + 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }, endDate)
    await expect(page.getByLabel('Start date').first()).toHaveValue(dayAfter)

    await page.getByRole('button', { name: 'Next', exact: true }).click()
    const comingIn = page.getByRole('group', { name: 'Coming in to this paycheck' })
    await expect(comingIn).toBeVisible()
    const boxes = comingIn.getByRole('checkbox')
    expect(await boxes.count()).toBeGreaterThan(1)
    const leftBefore = await page.getByTestId('next-paycheck-left-over').textContent()
    const first = boxes.first()
    const skipped = ((await first.getAttribute('aria-label')) ?? '').replace(/^Add /, '')
    await first.uncheck()
    await expect(page.getByTestId('next-paycheck-left-over')).not.toHaveText(leftBefore ?? '')
    await expectNothingWiderThanScreen(page)

    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    // The last step shows the same money left over that the paycheck will start with.
    const promised = await page.getByTestId('next-paycheck-left-over').textContent()
    await page.getByRole('button', { name: 'Start new pay period' }).click()
    // The preview promised exactly what the new paycheck shows.
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    const left = await page.getByTestId('hero-money-left').textContent()
    expect(left).toBe(promised)
    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    // Unticked: not added. Old paid bills stay in History instead of being copied forward.
    await expect(page.getByRole('button', { name: new RegExp(`^Edit bill ${skipped}\\.`) })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Mark .* unpaid$/ })).toHaveCount(0)
  })

  test('a subscription that is also a repeating item is listed once when starting the next paycheck', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Paycheck')
    const endDate = await page.getByLabel('End date').first().inputValue()
    const inNext = await page.evaluate((end) => {
      const [y, m, d] = end.split('-').map(Number)
      const date = new Date(y, m - 1, d + 3)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }, endDate)
    // The demo plans $80 of gas every paycheck; the same gas also entered as a subscription.
    await openMore(page)
    await clickMenu(page, 'Subscriptions')
    await page.getByRole('button', { name: /Add subscription/ }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name').fill('Gas')
    await dialog.getByLabel('Price each time').fill('80')
    await dialog.getByLabel(/Next renewal/).fill(inNext)
    await dialog.getByRole('button', { name: 'Add subscription' }).click()

    await openMore(page)
    await clickMenu(page, 'Paycheck')
    await page.getByRole('button', { name: 'Start next pay period' }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    const comingIn = page.getByRole('group', { name: 'Coming in to this paycheck' })
    await expect(comingIn.getByRole('checkbox', { name: 'Add Gas' })).toBeVisible()
    await expect(comingIn.getByText('Subscriptions renewing')).toHaveCount(0)
    // Unticked, the subscription is what comes out, so it shows.
    await comingIn.getByRole('checkbox', { name: 'Add Gas' }).uncheck()
    await expect(comingIn.getByText('Subscriptions renewing')).toBeVisible()
  })

  test('setup adds bills, subscriptions and other spending one at a time, then reviews them', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Set up my first paycheck' }).click()
    await page.getByLabel('Paycheck amount').fill('2200')
    await page.getByRole('button', { name: 'Choose pay period dates' }).click()
    await page.getByRole('button', { name: 'Review regular bills' }).click()
    await page.getByRole('button', { name: '+ Add a bill or expense' }).click()

    const summary = page.getByTestId('setup-items-summary')
    await expect(summary).toHaveText('0 added · $0.00')
    const items: Array<{ type: 'Bill' | 'Subscription' | 'Other'; name: string; amount: string }> = [
      { type: 'Bill', name: 'Rent', amount: '1050' },
      { type: 'Bill', name: 'Car Note', amount: '309.50' },
      { type: 'Subscription', name: 'Netflix', amount: '15.49' },
      { type: 'Other', name: 'Groceries', amount: '200' },
    ]
    for (const [index, item] of items.entries()) {
      // Only one form is ever on screen, and the cursor is already in Name.
      await expect(page.getByLabel('Name', { exact: true })).toHaveCount(1)
      await expect(page.getByLabel('Name', { exact: true })).toBeFocused()
      if (item.type !== 'Bill') await page.getByRole('radio', { name: item.type }).click()
      await page.getByLabel('Name', { exact: true }).fill(item.name)
      await page.getByLabel(item.type === 'Bill' ? 'Full bill amount' : 'Amount', { exact: true }).fill(item.amount)
      if (item.name === 'Car Note') await page.getByLabel('Due day of the month').fill('21')
      await page.getByRole('button', { name: index === items.length - 1 ? 'Save & finish' : '+ Save & add another' }).click()
      if (index < items.length - 1) {
        // A fresh, empty form right away, with the running count and total.
        await expect(page.getByRole('status').filter({ hasText: /^Saved / })).toHaveText(new RegExp(`Saved ${item.name}`))
        await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')
        await expect(summary).toHaveText(new RegExp(`^${index + 1} added`))
        await expectNothingWiderThanScreen(page)
      }
    }

    // The review list: grouped, with the count and total.
    await expect(page.getByTestId('setup-items-total')).toHaveText(/4 items added\s*\$1,574\.99/)
    await expect(page.getByRole('region', { name: 'Bills' }).getByRole('button')).toHaveCount(2)
    await expect(page.getByRole('button', { name: 'Edit Car Note' })).toContainText('Monthly, due the 21st')
    await expect(page.getByRole('region', { name: 'Subscriptions' })).toContainText('Netflix')
    await expect(page.getByRole('region', { name: 'Other spending' })).toContainText('Groceries')
    await expectNothingWiderThanScreen(page)

    // Edit one, remove one.
    await page.getByRole('button', { name: 'Edit Rent' }).click()
    await page.getByLabel('Full bill amount').fill('1100')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('button', { name: 'Edit Rent' })).toContainText('$1,100.00')
    await page.getByRole('button', { name: 'Edit Groceries' }).click()
    await page.getByRole('button', { name: 'Remove this expense' }).click()
    await expect(page.getByTestId('setup-items-total')).toHaveText(/3 items added\s*\$1,424\.99/)

    // Changing a saved item's type moves it; it is not saved twice.
    await page.getByRole('button', { name: 'Edit Car Note' }).click()
    await page.getByRole('radio', { name: 'Subscription' }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByTestId('setup-items-total')).toHaveText(/3 items added\s*\$1,424\.99/)
    await expect(page.getByRole('region', { name: 'Subscriptions' })).toContainText('Car Note')
    await expect(page.getByRole('region', { name: 'Bills' }).getByRole('button')).toHaveCount(1)
    await page.getByRole('button', { name: 'Edit Car Note' }).click()
    await page.getByRole('radio', { name: 'Bill' }).click()
    await page.getByLabel('Due day of the month').fill('21')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByTestId('setup-items-total')).toHaveText(/3 items added\s*\$1,424\.99/)

    // A blank form can be left without saving anything.
    await page.getByRole('button', { name: '+ Add another item' }).click()
    await page.getByRole('button', { name: 'Save & finish' }).click()
    await expect(page.getByTestId('setup-items-total')).toHaveText(/3 items added/)

    await page.getByRole('button', { name: 'Start my first paycheck' }).click()
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await expect(page.getByText('Car Note').first()).toBeVisible()
    await expect(page.getByText('Rent').first()).toBeVisible()
    await openMore(page)
    await clickMenu(page, 'Subscriptions')
    await expect(page.getByText('Netflix').first()).toBeVisible()
  })

  test('Overview reads like the paycheck sheet: money in, every line out, money left over', async ({ page }) => {
    await loadDemo(page)
    const sheet = page.getByTestId('paycheck-sheet')
    await expect(sheet).toBeVisible()
    const cents = async (id: string) => Math.round(Number((((await sheet.getByTestId(id).textContent()) ?? '').replace(/[^0-9.-]/g, ''))) * 100)
    const moneyIn = await cents('sheet-money-in')
    const moneyOut = await cents('sheet-money-out')
    const left = await cents('sheet-money-left')
    // In minus out is what is left, and the lines listed add up to Money out.
    expect(moneyIn - moneyOut).toBe(left)
    const lineAmounts = await sheet.locator('li > span:last-child').allTextContents()
    expect(lineAmounts.length).toBeGreaterThan(0)
    expect(lineAmounts.reduce((sum, text) => sum + Math.round(Number(text.replace(/[^0-9.-]/g, '')) * 100), 0)).toBe(moneyOut)
    // It matches the top card and the Money Out tab.
    const topLeft = await page.getByTestId('hero-money-left').textContent()
    expect((topLeft ?? '').replace(/[^0-9.-]/g, '')).toBe(((await sheet.getByTestId('sheet-money-left').textContent()) ?? '').replace(/[^0-9.-]/g, ''))
    await sheet.getByRole('button', { name: 'Open Money Out' }).click()
    const tabTotal = Number(((await page.getByTestId('money-out-total').textContent()) ?? '').replace(/[^0-9.]/g, ''))
    expect(Math.round(tabTotal * 100)).toBe(moneyOut)
  })

  test('the Overview paycheck sheet fits a 320px phone, even with a long name', async ({ page }) => {
    await loadDemo(page)
    await page.setViewportSize({ width: 320, height: 720 })
    const dueDay = await page.evaluate(() => String(new Date().getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('A very long bill name that keeps going and going past the edge of a small phone screen')
    await dialog.getByLabel('Amount', { exact: true }).fill('1234.56')
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await expect(page.getByTestId('paycheck-sheet')).toBeVisible()
    await expect(page.getByTestId('paycheck-sheet').getByText('A very long bill name')).toBeVisible()
    await expectNothingWiderThanScreen(page)
  })

  test('a Money Out line from a repeating item can be edited at its source, and you land back in Money Out', async ({ page }) => {
    await loadDemo(page)
    await page.setViewportSize({ width: 320, height: 720 })
    const dueDay = await page.evaluate(() => String(new Date().getDate()))
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    let dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Water test')
    await dialog.getByLabel('Amount', { exact: true }).fill('45')
    await dialog.getByLabel('Due day').fill(dueDay)
    await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
    await expect(page.getByText(/Added “Water test” to this pay period/)).toBeVisible()

    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    await page.getByRole('button', { name: 'Edit bill Water test' }).click()
    await expect(page.getByText('This line comes from the repeating item')).toBeVisible()
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Edit repeating item' }).click()
    dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Edit Repeating item' })).toBeVisible()
    await dialog.getByLabel('Name', { exact: true }).fill('Water renamed')
    await dialog.getByRole('button', { name: 'Save changes' }).click()

    // Back on Money Out, showing the renamed line.
    await expect(page.getByTestId('money-out-total')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Edit bill Water renamed' })).toBeVisible()
    await expectNothingWiderThanScreen(page)
  })

  test('starting the next paycheck is one small step at a time, with Back, Next and a pinned footer', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Paycheck')
    const endDate = await page.getByLabel('End date').first().inputValue()
    await page.getByRole('button', { name: 'Start next pay period' }).click()
    await page.setViewportSize({ width: 320, height: 800 })
    const next = page.getByRole('button', { name: 'Next', exact: true })
    const back = page.getByRole('button', { name: 'Back', exact: true })

    // 1 Dates: only the dates and income, no Back yet.
    await expect(page.getByText('Step 1 of 4')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Dates' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Coming in to this paycheck' })).toHaveCount(0)
    await expect(back).toHaveCount(0)
    await expectNothingWiderThanScreen(page)
    // A wrong amount stops here with a plain message.
    const income = page.getByLabel('Income amount').first()
    const incomeBefore = await income.inputValue()
    await income.fill('0')
    await next.click()
    await expect(page.getByRole('alert')).toContainText('greater than $0')
    await expect(page.getByText('Step 1 of 4')).toBeVisible()
    await income.fill(incomeBefore)
    await next.click()

    // 2 Coming in, with ticks.
    await expect(page.getByText('Step 2 of 4')).toBeVisible()
    const comingIn = page.getByRole('group', { name: 'Coming in to this paycheck' })
    await expect(comingIn.getByRole('checkbox').first()).toBeVisible()
    await expectNothingWiderThanScreen(page)
    await next.click()

    // 3 What carries over.
    await expect(page.getByText('Step 3 of 4')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'What carries over' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Carry category targets/ })).toBeVisible()
    await expectNothingWiderThanScreen(page)
    await back.click()
    await expect(page.getByText('Step 2 of 4')).toBeVisible()
    await next.click()
    await next.click()

    // 4 Review and start: a clear summary, and the footer stays in view without scrolling to the bottom.
    await expect(page.getByText('Step 4 of 4')).toBeVisible()
    await expect(page.getByText('Next income total')).toBeVisible()
    await expect(page.getByText('After you confirm')).toBeVisible()
    const start = page.getByRole('button', { name: 'Start new pay period' })
    await expect(start).toBeInViewport()
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Cancel' }).first().click()
    // Cancel leaves everything as it was.
    await expect(page.getByRole('button', { name: 'Start next pay period' })).toBeVisible()
    await expect(page.getByLabel('End date').first()).toHaveValue(endDate)
  })

  test('starting from the steps makes the same paycheck as before: dates, income and what was ticked', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Paycheck')
    const endDate = await page.getByLabel('End date').first().inputValue()
    await page.getByRole('button', { name: 'Start next pay period' }).click()
    const startValue = await page.getByLabel('Start date').first().inputValue()
    const endValue = await page.getByLabel('End date').first().inputValue()
    const incomeValue = await page.getByLabel('Income amount').first().inputValue()
    expect(startValue > endDate).toBe(true)
    const next = page.getByRole('button', { name: 'Next', exact: true })
    await next.click()
    const first = page.getByRole('group', { name: 'Coming in to this paycheck' }).getByRole('checkbox').first()
    const skipped = ((await first.getAttribute('aria-label')) ?? '').replace(/^Add /, '')
    await first.uncheck()
    await next.click()
    await next.click()
    await page.getByRole('button', { name: 'Start new pay period' }).click()
    await expect(page.getByText('New pay period started')).toBeVisible()
    // Before any reload: the Paycheck form already shows the new dates and income, not the old ones.
    await openMore(page)
    await clickMenu(page, 'Paycheck')
    await expect(page.getByLabel('Start date').first()).toHaveValue(startValue)
    await expect(page.getByLabel('End date').first()).toHaveValue(endValue)
    expect(Number(await page.getByLabel('Income amount').first().inputValue())).toBe(Number(incomeValue))
    // The new paycheck has exactly the dates and income that were set in step 1 (reloaded, so it is what was saved).
    await reloadAndSettle(page)
    await openMore(page)
    await clickMenu(page, 'Paycheck')
    await expect(page.getByLabel('Start date').first()).toHaveValue(startValue)
    await expect(page.getByLabel('End date').first()).toHaveValue(endValue)
    expect(Number(await page.getByLabel('Income amount').first().inputValue())).toBe(Number(incomeValue))
    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    await expect(page.getByRole('button', { name: new RegExp(`^Edit bill ${skipped}\\.`) })).toHaveCount(0)
  })

  test('the Overview is just the sheet: one left-over number, the sheet, the actions, and Coming up', async ({ page }) => {
    await loadDemo(page)
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await expect(page.getByTestId('hero-money-left')).toBeVisible()
    await expect(page.getByTestId('paycheck-sheet')).toBeVisible()
    // The old names are gone, and the math is not repeated above the sheet.
    await expect(page.getByText('Safe to spend', { exact: false })).toHaveCount(0)
    await expect(page.getByText('Left after all activity')).toHaveCount(0)
    await expect(page.locator('.leftly-hero dl')).toHaveCount(0)
    await expect(page.getByTestId('hero-money-left')).toHaveText(await page.getByTestId('sheet-money-left').textContent() ?? '')
    await expect(page.getByRole('button', { name: /^Start next paycheck/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Add expense/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /^One-time bill/ }).first()).toBeVisible()
    await expect(page.getByText('Coming up')).toBeVisible()
    // The other blocks moved off the Overview.
    for (const title of ['Recent activity', 'Category targets', 'Spending breakdown']) {
      await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
    }
    await expectNothingWiderThanScreen(page)
  })

  test('the blocks moved off the Overview are reachable from Plans', async ({ page }) => {
    await loadDemo(page)
    await page.getByRole('button', { name: 'Go to Plans' }).click()
    const details = page.getByTestId('plans-paycheck-details')
    await expect(details).toBeVisible()
    await expect(details.getByText('Recent activity')).toBeVisible()
    await expect(details.getByRole('button', { name: 'Review repeating items' })).toBeVisible()
    await page.getByRole('button', { name: 'View budget details' }).click()
    await expect(page.locator('#overview-budget-details')).toBeVisible()
    await expectNothingWiderThanScreen(page)
  })

  test('Money Out has One-time bill, Add repeating bill and Add subscription side by side', async ({ page }) => {
    await loadDemo(page)
    await page.getByRole('button', { name: 'Go to Money Out' }).click()
    await expect(page.getByRole('button', { name: 'One-time bill' })).toBeVisible()
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Add repeating bill' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Gym')
    await dialog.getByLabel('Amount', { exact: true }).fill('20')
    await expectReachable(page, 'Cancel')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    // Closing the form returns to Money Out.
    await expect(page.getByRole('button', { name: 'Add repeating bill' })).toBeVisible()
    await page.getByRole('button', { name: 'Add subscription' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('button', { name: 'Add subscription' })).toBeVisible()
  })

  test('a failed save shows a plain banner that points to Data & backup and clears after a good save', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await loadDemo(page)
    const banner = page.getByRole('alert').filter({ hasText: "couldn't save your last change" })
    await expect(banner).toHaveCount(0)
    // Make the phone refuse saves (test only), then add a bill.
    await page.evaluate(() => {
      const w = window as unknown as { __realSetItem?: typeof Storage.prototype.setItem; __failSaves?: boolean }
      w.__realSetItem = Storage.prototype.setItem
      w.__failSaves = true
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        if (w.__failSaves) throw new DOMException('full', 'QuotaExceededError')
        return w.__realSetItem!.call(this, key, value)
      }
    })
    const addBill = async (name: string) => {
      await page.getByRole('button', { name: 'Go to Money Out' }).click()
      await page.getByRole('button', { name: 'One-time bill' }).first().click()
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Name', { exact: true }).fill(name)
      await dialog.getByLabel('Amount', { exact: true }).fill('12')
      await dialog.getByLabel('Due date').fill('2099-12-05')
      await dialog.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    await addBill('Fail bill')
    await expect(banner).toBeVisible()
    await expect(banner).toContainText('Export a backup now')
    await expectNothingWiderThanScreen(page)
    await banner.getByRole('button', { name: /Data & backup/ }).click()
    await expect(page.getByRole('heading', { name: 'Data & backup' }).first()).toBeVisible()
    // Saving works again, so the banner goes away after the next successful save.
    await page.evaluate(() => {
      ;(window as unknown as { __failSaves?: boolean }).__failSaves = false
    })
    await addBill('Works bill')
    await expect(banner).toHaveCount(0)
  })

  test('a crash while drawing shows a friendly screen with a backup button and keeps saved data', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await loadDemo(page)
    const savedBefore = await page.evaluate(() => localStorage.getItem('leftly.bills'))
    expect(savedBefore).toBeTruthy()
    // Test-only: break money formatting so the next screen draw throws.
    await page.evaluate(() => {
      Object.defineProperty(Intl.NumberFormat.prototype, 'format', {
        configurable: true,
        get() {
          throw new Error('test crash')
        },
      })
    })
    await openMore(page)
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
    await expectNothingWiderThanScreen(page)
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save a backup file' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/^leftly-backup-\d{4}-\d{2}-\d{2}\.json$/)
    expect(await page.evaluate(() => localStorage.getItem('leftly.bills'))).toBe(savedBefore)
    await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible()
  })

  test('Repeating items hide the plan name and plan filter when there is only the default plan', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    await expect(page.getByText('Bill Plan')).toHaveCount(0)
    await expect(page.getByText('Main Bill Plan')).toHaveCount(0)
    await expect(groupSelect(page)).toHaveCount(0)
    await expectNothingWiderThanScreen(page)
    await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Name', { exact: true })).toBeVisible()
    await expect(dialog.getByLabel('Plan name')).toHaveCount(0)
    await expect(dialog.getByPlaceholder('Main list')).toHaveCount(0)
    await expect(dialog.getByText('Main Bill Plan')).toHaveCount(0)
    await expectNothingWiderThanScreen(page)
  })

  test('an old group filter never hides items once the group is gone', async ({ page }) => {
    await loadDemo(page)
    // Older data can hold a second group: put one demo item in a group called Home.
    const movedName = await page.evaluate(() => (JSON.parse(localStorage.getItem('leftly.recurringTemplates') ?? '[]')[0].name as string))
    await page.addInitScript(() => {
      if (sessionStorage.getItem('grouped')) return
      sessionStorage.setItem('grouped', '1')
      const list = JSON.parse(localStorage.getItem('leftly.recurringTemplates') ?? '[]')
      list[0].planName = 'Home'
      localStorage.setItem('leftly.recurringTemplates', JSON.stringify(list))
    })
    await reloadAndSettle(page)
    await openMore(page)
    await clickMenu(page, 'Repeating items')
    const groupFilter = groupSelect(page)
    await expect(groupFilter).toBeVisible()
    await groupFilter.selectOption('Home')
    await expect(page.getByText(movedName).first()).toBeVisible()
    // Move the item back into the main list: the group picker goes away and everything shows again.
    await page.getByRole('button', { name: `Edit ${movedName}` }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('Main list').fill('')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(groupSelect(page)).toHaveCount(0)
    await expect(page.getByText('Showing:').first()).toContainText('All groups')
    await expect(page.getByText(movedName).first()).toBeVisible()
    await expect(page.getByText('No Repeating items match this filter')).toHaveCount(0)
    await expectNothingWiderThanScreen(page)
  })

  test('the top chip says Local only when cloud backup is not turned on in this build', async ({ page }) => {
    await loadDemo(page)
    await expect(page.getByText('Local only', { exact: true }).first()).toBeVisible()
    await expectNothingWiderThanScreen(page)
  })

  test('More menu shows six everyday items and keeps every other screen reachable', async ({ page }) => {
    for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
      await page.setViewportSize(size)
      await loadDemo(page)
      await openMore(page)
      const cards = page.locator('.leftly-more-menu-card:visible')
      await expect(cards).toHaveCount(7)
      for (const name of ['Paycheck', 'Repeating items', 'History', 'Plans extras', 'Data & backup', 'Help', 'More tools']) {
        await expect(cards.filter({ hasText: name }).first()).toBeVisible()
      }
      await expect(cards.getByText('Debt payoff', { exact: true })).toHaveCount(0)
      await expectNothingWiderThanScreen(page)

      await cards.filter({ hasText: 'More tools' }).first().click()
      for (const name of ['Accounts', 'Savings goals', 'Debt payoff', 'Trends & habits', 'Import transactions']) {
        await expect(page.locator('.leftly-more-menu-card:visible', { hasText: name }).first()).toBeVisible()
      }
      await expectNothingWiderThanScreen(page)
      await page.getByRole('button', { name: /Back to More/ }).click()
      await page.locator('.leftly-more-menu-card:visible', { hasText: 'Plans extras' }).first().click()
      for (const name of ['Upcoming', 'Subscriptions', 'Categories']) {
        await expect(page.locator('.leftly-more-menu-card:visible', { hasText: name }).first()).toBeVisible()
      }
      await expectNothingWiderThanScreen(page)

      await page.getByRole('button', { name: /Back to More/ }).click()
      await clickMenu(page, 'Debt payoff')
      await expect(page.getByRole('heading', { name: 'Debt payoff' }).first()).toBeVisible()
      await expectNothingWiderThanScreen(page)
    }
  })

  test('backup reminder shows on Overview after a restart and confirms the save there', async ({ page }) => {
    // The suite snoozes the reminder for every test; this one needs it awake.
    await page.addInitScript(() => localStorage.removeItem('leftly.backupReminderSnoozedUntil'))
    await loadDemo(page)
    await reloadAndSettle(page)
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await expect(page.getByRole('heading', { name: 'Back up your budget' })).toBeVisible()
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save backup' }).click()
    await downloadPromise
    await expect(page.getByText(/Backup saved/)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Back up your budget' })).toHaveCount(0)
    await expectNothingWiderThanScreen(page)
  })

  test('More sub-lists keep keyboard focus in a sensible place', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    const toolsRow = page.locator('.leftly-more-menu-card:visible', { hasText: 'More tools' }).first()
    await toolsRow.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /Back to More/ })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('.leftly-more-menu-card:visible', { hasText: 'More tools' }).first()).toBeFocused()
  })

  test('Add subscription sheet pins its buttons to the bottom and every field can be reached on phones', async ({ page }) => {
    // LFT-077: on a real Android phone the buttons floated mid-sheet over the fields, with an empty strip under them.
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
      { width: 412, height: 915 },
    ]) {
      await page.setViewportSize(size)
      await openMore(page)
      await clickMenu(page, 'Subscriptions')
      await page.getByRole('button', { name: /Add subscription/ }).first().click()
      const sheet = page.getByRole('dialog')
      await expect(sheet).toBeVisible()
      await page.waitForTimeout(400) // let the open animation finish before measuring

      const fields = sheet.locator('.leftly-overlay-body form input:not([type=checkbox]), .leftly-overlay-body form select')
      expect(await fields.count()).toBeGreaterThanOrEqual(4)
      await sheet.locator('.leftly-overlay-body').evaluate((element) => element.scrollTo(0, element.scrollHeight))
      await page.waitForTimeout(150)

      const footerBox = await sheet.locator('.leftly-sheet-footer-sticky').boundingBox()
      const sheetBox = await sheet.boundingBox()
      expect(footerBox).not.toBeNull()
      expect(sheetBox).not.toBeNull()
      // The buttons end at the very bottom of the sheet (the sheet keeps a few px of its own padding below them).
      expect(sheetBox!.y + sheetBox!.height - (footerBox!.y + footerBox!.height)).toBeLessThanOrEqual(8)
      expect(sheetBox!.y + sheetBox!.height).toBeLessThanOrEqual(size.height)

      // Scrolled to the end, no field sits under the buttons, and each one is fully on screen.
      for (let index = 0; index < (await fields.count()); index += 1) {
        const box = await fields.nth(index).boundingBox()
        expect(box).not.toBeNull()
        expect(box!.y + box!.height).toBeLessThanOrEqual(footerBox!.y + 1)
        expect(box!.y).toBeGreaterThanOrEqual(sheetBox!.y)
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width)
      }
      await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeVisible()
      await expect(sheet.getByRole('button', { name: 'Add subscription' })).toBeVisible()
      await expectNothingWiderThanScreen(page)
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await page.goto('/')
    }
  })

  test('Repeating items text fits its buttons and pills at small phone widths (LFT-079)', async ({ page }) => {
    // Nothing inside a button or pill may be wider than the button or pill itself.
    const textSticksOut = (selector: string) =>
      page.evaluate((sel) => Array.from(document.querySelectorAll<HTMLElement>(sel))
        .filter((element) => element.getBoundingClientRect().width > 0 && element.scrollWidth > element.clientWidth + 1)
        .map((element) => (element.textContent ?? '').trim().slice(0, 40)), selector)
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 740 })
      await loadDemo(page)
      await openMore(page)
      await clickMenu(page, 'Repeating items')
      const apply = page.getByRole('button', { name: 'Apply repeating items to this pay period' })
      await apply.scrollIntoViewIfNeeded()
      const applyBox = await apply.boundingBox()
      expect(applyBox!.height).toBeGreaterThanOrEqual(44)
      expect(await apply.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      expect(await textSticksOut('.button-secondary, .button-primary, .button-danger, .leftly-chip')).toEqual([])

      const countPill = page.locator('.leftly-chip', { hasText: /\d+ shown/ })
      await countPill.scrollIntoViewIfNeeded()
      const pillBox = await countPill.boundingBox()
      expect(pillBox!.height).toBeLessThan(40) // one line, not "4 / SHOW / N"
      expect(await countPill.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)

      const search = page.getByPlaceholder('Search repeating items')
      await expect(search).toBeVisible()
      expect(await search.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)

      // The row subtitle wraps instead of being cut off with "…".
      const subtitles = page.locator('.leftly-item-row-main .text-slate-400')
      expect(await subtitles.evaluateAll((nodes) => nodes.filter((node) => getComputedStyle(node).textOverflow === 'ellipsis').length)).toBe(0)
      await expectFitsExceptScrollRows(page)
      await page.goto('/')
    }
  })

  test('Repeating items with long names and big amounts stay inside the screen on a small phone (LFT-079)', async ({ page }) => {
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 740 })
      await loadDemo(page)
      await openMore(page)
      await clickMenu(page, 'Repeating items')
      await page.getByRole('button', { name: 'Add Repeating item' }).first().click()
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Name', { exact: true }).fill('Quarterly homeowners association community maintenance assessment')
      await dialog.getByLabel('Amount', { exact: true }).fill('98765.43')
      await dialog.getByLabel('Due day').fill('9')
      await dialog.getByRole('button', { name: 'Save Repeating item' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expectFitsExceptScrollRows(page)
      const countPill = page.locator('.leftly-chip', { hasText: /\d+ shown/ })
      await countPill.scrollIntoViewIfNeeded()
      expect((await countPill.boundingBox())!.height).toBeLessThan(40)
      const row = page.locator('.leftly-item-row-main', { hasText: 'Quarterly homeowners' }).first()
      await row.scrollIntoViewIfNeeded()
      const box = await row.boundingBox()
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      expect(await row.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.goto('/')
    }
  })

  test('a long multiword group name wraps inside its badge in Apply preview and the calendar, while count pills stay on one line (LFT-079)', async ({ page }) => {
    const longGroup = 'Quarterly homeowners association community maintenance'
    // Every chip must stay inside the screen and its own text must fit its own box.
    const chipProblems = (scope: string) =>
      page.evaluate(({ scopeSelector, limit }) => Array.from(document.querySelectorAll<HTMLElement>(`${scopeSelector} .leftly-chip`))
        .filter((chip) => {
          const box = chip.getBoundingClientRect()
          return box.width > 0 && (chip.scrollWidth > chip.clientWidth + 1 || box.right > limit + 1)
        })
        .map((chip) => `${(chip.textContent ?? '').trim().slice(0, 40)} @${Math.round(chip.getBoundingClientRect().width)}/${chip.scrollWidth} in ${chip.parentElement?.parentElement?.className.slice(0, 40)}`), { scopeSelector: scope, limit: page.viewportSize()!.width })
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 740 })
      await loadDemo(page)
      // Put every saved Repeating item in one group with a long, multiword name.
      await page.evaluate((name) => {
        const list = JSON.parse(localStorage.getItem('leftly.recurringTemplates') ?? '[]')
        for (const template of list) template.planName = name
        localStorage.setItem('leftly.recurringTemplates', JSON.stringify(list))
      }, longGroup)
      await reloadAndSettle(page)

      // Apply repeating items preview.
      await openMore(page)
      await clickMenu(page, 'Repeating items')
      await page.getByRole('button', { name: 'Apply repeating items to this pay period' }).click()
      const sheet = page.locator('.leftly-sheet')
      await expect(sheet.getByText('Apply repeating items', { exact: true })).toBeVisible()
      await page.waitForTimeout(400)
      await expect(sheet.getByText(longGroup).first()).toBeVisible()
      expect(await chipProblems('.leftly-sheet')).toEqual([])
      const sheetBox = await sheet.boundingBox()
      expect(sheetBox!.x + sheetBox!.width).toBeLessThanOrEqual(width + 1)
      await sheet.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(sheet).toHaveCount(0)

      // Count pills stay single-line even with the long group in play.
      const countPill = page.locator('.leftly-chip-count', { hasText: /\d+ shown/ })
      await countPill.scrollIntoViewIfNeeded()
      expect((await countPill.boundingBox())!.height).toBeLessThan(40)

      // Plans budget details calendar badges.
      await page.getByRole('button', { name: 'Go to Plans' }).click()
      await page.getByRole('button', { name: 'View budget details' }).click()
      await page.waitForTimeout(300)
      expect(await chipProblems('#overview-budget-details')).toEqual([])
      await expectFitsExceptScrollRows(page)
      await page.goto('/')
    }
  })

  test('a long unbroken name (like a bank description) never pushes the amount off the row on Overview, Money Out, History and Start from history (LFT-079)', async ({ page }) => {
    const longName = 'POSDEBIT0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEF'
    /** Every dollar amount on screen sits fully inside the screen, and the long name never makes anything wider than the phone. */
    const expectAmountsVisible = async () => {
      const width = page.viewportSize()!.width
      const bad = await page.evaluate((limit) => Array.from(document.querySelectorAll<HTMLElement>('body *'))
        .filter((element) => element.children.length === 0 && /^[-−+]?\$[\d,]+\.\d\d$/.test((element.textContent ?? '').trim()))
        .filter((element) => {
          const box = element.getBoundingClientRect()
          return box.width > 0 && (box.right > limit + 1 || box.left < -1)
        })
        .map((element) => (element.textContent ?? '').trim()), width)
      expect(bad).toEqual([])
      await expectFitsExceptScrollRows(page)
    }
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 740 })
      await loadDemo(page)
      await page.evaluate((name) => {
        for (const key of ['leftly.bills', 'leftly.expenses']) {
          const list = JSON.parse(localStorage.getItem(key) ?? '[]')
          for (const entry of list) entry.name = name
          localStorage.setItem(key, JSON.stringify(list))
        }
        const history = JSON.parse(localStorage.getItem('leftly.payPeriodHistory') ?? '[]')
        for (const snapshot of history) {
          for (const entry of [...(snapshot.bills ?? []), ...(snapshot.expenses ?? [])]) entry.name = name
          for (const bill of snapshot.bills ?? []) { bill.isPaid = false; bill.paidDate = null }
        }
        localStorage.setItem('leftly.payPeriodHistory', JSON.stringify(history))
      }, longName)
      await reloadAndSettle(page)

      await expect(page.getByText(longName).first()).toBeVisible()
      await expectAmountsVisible()

      await page.getByRole('button', { name: 'Go to Money Out' }).click()
      await expect(page.getByText(longName).first()).toBeVisible()
      await expectAmountsVisible()

      await openMore(page)
      await clickMenu(page, 'History')
      await page.getByRole('button', { name: /^Open details for/ }).first().click()
      await expect(page.getByText(longName).first()).toBeVisible()
      await expectAmountsVisible()
      // Start from history: the copied items list uses the same long names.
      await page.getByRole('button', { name: 'Use as starting point' }).first().click()
      await page.getByLabel('Start date').last().fill('2027-01-01')
      await page.getByLabel('End date').last().fill('2027-01-14')
      await page.getByRole('checkbox', { name: /^Copy manual expenses/ }).check()
      await page.getByRole('button', { name: 'Review copied pay period' }).click()
      await expect(page.getByText(longName).first()).toBeVisible()
      await page.getByText(longName).first().scrollIntoViewIfNeeded()
      await expectAmountsVisible()
      await page.goto('/')
    }
  })

  test('Leftly Plus upgrade sheet fits phones, pins its buttons and never shows a hard-coded price', async ({ page }) => {
    // LFT-078: nothing in the app opens this yet (gating is off), so the test opens it the way openUpgrade() does.
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      await page.evaluate(() => window.dispatchEvent(new Event('leftly:open-upgrade')))
      const sheet = page.getByRole('dialog', { name: 'Leftly Plus' })
      await expectDialogFitsScreen(page)
      await expect(sheet.getByText('One payment, no subscription, no ads.')).toBeVisible()
      await expect(sheet.getByText('Price shown by Google Play')).toBeVisible()
      await expect(sheet.getByText('Your data is never locked')).toBeVisible()
      await expect(sheet.getByText('(coming later)')).toBeVisible()
      expect(await sheet.innerText()).not.toMatch(/\$\s?\d/)

      await sheet.locator('.leftly-overlay-body').evaluate((element) => element.scrollTo(0, element.scrollHeight))
      await page.waitForTimeout(150)
      const buy = sheet.getByRole('button', { name: /Buy Leftly Plus/ })
      const restore = sheet.getByRole('button', { name: /Restore purchase/ })
      const notNow = sheet.getByRole('button', { name: 'Not now' })
      await expect(buy).toBeDisabled()
      await expect(restore).toBeDisabled()
      const sheetBox = await sheet.boundingBox()
      const footerBox = await sheet.locator('.leftly-sheet-footer-sticky').boundingBox()
      expect(sheetBox).not.toBeNull()
      expect(footerBox).not.toBeNull()
      expect(footerBox!.y + footerBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1)
      if (size.height > 700) {
        // Tall enough for the footer to be pinned: it ends at the very bottom of the sheet.
        expect(sheetBox!.y + sheetBox!.height - (footerBox!.y + footerBox!.height)).toBeLessThanOrEqual(8)
      }
      // The three buttons are all on screen and never overlap each other.
      const boxes = []
      for (const button of [buy, restore, notNow]) {
        await expect(button).toBeVisible()
        const box = await button.boundingBox()
        expect(box).not.toBeNull()
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width)
        boxes.push(box!)
      }
      for (let index = 1; index < boxes.length; index += 1) {
        expect(boxes[index].y).toBeGreaterThanOrEqual(boxes[index - 1].y + boxes[index - 1].height - 1)
      }
      await expectNothingWiderThanScreen(page)
      await notNow.click()
      await expect(sheet).toHaveCount(0)
    }
  })

  test('Plus screens show locked cards on phones (forced locked), keep data readable, and More shows Plus badges', async ({ page }) => {
    // LFT-080: gating is still off for real people, so the test forces the locked state with the test-only device key.
    test.setTimeout(240000) // many reloads; each one replays the short launch splash
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    const iso = await todayInBrowser(page)
    // Import two expenses while unlocked, so the locked Import screen has something to undo.
    const csv = `Date,Description,Amount\n${iso},LOCK SHOP ONE,-12.34\n${iso},LOCK SHOP TWO,-56.78\n`
    await openMore(page)
    await clickMenu(page, 'Import transactions')
    await page.setInputFiles('input[type=file]', { name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await page.getByRole('button', { name: /^Import 2/ }).click()
    await expect(page.getByRole('button', { name: 'Undo last import' })).toBeVisible()
    await page.evaluate(() => {
      localStorage.setItem('leftly.debts', JSON.stringify([
        { id: 'd1', name: 'Lock Test Card', balance: 1200, apr: 22.99, minPayment: 35, createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'd2', name: 'Lock Test Loan', balance: 3000, apr: 6, minPayment: 90, createdAt: '2026-01-02T00:00:00.000Z' },
      ]))
    })
    // Unlocked: the live screens work exactly as before.
    await reloadAndSettle(page)
    await openMore(page)
    await clickMenu(page, 'Debt payoff')
    await expect(page.getByRole('button', { name: /Add debt/ }).first()).toBeVisible()
    await expect(page.locator('[data-plus-feature]')).toHaveCount(0)

    await page.evaluate(() => localStorage.setItem('leftly.plusTestLock', 'true'))
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      await reloadAndSettle(page)
      await openMore(page)
      await page.locator('.leftly-more-menu-card:visible', { hasText: 'More tools' }).first().click()
      for (const name of ['Debt payoff', 'Trends & habits', 'Import transactions']) {
        await expect(page.locator('.leftly-more-menu-card:visible', { hasText: name }).first().getByText('Plus', { exact: true })).toBeVisible()
      }
      for (const name of ['Accounts', 'Savings goals']) {
        await expect(page.locator('.leftly-more-menu-card:visible', { hasText: name }).first().getByText('Plus', { exact: true })).toHaveCount(0)
      }
      await expectNothingWiderThanScreen(page)

      // Debt payoff: locked card, existing debts read-only.
      await page.locator('.leftly-more-menu-card:visible', { hasText: 'Debt payoff' }).first().click()
      const locked = page.locator('[data-plus-feature="debt"]')
      await expect(locked).toBeVisible()
      await expect(locked.getByText('Lock Test Card')).toBeVisible()
      await expect(locked.getByText('Lock Test Loan')).toBeVisible()
      await expect(page.getByRole('button', { name: /Add debt|Edit|Delete|Add a debt/i })).toHaveCount(0)
      await expectNothingWiderThanScreen(page)
      await locked.getByRole('button', { name: 'See Leftly Plus' }).click()
      const sheet = page.getByRole('dialog', { name: 'Leftly Plus' })
      await expect(sheet).toBeVisible()
      await sheet.getByRole('button', { name: 'Not now' }).click()
      await expect(page.getByRole('dialog', { name: 'Leftly Plus' })).toHaveCount(0)
      await page.getByRole('button', { name: 'Back to More' }).first().click()

      // Trends and Import: locked cards. Import still offers Undo for the earlier import, and no file picker.
      await reloadAndSettle(page)
      await openMore(page)
      await clickMenu(page, 'Trends & habits')
      await expect(page.locator('[data-plus-feature="trends"]')).toBeVisible()
      await expectNothingWiderThanScreen(page)
      await reloadAndSettle(page)
      await openMore(page)
      await clickMenu(page, 'Import transactions')
      await expect(page.locator('[data-plus-feature="import"]')).toBeVisible()
      await expect(page.getByRole('region', { name: 'Choose a file' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Undo last import' })).toBeVisible()
      await expectNothingWiderThanScreen(page)

      // Restored last screen on launch lands on the locked card, not the live screen.
      for (const [tab, feature] of [['debt', 'debt'], ['cashflow', 'cashflow']] as const) {
        await page.evaluate((key) => localStorage.setItem('leftly.activeTab', key), tab)
        await reloadAndSettle(page)
        await expect(page.locator(`[data-plus-feature="${feature}"]`)).toBeVisible()
        await expectNothingWiderThanScreen(page)
      }
      await page.evaluate(() => localStorage.setItem('leftly.activeTab', 'overview'))
    }

    // Undo for the earlier import still works while locked.
    await page.setViewportSize({ width: 390, height: 844 })
    await reloadAndSettle(page)
    await openMore(page)
    await clickMenu(page, 'Import transactions')
    await page.getByRole('button', { name: 'Undo last import' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove import' }).click()
    await expect(page.getByRole('button', { name: 'Undo last import' })).toHaveCount(0)
  })

  test('Plans look-ahead cards lock on phones (forced locked), free cards and money math stay put', async ({ page }) => {
    // LFT-083: gating is still off for real people, so the test forces the locked state with the test-only device key.
    test.setTimeout(240000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    const readLeft = async () => (await page.getByTestId('hero-money-left').textContent())?.trim()
    const readData = () => page.evaluate(() => {
      const out: Record<string, string | null> = {}
      for (const key of Object.keys(localStorage).sort()) {
        if (key.startsWith('leftly.') && !/plus|meta|safety|lastSeen|snooze/i.test(key)) out[key] = localStorage.getItem(key)
      }
      return out
    })
    const insightTitles = async () => {
      await page.getByRole('button', { name: 'Go to Plans' }).click()
      const section = page.getByRole('region', { name: 'Smart insights' })
      await expect(section).toBeVisible()
      return section.locator('button .font-semibold').allInnerTexts()
    }

    // Unlocked: every look-ahead card works exactly as before.
    const leftUnlocked = await readLeft()
    await page.getByRole('button', { name: 'Go to Plans' }).click()
    await expect(page.getByRole('button', { name: 'Open planner' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'View cash flow' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'View planning horizon' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^(Add a debt|View payoff plan)/ })).toBeVisible()
    await expect(page.locator('[data-plus-feature]')).toHaveCount(0)
    const titlesUnlocked = await insightTitles()
    await page.getByRole('button', { name: 'View budget details' }).click()
    await expect(page.locator('#overview-budget-details [data-plus-feature]')).toHaveCount(0)
    await expect(page.locator('#overview-budget-details')).not.toBeEmpty()
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    // One reload first: loading tidies the stored text (key order), which has nothing to do with locking.
    await reloadAndSettle(page)
    const dataUnlocked = await readData()
    expect(Object.keys(dataUnlocked).length).toBeGreaterThan(3)

    await page.evaluate(() => localStorage.setItem('leftly.plusTestLock', 'true'))
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      await reloadAndSettle(page)
      // The launch splash replays after every reload: let it appear, then wait for it to leave.

      // Overview: Money left over, the paycheck sheet and Coming up are free and unchanged.
      await expect(page.getByTestId('hero-money-left')).toBeVisible()
      expect(await readLeft()).toBe(leftUnlocked)
      await expect(page.getByText('Money left over').first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'See all upcoming' })).toBeVisible()
      await expectNothingWiderThanScreen(page)

      // Plans: each look-ahead card is a compact locked card; free cards are untouched.
      await page.getByRole('button', { name: 'Go to Plans' }).click()
      for (const feature of ['forecast-hero', 'planner', 'cashflow-card', 'horizon', 'debt-card']) {
        const card = page.locator(`[data-plus-feature="${feature}"]`)
        await expect(card).toBeVisible()
        await expect(card.getByText('Plus', { exact: true })).toBeVisible()
        await expect(card.getByRole('button', { name: 'See Leftly Plus' })).toBeVisible()
      }
      for (const name of ['Open planner', 'View cash flow', 'View planning horizon', 'Add a debt']) {
        await expect(page.getByRole('button', { name })).toHaveCount(0)
      }
      await expect(page.getByText('Next paycheck plan')).toHaveCount(1) // only the locked card's title, no hero value
      await expect(page.getByRole('button', { name: /^(Add a goal|View goals)/ })).toBeVisible()
      await expect(page.getByText('This paycheck in detail')).toBeVisible()
      await expectNothingWiderThanScreen(page)

      // Smart insights: the free warnings stay, the forecast and target ones are replaced by one locked card.
      const titlesLocked = await insightTitles()
      for (const title of titlesLocked) expect(['Overdue bills', 'Upcoming bills', 'Biggest spending category']).toContain(title)
      for (const title of titlesUnlocked.filter((t) => ['Overdue bills', 'Upcoming bills', 'Biggest spending category'].includes(t))) expect(titlesLocked).toContain(title)
      const hadPlusInsight = titlesUnlocked.some((t) => !['Overdue bills', 'Upcoming bills', 'Biggest spending category'].includes(t))
      expect(hadPlusInsight).toBe(true) // the demo has a forecast insight, so the locked insights card must show
      await expect(page.locator('[data-plus-feature="insights"]')).toHaveCount(hadPlusInsight ? 1 : 0)
      await expectNothingWiderThanScreen(page)

      // View budget details: the allocation stays, only the calendar view is locked.
      await page.getByRole('button', { name: 'View budget details' }).click()
      await expect(page.locator('#overview-budget-details [data-plus-feature="calendar"]')).toBeVisible()
      await expect(page.locator('#overview-budget-details')).toContainText('Calendar view')
      await expectNothingWiderThanScreen(page)
      await page.getByRole('button', { name: 'Hide budget details' }).click()

      // The locked card opens the upgrade sheet; it changes nothing else.
      await page.locator('[data-plus-feature="planner"]').getByRole('button', { name: 'See Leftly Plus' }).click()
      await expect(page.getByRole('dialog', { name: 'Leftly Plus' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)

      // Repeating items: the planning horizon summary is locked, the rest is free.
      await openMore(page)
      await clickMenu(page, 'Repeating items')
      await expect(page.locator('[data-plus-feature="horizon-summary"]')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Apply repeating items to this pay period' })).toBeVisible()
      await expectFitsExceptScrollRows(page)
      await page.getByRole('button', { name: 'Go to Overview' }).click()
    }

    // Nothing the locked cards touch changed the saved budget, and Money left over is identical locked and unlocked.
    expect(await readData()).toEqual(dataUnlocked)
    expect(await readLeft()).toBe(leftUnlocked)
  })

  test('Custom categories, targets, History search and insights lock on phones (forced locked); existing data and History stay free', async ({ page }) => {
    // LFT-084: gating is still off for real people, so the test forces the locked state with the test-only device key.
    test.setTimeout(240000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    const iso = await todayInBrowser(page)
    // An existing custom category with a spending item and targets, as a lapsed person would have.
    await page.evaluate((today) => {
      localStorage.setItem('leftly.customCategories', JSON.stringify(['Pets']))
      localStorage.setItem('leftly.categoryTargets', JSON.stringify({ Pets: 50, Food: 400 }))
      const expenses = JSON.parse(localStorage.getItem('leftly.expenses') ?? '[]')
      expenses.push({ id: 'lft084-pets', name: 'Dog food', amount: 30, date: today, category: 'Pets', source: 'manual', createdAt: new Date().toISOString() })
      localStorage.setItem('leftly.expenses', JSON.stringify(expenses))
    }, iso)
    const settle = async () => {
      await reloadAndSettle(page)
      await page.getByRole('button', { name: 'Go to Overview' }).click() // the app reopens on the last screen
    }
    await settle()
    const readLeft = async () => (await page.getByTestId('hero-money-left').textContent())?.trim()
    const leftUnlocked = await readLeft()
    const readData = () => page.evaluate(() => {
      const out: Record<string, string | null> = {}
      for (const key of Object.keys(localStorage).sort()) {
        if (key.startsWith('leftly.') && !/plus|meta|safety|lastSeen|snooze/i.test(key)) out[key] = localStorage.getItem(key)
      }
      return out
    })
    const openCategories = async () => {
      await openMore(page)
      await clickMenu(page, 'Categories')
      await page.getByRole('button', { name: /^Pets/ }).first().click()
    }

    // Unlocked: the add and target buttons work as before.
    await openCategories()
    await expect(page.getByRole('button', { name: 'Edit target' }).first()).toBeVisible()
    await expect(page.locator('[data-plus-feature]')).toHaveCount(0)
    await page.getByRole('button', { name: /^Manage categories/ }).click()
    await expect(page.getByLabel('New custom category')).toBeVisible()
    await page.goto('/')
    await settle()
    const dataUnlocked = await readData()

    await page.evaluate(() => localStorage.setItem('leftly.plusTestLock', 'true'))
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      await settle()
      expect(await readLeft()).toBe(leftUnlocked)

      // Categories: the existing custom category and its target still show and count.
      await openCategories()
      await expect(page.getByRole('button', { name: /^Pets/ }).first()).toBeVisible()
      await expect(page.getByText(/Dog food/).first()).toBeVisible()
      await expect(page.getByText('Edit target').first()).toBeVisible()
      await expect(page.locator('[data-plus-feature="target-edit"]').first().getByText('Plus', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Remove target' }).first()).toBeVisible() // existing targets can still be removed
      await expectNothingWiderThanScreen(page)
      // Locked target button: opens the upgrade sheet, never the form.
      await page.locator('[data-plus-feature="target-edit"]').first().click()
      await expect(page.getByRole('dialog', { name: 'Leftly Plus' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByLabel('Category target')).toHaveCount(0)

      // Manage categories: Add category is a Plus button, existing Pets can still be renamed or deleted.
      await page.getByRole('button', { name: /^Manage categories/ }).click()
      await expect(page.getByLabel('New custom category')).toHaveCount(0)
      const add = page.locator('[data-plus-feature="add-category"]')
      await expect(add.getByText('Plus', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Rename' }).first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Delete' }).first()).toBeVisible()
      await expectNothingWiderThanScreen(page)
      await add.click()
      await expect(page.getByRole('dialog', { name: 'Leftly Plus' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)

      // The existing custom category is still pickable on a new expense.
      await page.getByRole('button', { name: 'Go to Overview' }).click()
      await page.getByRole('button', { name: /Add expense/ }).first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Change details' }).click()
      await expect(page.getByRole('dialog').locator('select option', { hasText: /^Pets$/ }).first()).toBeAttached()
      await page.keyboard.press('Escape')

      // History: search and insights are locked, the saved list and its tools are not.
      await openMore(page)
      await clickMenu(page, 'History')
      await expect(page.locator('[data-plus-feature="history-search"]')).toBeVisible()
      await expect(page.getByRole('textbox', { name: 'Search History' })).toHaveCount(0)
      await expect(page.locator('[data-plus-feature="history-insights"]')).toBeVisible()
      await expect(page.getByRole('button', { name: 'View insights about your pay periods' })).toHaveCount(0)
      await expect(page.getByLabel('Sort history')).toBeVisible()
      const rows = page.getByRole('button', { name: /^Open details for/ })
      expect(await rows.count()).toBeGreaterThan(0)
      await expectFitsExceptScrollRows(page)
      await rows.first().click()
      await expect(page.getByRole('button', { name: 'Use as starting point' }).first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Export CSV' }).first()).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.getByRole('button', { name: 'Go to Overview' }).click()
    }

    // Locked browsing changed no saved data, and Money left over is identical.
    expect(await readData()).toEqual(dataUnlocked)
    expect(await readLeft()).toBe(leftUnlocked)
  })

  test('Key controls are at least 44x44 on phones and keyboard focus draws a visible ring (LFT-086)', async ({ page }) => {
    test.setTimeout(240000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    const expectBig = async (locator: ReturnType<Page['locator']>, label: string) => {
      await expect(locator.first(), label).toBeVisible()
      const box = await locator.first().boundingBox()
      expect(box, label).not.toBeNull()
      expect(box!.width, `${label} width`).toBeGreaterThanOrEqual(43.5)
      expect(box!.height, `${label} height`).toBeGreaterThanOrEqual(43.5)
    }
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      await page.getByRole('button', { name: 'Go to Overview' }).click()
      // Tab bar.
      for (const name of ['Go to Overview', 'Go to Money Out', 'Go to Plans', 'Open More', 'Add an expense']) {
        await expectBig(page.getByRole('button', { name }), name)
      }
      // Overview: small text links and row action buttons.
      await expectBig(page.getByRole('button', { name: 'Open Money Out' }), 'Open Money Out link')
      await expectBig(page.getByRole('button', { name: 'See all upcoming' }), 'See all upcoming link')
      await expectBig(page.locator('.leftly-overview-inline-button'), 'row action button')
      await expectNothingWiderThanScreen(page)
      // Money Out chips.
      await page.getByRole('button', { name: 'Go to Money Out' }).click()
      await expectBig(page.locator('.leftly-chip-button').first(), 'Money Out chip')
      await expectNothingWiderThanScreen(page)
      // Plans: tappable cards and the spending link.
      await page.getByRole('button', { name: 'Go to Plans' }).click()
      await expectBig(page.getByRole('button', { name: 'View spending by category' }), 'spending card')
      await expectNothingWiderThanScreen(page)
      // Add buttons and filter chips.
      await openMore(page)
      await clickMenu(page, 'Subscriptions')
      await expectBig(page.getByRole('button', { name: 'Add subscription' }), 'Add subscription')
      await expectNothingWiderThanScreen(page)
      await openMore(page)
      await clickMenu(page, 'Categories')
      await expectBig(page.getByRole('button', { name: 'Unpaid bills', exact: true }), 'filter chip')
      await expectFitsExceptScrollRows(page)
      // Sheet close button.
      await page.getByRole('button', { name: 'Go to Overview' }).click()
      await page.getByRole('button', { name: 'Add an expense' }).click()
      await expectBig(page.getByRole('button', { name: 'Close Quick Add' }), 'sheet close')
      await page.getByRole('button', { name: 'Close Quick Add' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }

    // Keyboard focus: every control reached by Tab shows an outline of at least 2px; a tap or click shows none.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Go to Overview' }).click()
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    const seen = new Set<string>()
    // Forward through the tab bar, then backwards through the screen's own controls.
    const keys = ['Tab', 'Tab', 'Tab', 'Tab', ...Array.from({ length: 12 }, () => 'Shift+Tab')]
    for (const [i, key] of keys.entries()) {
      await page.keyboard.press(key)
      const ring = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) return null
        const style = getComputedStyle(el)
        return { id: `${el.tagName}:${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 20)}`, visible: el.matches(':focus-visible'), width: parseFloat(style.outlineWidth), style: style.outlineStyle, color: style.outlineColor }
      })
      if (ring === null) {
        expect(key === 'Tab' && i === 4, `focus left the page unexpectedly at stop ${i}`).toBe(true) // past the last control, into the browser's own
        continue
      }
      expect(ring!.visible).toBe(true)
      expect(ring!.style).toBe('solid')
      expect(ring!.width).toBeGreaterThanOrEqual(2)
      expect(ring!.color).not.toBe('rgba(0, 0, 0, 0)')
      // Mint-filled controls get a dark inner ring: a mint one would disappear into the fill.
      if (ring!.id.includes('Add an expense')) expect(ring!.color).not.toBe('rgb(98, 233, 184)')
      seen.add(ring!.id)
    }
    expect(seen.size).toBeGreaterThan(8)
    await page.getByRole('button', { name: 'Go to Plans' }).click()
    const afterClick = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      return { visible: el.matches(':focus-visible'), style: getComputedStyle(el).outlineStyle }
    })
    expect(afterClick.visible).toBe(false)
    expect(afterClick.style).toBe('none')
  })

  test('Inputs, names, dialogs and the tab bar are accessible on phones (LFT-087)', async ({ page }) => {
    test.setTimeout(300000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })

    // First run: the setup flow's amount and day fields.
    await page.goto('/')
    await expectNoSeriousA11yViolations(page, 'landing')
    await page.getByRole('button', { name: 'Set up my first paycheck' }).click()
    await expectEveryControlNamed(page, 'setup')
    await expect(page.getByLabel(/income|paycheck amount/i).first()).toHaveAttribute('inputmode', 'decimal')
    await expectNoSeriousA11yViolations(page, 'setup')

    await loadDemo(page)
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      // Tab bar: labelled nav, and the current tab is marked.
      await page.getByRole('button', { name: 'Go to Overview' }).click()
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Go to Overview' })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('button', { name: 'Go to Plans' })).not.toHaveAttribute('aria-current', 'page')
      await expectEveryControlNamed(page, `overview ${size.width}`)

      // Add expense sheet: a real dialog with a name, amount keypad, Escape closes it and focus goes back to the opener.
      const opener = page.getByRole('button', { name: 'Add an expense' })
      await opener.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toHaveAttribute('aria-modal', 'true')
      await expect(dialog).toHaveAttribute('aria-labelledby', /.+/)
      await expect(page.getByRole('dialog', { name: /Add expense/ })).toBeVisible()
      await expect(dialog.getByLabel('Amount', { exact: true })).toHaveAttribute('inputmode', 'decimal')
      await expectEveryControlNamed(page, `add expense ${size.width}`)
      if (size.width === 390) await expectNoSeriousA11yViolations(page, 'add expense')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(opener).toBeFocused()

      // Add bill sheet and the paycheck form amount keypads.
      await page.getByRole('button', { name: /One-time bill/ }).click()
      await expect(page.getByRole('dialog').getByLabel('Amount', { exact: true })).toHaveAttribute('inputmode', 'decimal')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)

      // Money Out, Plans, More screens.
      await page.getByRole('button', { name: 'Go to Money Out' }).click()
      await expect(page.getByRole('button', { name: 'Go to Money Out' })).toHaveAttribute('aria-current', 'page')
      await expectEveryControlNamed(page, `money out ${size.width}`)
      if (size.width === 390) await expectNoSeriousA11yViolations(page, 'money out')
      await page.getByRole('button', { name: 'Go to Plans' }).click()
      await expectEveryControlNamed(page, `plans ${size.width}`)
      if (size.width === 390) await expectNoSeriousA11yViolations(page, 'plans')
      for (const menu of ['Data & backup', 'Help', 'Subscriptions', 'Debt payoff', 'Savings goals']) {
        await openMore(page)
        await clickMenu(page, menu) // clickMenu opens the submenu itself when needed
        await expectEveryControlNamed(page, `${menu} ${size.width}`)
        if (size.width === 390) await expectNoSeriousA11yViolations(page, menu)
      }
      // Debt and goal money fields use the decimal keypad.
      await openMore(page)
      await clickMenu(page, 'Debt payoff')
      await page.getByRole('button', { name: /Add debt/ }).first().click()
      for (const label of ['Balance you owe', 'Interest rate (APR %)', 'Minimum monthly payment']) {
        await expect(page.getByRole('dialog').getByLabel(label, { exact: false }).first()).toHaveAttribute('inputmode', 'decimal')
      }
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
  })

  test('Chips and pills sit beside text without breaking words or turning into circles (LFT-088)', async ({ page }) => {
    test.setTimeout(300000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await loadDemo(page)
    // Long, user-written names that sit in chips: they may wrap, but only at spaces first.
    await page.evaluate(() => {
      const templates = JSON.parse(localStorage.getItem('leftly.recurringTemplates') ?? '[]')
      for (const template of templates) template.planName = 'Quarterly homeowners association plan'
      localStorage.setItem('leftly.recurringTemplates', JSON.stringify(templates))
      localStorage.setItem('leftly.customCategories', JSON.stringify(['Veterinary and pet care']))
    })
    await reloadAndSettle(page)
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size)
      await page.getByRole('button', { name: 'Go to Overview' }).click()
      await expectPillsLaidOutWell(page, `overview ${size.width}`)
      await page.getByRole('button', { name: 'Go to Money Out' }).click()
      await expectPillsLaidOutWell(page, `money out ${size.width}`)
      await page.getByRole('button', { name: 'Go to Plans' }).click()
      await expectPillsLaidOutWell(page, `plans ${size.width}`)
      for (const menu of ['Paycheck', 'Repeating items', 'History', 'Data & backup', 'Help', 'Subscriptions', 'Categories', 'Accounts', 'Savings goals', 'Debt payoff', 'Trends & habits']) {
        await openMore(page)
        await clickMenu(page, menu)
        await expectPillsLaidOutWell(page, `${menu} ${size.width}`)
      }
    }
  })

  test('CSV import skips what you already entered, and the import can be undone', async ({ page }) => {
    await loadDemo(page)
    const iso = await todayInBrowser(page)
    const csv = `Date,Description,Amount\n${iso},SMOKE SHOP ONE,-12.34\n${iso},SMOKE SHOP TWO,-56.78\n`
    await openMore(page)
    await clickMenu(page, 'Import transactions')
    await page.setInputFiles('input[type=file]', { name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(page.getByText('2 spending transactions found')).toBeVisible()
    await page.getByRole('button', { name: /^Import 2/ }).click()
    await expect(page.getByRole('button', { name: 'Undo last import' })).toBeVisible()

    // The same file again: both rows are now recognised as already added.
    await page.setInputFiles('input[type=file]', { name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(page.getByText('Looks already added')).toHaveCount(2)

    await page.getByRole('button', { name: 'Undo last import' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove import' }).click()
    await expect(page.getByRole('button', { name: 'Undo last import' })).toHaveCount(0)
  })
})

test.describe('short desktop window', () => {
  test.use({ viewport: SHORT_DESKTOP })

  test('savings goal form buttons stay reachable', async ({ page }) => {
    await loadDemo(page)
    await openMore(page)
    await clickMenu(page, 'Savings goals')
    await page.getByRole('button', { name: 'Add goal' }).first().click()
    await expectDialogFitsScreen(page)
    await expectReachable(page, 'Cancel')
    await expectReachable(page, 'Add goal')
  })

  test('the computer has the same four tabs as the phone, and More holds the rest', async ({ page }) => {
    await loadDemo(page)
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true })
    await expect(nav.getByRole('button')).toHaveText(['Overview', 'Money Out', 'Plans', 'More', '+ Add expense'])
    await nav.getByRole('button', { name: 'Money Out' }).click()
    await expect(page.getByTestId('money-out-total')).toBeVisible()
    await expect(nav.getByRole('button', { name: 'Money Out' })).toHaveAttribute('aria-pressed', 'true')
    await nav.getByRole('button', { name: 'More' }).click()
    for (const item of ['Paycheck', 'Repeating items', 'Categories', 'Accounts', 'History', 'Data & backup']) {
      await expect(page.locator('.leftly-more-menu-card:visible', { hasText: item }).first()).toBeVisible()
    }
    await clickMenu(page, 'Repeating items')
    // A screen opened from More keeps More highlighted.
    await expect(nav.getByRole('button', { name: 'More' })).toHaveAttribute('aria-pressed', 'true')
    await expectNoSideScroll(page)
  })
})
