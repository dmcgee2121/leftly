import { Badge } from './ui'

/**
 * Small "Plus" pill for features that need Leftly Plus. By default a screen reader hears "(requires Leftly Plus)".
 * Pass decorative where the surrounding text already says so (a locked card named "... requires Leftly Plus"), so it is not read twice.
 */
export function PlusBadge({ decorative = false }: { decorative?: boolean }) {
  return (
    <Badge>
      <span aria-hidden="true">Plus</span>
      {decorative ? null : <span className="sr-only"> (requires Leftly Plus)</span>}
    </Badge>
  )
}
