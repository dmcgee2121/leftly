import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ItemRow } from '../src/components/ItemRow'

describe('ItemRow accessibility', () => {
  it('starts its name with the action and then carries every visible detail (label in name)', () => {
    const html = renderToStaticMarkup(
      <ItemRow title="Phone" subtitle="Due Dec 11 · Utilities" amount="$85.00" status="Unpaid" onOpen={() => {}} openLabel="Edit bill Phone" />,
    )
    expect(html).not.toContain('aria-label=')
    const text = html.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, '|').split('|').map((part) => part.trim()).filter(Boolean)
    expect(text[0]).toBe('Edit bill Phone.')
    expect(text.slice(1)).toEqual(['Phone', 'Due Dec 11 · Utilities', '$85.00', 'Unpaid'])
  })
})
