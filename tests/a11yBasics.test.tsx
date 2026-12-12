import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Field, FormMessage } from '../src/components/ui'
import { PlusBadge } from '../src/components/PlusBadge'

describe('Field and FormMessage', () => {
  it('marks a required control and links its error, and leaves a plain field alone', () => {
    const plain = renderToStaticMarkup(<Field label="Name"><input /></Field>)
    expect(plain).not.toContain('aria-required')
    expect(plain).not.toContain('aria-describedby')
    const html = renderToStaticMarkup(<Field label="Amount" required error="amount-error"><input type="number" inputMode="decimal" /></Field>)
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-describedby="amount-error"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('inputMode="decimal"')
  })
  it('errors are alerts and can carry the id the field points to', () => {
    expect(renderToStaticMarkup(<FormMessage id="amount-error">Enter an amount.</FormMessage>)).toMatch(/id="amount-error"[^>]*role="alert"|role="alert"[^>]*id="amount-error"/)
  })
})

describe('PlusBadge', () => {
  it('says it requires Leftly Plus to screen readers, or stays silent when decorative', () => {
    expect(renderToStaticMarkup(<PlusBadge />)).toContain('requires Leftly Plus')
    expect(renderToStaticMarkup(<PlusBadge decorative />)).not.toContain('requires Leftly Plus')
    expect(renderToStaticMarkup(<PlusBadge decorative />)).toContain('aria-hidden="true"')
  })
})
