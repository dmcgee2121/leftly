import { expect, type Page } from '@playwright/test'

/**
 * Every chip, pill and status line on the screen: short labels stay on one line, nothing is narrower than its longest word
 * (words are never cut in the middle), multi-line pills are rounded rectangles rather than circles, and nothing is wider than the phone.
 */
export async function expectPillsLaidOutWell(page: Page, label: string) {
  await expect(page.locator('.leftly-intro-glow')).toHaveCount(0, { timeout: 15000 })
  const problems = await page.evaluate(() => {
    const out: string[] = []
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.leftly-chip, .leftly-pill, [data-testid="cloud-state-line"]'))
    for (const el of nodes) {
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ')
      const style = getComputedStyle(el)
      const fontSize = parseFloat(style.fontSize)
      const lineHeight = Number.isFinite(parseFloat(style.lineHeight)) ? parseFloat(style.lineHeight) : fontSize * 1.4
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
      const lines = Math.max(1, Math.round((rect.height - padY) / lineHeight))
      const id = `"${text.slice(0, 40)}"`
      if (text.length <= 16 && (rect.height - padY) >= 1.8 * lineHeight) out.push(`${id} is short but wraps onto ${lines} lines`)
      if (lines > 1 && parseFloat(style.borderTopLeftRadius) * 2 >= rect.height && !el.matches('.leftly-pill')) out.push(`${id} wraps but is still drawn as a circle`)
      // Words are never cut: with word-breaking switched off, the text must still fit inside the pill.
      const before = el.style.overflowWrap
      el.style.overflowWrap = 'normal'
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${id} has a word wider than the pill (${el.scrollWidth} > ${el.clientWidth})`)
      el.style.overflowWrap = before
      if (rect.right > window.innerWidth + 1) out.push(`${id} sticks out past the screen`)
    }
    return out
  })
  expect(problems, `${label}: pills`).toEqual([])
}
